import { NextRequest, NextResponse } from 'next/server';
import { sql } from '@vercel/postgres';
import { hashPassword, requireAdmin } from '@/lib/auth';

// DELETE: remove a parent account (and its sessions via CASCADE).
// PATCH { password }: reset a parent account's password, ending old sessions.
export async function DELETE(_req: NextRequest, { params }: { params: { id: string } }) {
  const admin = await requireAdmin();
  if (!admin) return NextResponse.json({ error: 'غير مصرّح' }, { status: 403 });
  await sql`DELETE FROM users WHERE id = ${Number(params.id)} AND role = 'parent'`;
  return NextResponse.json({ ok: true });
}

export async function PATCH(req: NextRequest, { params }: { params: { id: string } }) {
  const admin = await requireAdmin();
  if (!admin) return NextResponse.json({ error: 'غير مصرّح' }, { status: 403 });
  const { password } = await req.json();
  if (!password || password.length < 6) {
    return NextResponse.json({ error: 'كلمة المرور 6 أحرف على الأقل' }, { status: 400 });
  }
  const hash = await hashPassword(password);
  await sql`UPDATE users SET password_hash = ${hash} WHERE id = ${Number(params.id)} AND role = 'parent'`;
  await sql`DELETE FROM sessions WHERE user_id = ${Number(params.id)}`;
  return NextResponse.json({ ok: true });
}
