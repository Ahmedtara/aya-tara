import bcrypt from 'bcryptjs';
import crypto from 'crypto';
import { cookies } from 'next/headers';
import { sql } from './db';
import { ensureSchema } from './db';

export const COOKIE_NAME = 'maan_session';

export type SessionUser = {
  id: number;
  username: string;
  role: 'admin' | 'parent';
  display_name: string | null;
  child_name: string | null;
  disabled: boolean;
};

export async function hashPassword(plain: string) {
  return bcrypt.hash(plain, 12);
}

export async function verifyPassword(plain: string, hash: string) {
  return bcrypt.compare(plain, hash);
}

function tokenHash(token: string) {
  return crypto.createHash('sha256').update(token).digest('hex');
}

export async function createSession(userId: number): Promise<string> {
  await ensureSchema();
  const token = crypto.randomBytes(32).toString('hex');
  const expires = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000); // 30 days
  await sql`
    INSERT INTO sessions (user_id, token_hash, expires_at)
    VALUES (${userId}, ${tokenHash(token)}, ${expires.toISOString()})`;
  return token;
}

export async function getSessionUser(token?: string | null): Promise<SessionUser | null> {
  if (!token) return null;
  await ensureSchema();
  const rows = await sql`
    SELECT u.id, u.username, u.role, u.display_name, u.child_name, u.disabled
    FROM sessions s JOIN users u ON u.id = s.user_id
    WHERE s.token_hash = ${tokenHash(token)} AND s.expires_at > NOW()
      AND u.disabled = FALSE`;
  if (rows.rows.length === 0) return null;
  const u = rows.rows[0] as SessionUser;
  // pg returns booleans as true/false already; keep the shape explicit.
  u.disabled = !!u.disabled;
  return u;
}

export async function destroySession(token?: string | null) {
  if (!token) return;
  await sql`DELETE FROM sessions WHERE token_hash = ${tokenHash(token)}`;
}

export async function requireUser(): Promise<SessionUser | null> {
  const token = cookies().get(COOKIE_NAME)?.value;
  return getSessionUser(token);
}

export async function requireAdmin(): Promise<SessionUser | null> {
  const user = await requireUser();
  return user && user.role === 'admin' ? user : null;
}

export function sessionCookieOptions(maxAgeSeconds = 30 * 24 * 60 * 60) {
  return {
    httpOnly: true,
    secure: true,
    sameSite: 'lax' as const,
    path: '/',
    maxAge: maxAgeSeconds
  };
}
