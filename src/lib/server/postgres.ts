import { Pool } from "pg";
import { withFullSslVerification } from "./postgres-url";

const globalForPg = globalThis as unknown as {
  pgPool?: Pool;
};

export const pool =
  globalForPg.pgPool ??
  new Pool({
    connectionString: (() => {
      const configured = process.env.POSTGRES_URL || process.env.DATABASE_URL || process.env.POSTGRES_PRISMA_URL;
      return configured ? withFullSslVerification(configured) : undefined;
    })(),
    max: 3,
    connectionTimeoutMillis: 10_000,
    idleTimeoutMillis: 30_000,
  });

if (process.env.NODE_ENV !== "production") {
  globalForPg.pgPool = pool;
}

export function assertDatabaseConfigured() {
  if (!(process.env.POSTGRES_URL || process.env.DATABASE_URL || process.env.POSTGRES_PRISMA_URL)) {
    throw new Error("Database is not configured. Set POSTGRES_URL in the server environment.");
  }
}
