import { sql } from '@vercel/postgres';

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
