import { Pool } from 'pg';
import type { QueryResult, QueryResultRow } from 'pg';

// All database access in this project goes through this shared `sql` tag.
// Do NOT import a database client anywhere else.
//
// Why plain `pg` and not `@vercel/postgres`:
// The database is Prisma Postgres (aya-tara-postgres), and every
// connection string Vercel provides for it (POSTGRES_URL, DATABASE_URL,
// DATABASE_URL_POOLED) is a DIRECT string, not a pooled one.
// `@vercel/postgres` has two helpers with opposite requirements:
//   - createPool() only accepts POOLED strings (rejects direct ones with
//     'invalid_connection_string'), which broke every login with HTTP 500.
//   - createClient() only accepts DIRECT strings, and reusing its
//     connect() call threw 'Client has already been connected', which
//     broke login again after the first fix.
// A plain `pg` Pool wants exactly a direct connection string, uses plain
// TCP (no WebSocket, no Prisma driver), and never needs a connect() call,
// so none of those failure modes apply.
// No credential, password, hash, or connection string value is stored
// here — only the names of the environment variables.

const connectionString =
  process.env.POSTGRES_URL || process.env.DATABASE_URL || undefined;

const pool = connectionString
  ? new Pool({
      connectionString,
      ssl: { rejectUnauthorized: false },
    })
  : undefined;

// Template-tag query with the same call signature the rest of the code
// already uses: sql`SELECT ... ${value}` — values become $1, $2, ...
// parameters, so they are always sent safely, never interpolated.
export async function sql<O extends QueryResultRow>(
  strings: TemplateStringsArray,
  ...values: unknown[]
): Promise<QueryResult<O>> {
  if (!pool) {
    throw new Error(
      'No database connection string configured (expected POSTGRES_URL or DATABASE_URL).'
    );
  }
  let text = strings[0];
  for (let i = 0; i < values.length; i++) {
    text += `$${i + 1}` + strings[i + 1];
  }
  return pool.query<O>(text, values);
}

// Parameterised raw query for statements the template tag cannot build,
// e.g. a multi-row INSERT whose placeholder count depends on the input
// (fixed26 batch progress upsert). Values still go through $1, $2, ...
// parameters — never string interpolation of user data.
export async function query<O extends QueryResultRow>(
  text: string,
  values: unknown[]
): Promise<QueryResult<O>> {
  if (!pool) {
    throw new Error(
      'No database connection string configured (expected POSTGRES_URL or DATABASE_URL).'
    );
  }
  return pool.query<O>(text, values);
}

