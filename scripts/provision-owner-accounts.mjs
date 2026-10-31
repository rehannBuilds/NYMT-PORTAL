import { randomBytes, scryptSync } from "node:crypto";
import { pathToFileURL } from "node:url";
import { Client } from "pg";

export const OWNER_ACCOUNTS = Object.freeze([
  { email: "videosnymt@gmail.com", full_name: "Rehan", role: "admin", login_id: "REHAN-ADMIN" },
  { email: "neymattstudios@gmail.com", full_name: "OmniCapital", role: "editor", login_id: "OMNICAPITAL-EDITOR" },
  { email: "r9606063@gmail.com", full_name: "OmniCapital", role: "client", login_id: "OMNICAPITAL-CLIENT" },
]);

export const normalizeLoginId = (loginId) => loginId.trim().toUpperCase();

export function hashProvisioningPassword(password, salt = randomBytes(16).toString("hex")) {
  const digest = scryptSync(password, salt, 64).toString("hex");
  return `scrypt$${salt}$${digest}`;
}

/** Applies only the fixed owner-authorized accounts; never changes an existing password hash. */
export function reconcileOwnerAccounts(db, newPasswordHashes, now = new Date().toISOString(), makeId = () => `usr_${randomBytes(12).toString("hex")}`) {
  if (!Array.isArray(db.users)) db.users = [];
  if (!Array.isArray(db.verification_tokens)) db.verification_tokens = [];
  const results = [];

  for (const account of OWNER_ACCOUNTS) {
    let user = db.users.find((item) => item.email?.trim().toLowerCase() === account.email);
    const isNew = !user;
    const loginOwner = db.users.find((item) => item.id !== user?.id && item.login_id && normalizeLoginId(item.login_id) === account.login_id);
    if (loginOwner) throw new Error(`Login ID uniqueness conflict for ${account.login_id}.`);
    const hadPasswordHash = Boolean(user?.password_hash);
    if (!user) {
      const passwordHash = newPasswordHashes[account.email];
      if (typeof passwordHash !== "string" || !passwordHash.startsWith("scrypt$")) {
        throw new Error(`A hashed initial password is required for ${account.email}.`);
      }
      user = {
        id: makeId(), email: account.email, full_name: account.full_name, role: account.role,
        created_at: now, email_verified: true, password_hash: passwordHash,
      };
      db.users.push(user);
    } else {
      user.role = account.role;
      user.full_name = account.full_name;
      user.login_id = account.login_id;
      user.email_verified = true;
      if (!user.password_hash) {
        const passwordHash = newPasswordHashes[account.email];
        if (typeof passwordHash !== "string" || !passwordHash.startsWith("scrypt$")) {
          throw new Error(`A hashed initial password is required for ${account.email}.`);
        }
        user.password_hash = passwordHash;
      }
    }
    if (isNew) user.login_id = account.login_id;
    results.push({ email: account.email, role: account.role, created: isNew, passwordPreserved: !isNew && hadPasswordHash });
  }
  return results;
}

function readHidden(label) {
  return new Promise((resolve, reject) => {
    if (!process.stdin.isTTY || !process.stdout.isTTY || typeof process.stdin.setRawMode !== "function") {
      reject(new Error("Run this command in an interactive terminal so secrets can be entered without echo."));
      return;
    }
    process.stdout.write(label);
    let value = "";
    const onData = (chunk) => {
      for (const char of chunk.toString("utf8")) {
        if (char === "\u0003") {
          cleanup(); process.stdout.write("\n"); reject(new Error("Cancelled.")); return;
        }
        if (char === "\r" || char === "\n") {
          cleanup(); process.stdout.write("\n"); resolve(value); return;
        }
        if (char === "\u0008" || char === "\u007f") value = value.slice(0, -1);
        else if (char >= " ") value += char;
      }
    };
    const cleanup = () => { process.stdin.off("data", onData); process.stdin.setRawMode(false); process.stdin.pause(); };
    process.stdin.setRawMode(true); process.stdin.resume(); process.stdin.on("data", onData);
  });
}

function parseConnectionString(raw, expectedHost, expectedDatabase) {
  const url = new URL(raw);
  if (!["postgres:", "postgresql:"].includes(url.protocol)) throw new Error("The connection must use PostgreSQL.");
  if (url.hostname !== expectedHost) throw new Error("The connection host does not match the host confirmed in the Neon branch Connect panel.");
  if (decodeURIComponent(url.pathname.slice(1)) !== expectedDatabase) throw new Error("The connection database does not match the database confirmed in Neon.");
  url.searchParams.set("sslmode", "verify-full");
  return url.toString();
}

