import { NextRequest, NextResponse } from 'next/server';
import { sql } from '@/lib/db';
import { ensureSchema } from '@/lib/db';
import { hashPassword, requireAdmin } from '@/lib/auth';

// Admin only. Passwords are hashed server-side with bcrypt; never returned.
export async function GET() {
  const admin = await requireAdmin();
  if (!admin) return NextResponse.json({ error: 'غير مصرّح' }, { status: 403 });
  await ensureSchema();
  const rows = await sql`
    SELECT id, username, role, display_name, child_name, phone, disabled, created_at FROM users
    WHERE role = 'parent' ORDER BY created_at DESC`;
  return NextResponse.json({ accounts: rows.rows });
}

export async function POST(req: NextRequest) {
  const admin = await requireAdmin();
  if (!admin) return NextResponse.json({ error: 'غير مصرّح' }, { status: 403 });
  const { username, password, display_name, child_name, phone } = await req.json();
  if (!username || !password || password.length < 6) {
    return NextResponse.json({ error: 'أدخل اسم مستخدم وكلمة مرور من 6 أحرف على الأقل' }, { status: 400 });
  }
  // Usernames are stored normalized (trimmed, lowercase) so a parent can
  // never fail to log in over a stray space or capital letter.
  const cleanUser = String(username).trim().toLowerCase();
  if (!cleanUser) {
    return NextResponse.json({ error: 'أدخل اسم مستخدم صحيح' }, { status: 400 });
  }
  const hash = await hashPassword(password);
  try {
    const rows = await sql`
      INSERT INTO users (username, password_hash, role, display_name, child_name, phone, disabled)
      VALUES (${cleanUser}, ${hash}, 'parent', ${display_name || null}, ${child_name || null}, ${phone || null}, FALSE)
      RETURNING id, username, role, display_name, child_name, phone, disabled, created_at`;
    // New accounts are active immediately (disabled = FALSE): no extra
    // activation step, the parent can sign in right away.
    return NextResponse.json({ account: rows.rows[0] }, { status: 201 });
  } catch {
    return NextResponse.json({ error: 'اسم المستخدم هذا موجود بالفعل' }, { status: 409 });
  }
}
