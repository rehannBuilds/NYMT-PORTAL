import { randomBytes, scryptSync } from "node:crypto";
import { pathToFileURL } from "node:url";
import { Client } from "pg";
import { OWNER_ACCOUNTS } from "./provision-owner-accounts.mjs";

function readHidden(label) {
  return new Promise((resolve, reject) => {
    if (!process.stdin.isTTY || !process.stdout.isTTY || typeof process.stdin.setRawMode !== "function") {
      reject(new Error("Run this command in an interactive terminal so passwords are never echoed."));
      return;
    }
    process.stdout.write(label);
    let value = "";
    const cleanup = () => { process.stdin.off("data", onData); process.stdin.setRawMode(false); process.stdin.pause(); };
    const onData = (chunk) => {
      for (const char of chunk.toString("utf8")) {
        if (char === "\u0003") { cleanup(); process.stdout.write("\n"); reject(new Error("Cancelled.")); return; }
        if (char === "\r" || char === "\n") { cleanup(); process.stdout.write("\n"); resolve(value); return; }
        if (char === "\u0008" || char === "\u007f") value = value.slice(0, -1);
        else if (char >= " ") value += char;
      }
    };
    process.stdin.setRawMode(true); process.stdin.resume(); process.stdin.on("data", onData);
  });
}

export function hashRotationPassword(password, salt = randomBytes(16).toString("hex")) {
  return `scrypt$${salt}$${scryptSync(password, salt, 64).toString("hex")}`;
}

export function validatedConnection(raw, expectedHost, expectedDatabase) {
  const url = new URL(raw);
  if (!["postgres:", "postgresql:"].includes(url.protocol)) throw new Error("A PostgreSQL connection is required.");
  if (url.hostname !== expectedHost) throw new Error("Connection hostname mismatch; no write was made.");
  if (decodeURIComponent(url.pathname.slice(1)) !== expectedDatabase) throw new Error("Database name mismatch; no write was made.");
  url.searchParams.set("sslmode", "verify-full");
  return url.toString();
}

export function rotateOwnerAccounts(db, passwordHashes) {
  if (!Array.isArray(db.users)) throw new Error("User state is invalid.");
  const owners = OWNER_ACCOUNTS.map((account) => {
    const user = db.users.find((item) => item.email?.trim().toLowerCase() === account.email);
    if (!user) throw new Error("All three existing owner accounts must be present.");
    const hash = passwordHashes[account.email];
    if (typeof hash !== "string" || !/^scrypt\$[^$]+\$[a-f0-9]{128}$/i.test(hash)) throw new Error("A secure hash is required for every owner account.");
    return { user, account, hash };
  });
  for (const { user, account, hash } of owners) {
    user.password_hash = hash;
    user.login_id = account.login_id;
    user.full_name = account.full_name;
    user.role = account.role;
    user.email_verified = true;
    user.session_version = (user.session_version ?? 0) + 1;
  }
  return owners.map(({ account }) => account.login_id);
}

async function main() {
  console.log("Owner password rotation for the nymt-preview-test Neon branch. No email is sent.");
  const branch = await readHidden("Type nymt-preview-test after confirming the selected Neon branch: ");
  if (branch !== "nymt-preview-test") throw new Error("Branch confirmation mismatch; no connection was opened.");
  const host = (await readHidden("Enter the exact Neon endpoint hostname for this branch: ")).trim();
  const database = (await readHidden("Enter the exact database name for this branch: ")).trim();
  if (!host || !database) throw new Error("Hostname and database name are required.");
  const connection = validatedConnection(await readHidden("Paste the branch connection string (hidden): "), host, database);
  const hashes = {};
  for (const account of OWNER_ACCOUNTS) {
    let password = await readHidden(`New password for ${account.login_id}: `);
    if (password.length < 12 || password.length > 128) throw new Error("Passwords must be between 12 and 128 characters.");
    const confirmation = await readHidden(`Confirm new password for ${account.login_id}: `);
    if (password !== confirmation) throw new Error("Password confirmation mismatch; no write was made.");
    hashes[account.email] = hashRotationPassword(password);
    password = "";
  }

  const client = new Client({ connectionString: connection, ssl: { rejectUnauthorized: true }, connectionTimeoutMillis: 10_000 });
  try {
    await client.connect();
    const identity = await client.query("SELECT current_database() AS database_name");
    if (identity.rows[0]?.database_name !== database) throw new Error("Connected database mismatch; no write was made.");
    const table = await client.query("SELECT to_regclass('public.app_state') AS table_name");
    if (!table.rows[0]?.table_name) throw new Error("app_state is missing; no write was made.");
    const current = await client.query("SELECT data FROM app_state WHERE id = 1");
    const users = current.rows[0]?.data?.users;
    if (!Array.isArray(users) || OWNER_ACCOUNTS.some((account) => !users.some((user) => user.email?.trim().toLowerCase() === account.email))) {
      throw new Error("All three existing owner accounts must be present; no write was made.");
    }
    console.log(`Read-only check matched ${host}/${database}; all three account records exist.`);
    const confirm = await readHidden("Type ROTATE PREVIEW OWNER PASSWORDS to replace all three hashes in nymt-preview-test: ");
    if (confirm !== "ROTATE PREVIEW OWNER PASSWORDS") throw new Error("Final confirmation mismatch; no write was made.");

    await client.query("BEGIN");
    const locked = await client.query("SELECT data FROM app_state WHERE id = 1 FOR UPDATE");
    const db = locked.rows[0]?.data;
    if (!db || !Array.isArray(db.users)) throw new Error("State changed unexpectedly; transaction aborted.");
    rotateOwnerAccounts(db, hashes);
    await client.query("UPDATE app_state SET data = $1::jsonb, updated_at = NOW() WHERE id = 1", [JSON.stringify(db)]);
    await client.query("COMMIT");
    console.log("Three owner password hashes rotated on nymt-preview-test. No email was sent.");
  } catch (error) {
    await client.query("ROLLBACK").catch(() => undefined);
    if (error instanceof Error && /mismatch|confirmation|present|missing|changed|cancelled|between|all three/i.test(error.message)) throw error;
    throw new Error("Rotation failed. Connection or database details are withheld.");
  } finally {
    await client.end().catch(() => undefined);
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch((error) => { console.error(error instanceof Error ? error.message : "Rotation failed."); process.exitCode = 1; });
}
