import { NextRequest, NextResponse } from 'next/server';
import { sql } from '@vercel/postgres';
import { ensureSchema } from '@/lib/db';
import { hashPassword, requireAdmin } from '@/lib/auth';

// Admin only. Passwords are hashed server-side with bcrypt; never returned.
export async function GET() {
  const admin = await requireAdmin();
  if (!admin) return NextResponse.json({ error: 'غير مصرّح' }, { status: 403 });
  await ensureSchema();
  const rows = await sql`
    SELECT id, username, role, display_name, created_at FROM users
    WHERE role = 'parent' ORDER BY created_at DESC`;
  return NextResponse.json({ accounts: rows.rows });
}

export async function POST(req: NextRequest) {
  const admin = await requireAdmin();
  if (!admin) return NextResponse.json({ error: 'غير مصرّح' }, { status: 403 });
  const { username, password, display_name } = await req.json();
  if (!username || !password || password.length < 6) {
    return NextResponse.json({ error: 'أدخل اسم مستخدم وكلمة مرور من 6 أحرف على الأقل' }, { status: 400 });
  }
  const hash = await hashPassword(password);
  try {
    const rows = await sql`
      INSERT INTO users (username, password_hash, role, display_name)
      VALUES (${username.trim()}, ${hash}, 'parent', ${display_name || null})
      RETURNING id, username, role, display_name, created_at`;
    return NextResponse.json({ account: rows.rows[0] }, { status: 201 });
  } catch {
    return NextResponse.json({ error: 'اسم المستخدم هذا موجود بالفعل' }, { status: 409 });
  }
}