async function main() {
  console.log("Owner account provisioning — no email is sent. Existing password hashes are preserved.");
  const branchConfirmation = await readHidden("Type nymt-preview-test after selecting that branch in Neon Console: ");
  if (branchConfirmation !== "nymt-preview-test") throw new Error("Branch confirmation did not match; no database connection was opened.");
  const expectedHost = (await readHidden("Enter the endpoint hostname shown for nymt-preview-test (not a URL): ")).trim();
  const expectedDatabase = (await readHidden("Enter the database name shown for nymt-preview-test: ")).trim();
  if (!expectedHost || !expectedDatabase) throw new Error("Expected Neon host and database are required.");
  const rawConnectionString = await readHidden("Paste the nymt-preview-test connection string (input hidden): ");
  const connectionString = parseConnectionString(rawConnectionString, expectedHost, expectedDatabase);

  const client = new Client({ connectionString, ssl: { rejectUnauthorized: true }, connectionTimeoutMillis: 10000 });
  try {
    await client.connect();
    const identity = await client.query("SELECT current_database() AS database_name");
    if (identity.rows[0]?.database_name !== expectedDatabase) throw new Error("Connected database does not match the confirmed Neon test database.");
    console.log(`Read-only connection check matched host and database for nymt-preview-test (${expectedDatabase}).`);

    const tableCheck = await client.query("SELECT to_regclass('public.app_state') AS table_name");
    const stateResult = tableCheck.rows[0]?.table_name
      ? await client.query("SELECT data FROM app_state WHERE id = 1")
      : { rows: [] };
    const current = stateResult.rows[0]?.data;
    const users = current && Array.isArray(current.users) ? current.users : [];
    const passwordHashes = {};
    for (const account of OWNER_ACCOUNTS) {
      const existing = users.find((user) => user.email?.trim().toLowerCase() === account.email);
      if (!existing || !existing.password_hash) {
        let password = await readHidden(`Set initial password for ${account.email}: `);
        if (password.length < 8 || password.length > 128) throw new Error("Passwords must be between 8 and 128 characters.");
        const confirmation = await readHidden(`Confirm initial password for ${account.email}: `);
        if (password !== confirmation) throw new Error(`Password confirmation did not match for ${account.email}.`);
        passwordHashes[account.email] = hashProvisioningPassword(password);
        password = "";
      }
    }

    const proceed = await readHidden("Type PROVISION TEST ACCOUNTS to update these three accounts in nymt-preview-test: ");
    if (proceed !== "PROVISION TEST ACCOUNTS") throw new Error("Write confirmation did not match; no account changes were made.");

    await client.query("BEGIN");
    await client.query(`CREATE TABLE IF NOT EXISTS app_state (
      id SMALLINT PRIMARY KEY CHECK (id = 1), data JSONB NOT NULL, updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )`);
    await client.query("INSERT INTO app_state (id, data) VALUES (1, $1::jsonb) ON CONFLICT (id) DO NOTHING", [JSON.stringify({ users: [], projects: [], verification_tokens: [], password_reset_tokens: [], mail_outbox: [], rate_limits: [] })]);
    const locked = await client.query("SELECT data FROM app_state WHERE id = 1 FOR UPDATE");
    const db = locked.rows[0]?.data;
    if (!db || typeof db !== "object" || Array.isArray(db)) throw new Error("The application state has an unexpected shape; no changes were committed.");
    const results = reconcileOwnerAccounts(db, passwordHashes);
    await client.query("UPDATE app_state SET data = $1::jsonb, updated_at = NOW() WHERE id = 1", [JSON.stringify(db)]);
    await client.query("COMMIT");
    for (const result of results) {
      console.log(`${result.created ? "Created" : "Updated role/authorization for"} ${result.email} as ${result.role}; ${result.passwordPreserved ? "existing password preserved" : "password hash set"}.`);
    }
    console.log("Provisioning committed. No email was sent.");
  } catch (error) {
    await client.query("ROLLBACK").catch(() => undefined);
    if (error instanceof Error && /match|confirmation|passwords|unexpected shape|cancelled/i.test(error.message)) throw error;
    throw new Error("Provisioning did not complete. Connection or database operation failed; details withheld to avoid exposing connection information.");
  } finally {
    await client.end().catch(() => undefined);
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch((error) => { console.error(error instanceof Error ? error.message : "Provisioning failed."); process.exitCode = 1; });
}
