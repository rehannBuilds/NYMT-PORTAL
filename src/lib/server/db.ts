import { AppDatabase, StoredUser } from "./types";
import { hashPassword, randomId } from "./crypto";
import { assertDatabaseConfigured, pool } from "./postgres";

const EMPTY_DB: AppDatabase = {
  users: [],
  projects: [],
  verification_tokens: [],
  password_reset_tokens: [],
  mail_outbox: [],
  rate_limits: [],
};

let schemaReady: Promise<void> | undefined;

async function ensureSchema() {
  schemaReady ??= pool.query(`
    CREATE TABLE IF NOT EXISTS app_state (
      id SMALLINT PRIMARY KEY CHECK (id = 1),
      data JSONB NOT NULL,
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )
  `).then(() => undefined);
  await schemaReady;
}

function parseState(value: unknown): AppDatabase {
  const parsed = typeof value === "string" ? JSON.parse(value) : value;
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return { ...EMPTY_DB };
  const db = parsed as Partial<AppDatabase>;
  return {
    users: Array.isArray(db.users) ? db.users : [],
    projects: Array.isArray(db.projects) ? db.projects : [],
    verification_tokens: Array.isArray(db.verification_tokens) ? db.verification_tokens : [],
    password_reset_tokens: Array.isArray(db.password_reset_tokens) ? db.password_reset_tokens : [],
    mail_outbox: Array.isArray(db.mail_outbox)
      ? db.mail_outbox.map((entry) => {
          const safeEntry = { ...entry } as typeof entry & {
            token?: string;
            verification_url?: string;
          };
          delete safeEntry.token;
          delete safeEntry.verification_url;
          return { ...safeEntry, text: "Verification email request recorded." };
        })
      : [],
    rate_limits: Array.isArray(db.rate_limits) ? db.rate_limits : [],
  };
}

export async function readDb<T>(fn: (db: AppDatabase) => T): Promise<T> {
  assertDatabaseConfigured();
  await ensureSchema();
  const result = await pool.query("SELECT data FROM app_state WHERE id = 1");
  return fn(parseState(result.rows[0]?.data));
}

export async function mutateDb<T>(fn: (db: AppDatabase) => T | Promise<T>): Promise<T> {
  assertDatabaseConfigured();
  await ensureSchema();
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    await client.query(
      "INSERT INTO app_state (id, data) VALUES (1, $1::jsonb) ON CONFLICT (id) DO NOTHING",
      [JSON.stringify(EMPTY_DB)]
    );
    const result = await client.query("SELECT data FROM app_state WHERE id = 1 FOR UPDATE");
    const db = parseState(result.rows[0]?.data);
    const output = await fn(db);
    await client.query(
      "UPDATE app_state SET data = $1::jsonb, updated_at = NOW() WHERE id = 1",
      [JSON.stringify(db)]
    );
    await client.query("COMMIT");
    return output;
  } catch (error) {
    await client.query("ROLLBACK").catch(() => undefined);
    throw error;
  } finally {
    client.release();
  }
}

export function readDatabase(): Promise<AppDatabase> {
  return readDb((db) => db);
}

export function toPublicUser(user: StoredUser) {
  return {
    id: user.id,
    email: user.email,
    login_id: user.login_id,
    full_name: user.full_name,
    company_name: user.company_name,
    role: user.role,
    avatar_url: user.avatar_url,
    created_at: user.created_at,
    email_verified: user.email_verified,
    activation_pending: !user.email_verified && !user.password_hash,
  };
}

/** Provision an initial admin only when both credentials are explicitly configured. */
export async function ensureBootstrapAdmin(): Promise<void> {
  const email = process.env.ADMIN_BOOTSTRAP_EMAIL?.trim().toLowerCase();
  const password = process.env.ADMIN_BOOTSTRAP_PASSWORD;
  if (!email || !password || password.length < 16) return;

  await mutateDb(async (db) => {
    const existing = db.users.find((user) => user.email.toLowerCase() === email);
    if (!existing) {
      db.users.push({
        id: randomId("usr_admin"),
        email,
        full_name: process.env.ADMIN_BOOTSTRAP_NAME?.trim() || "Studio Admin",
        role: "admin",
        created_at: new Date().toISOString(),
        email_verified: true,
        password_hash: await hashPassword(password),
      });
    }
  });
}
