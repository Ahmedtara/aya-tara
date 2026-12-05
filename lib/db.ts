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
// The DATABASE_URL_POOLED value in this Vercel project turned out to be a
// DIRECT string, so createPool() is tried first and, if it rejects the
// string, a direct client is used instead — the build must never fail at
// import time because of this.
// No credential, password, hash, or connection string value is stored
// here — only the names of the environment variables.


const pooledConnectionString = process.env.DATABASE_URL_POOLED || undefined;


// Production path: prefer a pool over the pooled connection string.
// VercelPool.sql works over HTTP, so no connect() call is needed.
// createPool() throws 'invalid_connection_string' at import time if the
// string is actually a direct one, so fall back to a direct client.
let pool: ReturnType<typeof createPool> | undefined;
if (pooledConnectionString) {
  try {
    pool = createPool({ connectionString: pooledConnectionString });
  } catch {
    pool = undefined;
  }
}


// Fallback path (e.g. local development without a pooled URL, or a pooled
// variable that actually holds a direct string): a single direct client.
// It needs connect() before its first query, so connect lazily, exactly
// once. Try each candidate in turn; createClient() rejects pooled
// strings, so a bad candidate is skipped.
const directCandidates = [
  process.env.POSTGRES_URL_NON_POOLING,
  process.env.POSTGRES_URL,
  pooledConnectionString,
].filter((value): value is string => Boolean(value));

let directClient: ReturnType<typeof createClient> | undefined;
if (!pool) {
  for (const candidate of directCandidates) {
    try {
      directClient = createClient({ connectionString: candidate });
      break;
    } catch {
      directClient = undefined;
    }
  }
}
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


// Create the tables if they do not exist yet (idempotent).
// Called on first use (login / admin actions) and at application startup.
export async function ensureSchema(): Promise<void> {
  await sql`CREATE TABLE IF NOT EXISTS users (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name TEXT NOT NULL,
    phone TEXT NOT NULL UNIQUE,
    role TEXT NOT NULL,
    grade TEXT,
    password_hash TEXT NOT NULL,
    is_active BOOLEAN NOT NULL DEFAULT true,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
  )`;
  await sql`CREATE TABLE IF NOT EXISTS settings (
    key TEXT PRIMARY KEY,
    value TEXT NOT NULL,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
  )`;
}


export async function getSetting(key: string): Promise<string | null> {
  const { rows } = await sql<{ value: string }>`SELECT value FROM settings WHERE key = ${key}`;
  return rows[0]?.value ?? null;
}


export async function setSetting(key: string, value: string): Promise<void> {
  await sql`INSERT INTO settings (key, value, updated_at)
    VALUES (${key}, ${value}, now())
    ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_at = now()`;
}


// Create the first admin account from environment variables if it does not
// exist yet. Runs at startup; does nothing if the admin already exists.
export async function ensureAdmin(): Promise<void> {
  await ensureSchema();
  const adminName = process.env.ADMIN_NAME || 'admin';
  const adminPhone = process.env.ADMIN_PHONE || 'admin';
  const adminHash = process.env.ADMIN_PASSWORD_HASH || '';
  if (!adminHash) return;
  const { rows } = await sql<{ id: string }>`SELECT id FROM users WHERE phone = ${adminPhone} LIMIT 1`;
  if (rows.length > 0) return;
  await sql`INSERT INTO users (name, phone, role, grade, password_hash, is_active)
    VALUES (${adminName}, ${adminPhone}, 'admin', NULL, ${adminHash}, true)`;
}
