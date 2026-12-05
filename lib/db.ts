import { createClient, createPool } from '@vercel/postgres';
import type { QueryResult, QueryResultRow } from '@vercel/postgres';

// All database access in this project goes through this shared `sql` tag.
// Do NOT import `sql` from '@vercel/postgres' anywhere else.
//
// Why: Vercel's Prisma Postgres sets POSTGRES_URL to a DIRECT connection
// string, while the default `sql` export from '@vercel/postgres' builds a
// pool from POSTGRES_URL. That throws at import time and every login
// failed with HTTP 500:
//   VercelPostgresError - 'invalid_connection_string': This connection
//   string is meant to be used with a direct connection. Make sure to use
//   a pooled connection string or try 'createClient()' instead.
// So the pool must be built from a POOLED string (DATABASE_URL_POOLED).
//
// Note the two helpers are opposites by design (checked in the library):
// - createPool() only accepts POOLED strings (it rejects direct ones).
// - createClient() only accepts DIRECT strings (it rejects pooled ones).
// So the pooled string goes to createPool(), and createClient() is only
// the fallback for environments that have no pooled string at all.
// No credential, password, hash, or connection string value is stored
// here — only the names of the environment variables.

const pooledConnectionString = process.env.DATABASE_URL_POOLED || undefined;

const directConnectionString =
  process.env.POSTGRES_URL_NON_POOLING || process.env.POSTGRES_URL || undefined;

// Production path: a pool over the pooled connection string.
// VercelPool.sql works over HTTP, so no connect() call is needed.
const pool = pooledConnectionString
  ? createPool({ connectionString: pooledConnectionString })
  : undefined;

// Fallback path (e.g. local development without a pooled URL):
// a single direct client. It needs connect() before its first query,
// so connect lazily, exactly once.
const directClient =
  !pool && directConnectionString
    ? createClient({ connectionString: directConnectionString })
    : undefined;
let directClientConnected = false;

export async function sql<O extends QueryResultRow>(
  strings: TemplateStringsArray,
  ...values: unknown[]
): Promise<QueryResult<O>> {
  if (pool) return pool.sql<O>(strings, ...(values as never[]));
  if (directClient) {
    if (!directClientConnected) {
      await directClient.connect();
      directClientConnected = true;
    }
    return directClient.sql<O>(strings, ...(values as never[]));
  }
  throw new Error(
    'No database connection string configured (expected DATABASE_URL_POOLED or POSTGRES_URL_NON_POOLING).'
  );
}

// Creates the tables on first use. Safe to run on every request.
export async function ensureSchema() {
  await sql`
    CREATE TABLE IF NOT EXISTS users (
      id SERIAL PRIMARY KEY,
      username TEXT UNIQUE NOT NULL,
      password_hash TEXT NOT NULL,
      role TEXT NOT NULL CHECK (role IN ('admin', 'parent')),
      display_name TEXT,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )`;
  await sql`
    CREATE TABLE IF NOT EXISTS sessions (
      id SERIAL PRIMARY KEY,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      token_hash TEXT UNIQUE NOT NULL,
      expires_at TIMESTAMPTZ NOT NULL,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )`;
}

// Seeds the single admin account (username: ayatara) exactly once,
// from the bcrypt hash in ADMIN_PASSWORD_HASH. The plain password is
// NEVER stored in this repo, in code, or in the database.
export async function ensureAdmin() {
  const hash = process.env.ADMIN_PASSWORD_HASH;
  if (!hash) return;
  await ensureSchema();
  const existing = await sql`SELECT id FROM users WHERE username = 'ayatara'`;
  if (existing.rows.length > 0) return;
  await sql`
    INSERT INTO users (username, password_hash, role, display_name)
    VALUES ('ayatara', ${hash}, 'admin', 'إدارة المنصة')
    ON CONFLICT (username) DO NOTHING`;
}