// Creates the tables on first use. Runs once per server instance:
// the login route used to run this twice per sign-in (once via
// ensureAdmin, once via createSession) and /api/auth/me ran it again,
// so every sign-in paid for up to 7 sequential database round trips
// before the user even reached the app. If setup fails, the cached
// promise is cleared so the next request retries instead of reusing
// the same rejection.
let schemaReady: Promise<void> | null = null;
export function ensureSchema() {
  if (!schemaReady) {
    schemaReady = (async () => {
      await sql`
    CREATE TABLE IF NOT EXISTS users (
      id SERIAL PRIMARY KEY,
      username TEXT UNIQUE NOT NULL,
      password_hash TEXT NOT NULL,
      role TEXT NOT NULL CHECK (role IN ('admin', 'parent')),
      display_name TEXT,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )`;
      // Added for parent-account controls and child progress (fixed17):
      // disabled = admin can suspend an account at any time;
      // child_name = the child linked to a parent account;
      // phone = optional parent phone. IF NOT EXISTS keeps old DBs working.
      await sql`ALTER TABLE users ADD COLUMN IF NOT EXISTS disabled BOOLEAN NOT NULL DEFAULT FALSE`;
      await sql`ALTER TABLE users ADD COLUMN IF NOT EXISTS child_name TEXT`;
      await sql`ALTER TABLE users ADD COLUMN IF NOT EXISTS phone TEXT`;
      await sql`
    CREATE TABLE IF NOT EXISTS sessions (
      id SERIAL PRIMARY KEY,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      token_hash TEXT UNIQUE NOT NULL,
      expires_at TIMESTAMPTZ NOT NULL,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )`;
      // Child profiles (fixed20): one profile per parent account, saved
      // on the server when the parent submits the child data form.
      // The parent sees it as a read-only card afterwards and can never
      // edit it; only the admin edits it (from /admin or the in-app
      // accounts page). IF NOT EXISTS keeps old DBs working.
      await sql`
    CREATE TABLE IF NOT EXISTS child_profiles (
      id SERIAL PRIMARY KEY,
      user_id INTEGER NOT NULL UNIQUE REFERENCES users(id) ON DELETE CASCADE,
      guardian TEXT,
      relation TEXT,
      phone TEXT,
      email TEXT,
      child_name TEXT,
      age TEXT,
      gender TEXT,
      city TEXT,
      diagnosis TEXT,
      goal TEXT,
      concerns TEXT,
      notes TEXT,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )`;
      // Parent inquiries (fixed20): a parent writes a question, the
      // admin sees it in notifications and replies; the reply is shown
      // to the parent in their own notifications section.
      // reply_seen (fixed23): the parent has opened their notifications
      // and seen the admin's reply — drives the parent's unread-reply
      // badge. IF NOT EXISTS keeps old DBs working.
      await sql`ALTER TABLE inquiries ADD COLUMN IF NOT EXISTS reply_seen BOOLEAN NOT NULL DEFAULT FALSE`;
      await sql`
    CREATE TABLE IF NOT EXISTS inquiries (
      id SERIAL PRIMARY KEY,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      parent_name TEXT,
      message TEXT NOT NULL,
      reply TEXT,
      replied_at TIMESTAMPTZ,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )`;
      // Child progress (fixed21): the child's play progress (games
      // played, levels won, stars, last played, per game) now lives on
      // the server, linked to the parent account, so it shows in the
      // parent's «تطوّر طفلي» section and under each account in /admin
      // from ANY device — not only the device the child played on.
      // One row per (parent, game); values only ever grow (max-merge),
      // so progress from several devices can never erase each other.
      await sql`
    CREATE TABLE IF NOT EXISTS child_progress (
      id SERIAL PRIMARY KEY,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      game TEXT NOT NULL,
      plays INTEGER NOT NULL DEFAULT 0,
      wins INTEGER NOT NULL DEFAULT 0,
      stars INTEGER NOT NULL DEFAULT 0,
      last_played TIMESTAMPTZ,
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      UNIQUE (user_id, game)
    )`;
      // Indexes (fixed26): inquiries are read per parent and counted
      // while unanswered; sessions are deleted/looked up per user when
      // an account is disabled. The UNIQUE constraints already index
      // users.username, sessions.token_hash, child_profiles.user_id
      // and child_progress(user_id, game).
      await sql`CREATE INDEX IF NOT EXISTS inquiries_user_created_idx ON inquiries (user_id, created_at DESC)`;
      await sql`CREATE INDEX IF NOT EXISTS sessions_user_idx ON sessions (user_id)`;
    })().catch((e) => {
      schemaReady = null;
      throw e;
    });
  }
  return schemaReady;
}

// Seeds the single admin account (username: ayatara) from the bcrypt
// hash in ADMIN_PASSWORD_HASH, and keeps it in sync with that variable:
// if the account already exists but its stored hash differs from the
// env hash (i.e. the admin password was rotated by changing the env
// var), the stored hash is updated, so the new password works.
// The plain password is NEVER stored in this repo, in code, or in
// the database.
export async function ensureAdmin() {
  const hash = process.env.ADMIN_PASSWORD_HASH;
  if (!hash) return;
  await ensureSchema();
  await sql`
    INSERT INTO users (username, password_hash, role, display_name)
    VALUES ('ayatara', ${hash}, 'admin', 'إدارة المنصة')
    ON CONFLICT (username) DO UPDATE SET password_hash = EXCLUDED.password_hash`;
}
