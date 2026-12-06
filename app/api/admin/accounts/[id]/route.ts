import { NextRequest, NextResponse } from 'next/server';
import { sql } from '@/lib/db';
import { hashPassword, requireAdmin } from '@/lib/auth';

// DELETE: remove a parent account (and its sessions via CASCADE).
// PATCH: reset a parent account's password (ending old sessions),
// edit display_name / child_name / phone, or disable / re-enable it.
// Disabling also deletes the account's live sessions at once, so a
// signed-in parent is kicked out immediately.
export async function DELETE(_req: NextRequest, { params }: { params: { id: string } }) {
  const admin = await requireAdmin();
  if (!admin) return NextResponse.json({ error: 'غير مصرّح' }, { status: 403 });
  await sql`DELETE FROM users WHERE id = ${Number(params.id)} AND role = 'parent'`;
  return NextResponse.json({ ok: true });
}

export async function PATCH(req: NextRequest, { params }: { params: { id: string } }) {
  const admin = await requireAdmin();
  if (!admin) return NextResponse.json({ error: 'غير مصرّح' }, { status: 403 });
  const id = Number(params.id);
  const body = await req.json();
  if (body.password !== undefined) {
    if (!body.password || body.password.length < 6) {
      return NextResponse.json({ error: 'كلمة المرور 6 أحرف على الأقل' }, { status: 400 });
    }
    const hash = await hashPassword(body.password);
    await sql`UPDATE users SET password_hash = ${hash} WHERE id = ${id} AND role = 'parent'`;
    await sql`DELETE FROM sessions WHERE user_id = ${id}`;
    return NextResponse.json({ ok: true });
  }
  if (body.disabled !== undefined) {
    const disabled = !!body.disabled;
    await sql`UPDATE users SET disabled = ${disabled} WHERE id = ${id} AND role = 'parent'`;
    if (disabled) {
      await sql`DELETE FROM sessions WHERE user_id = ${id}`;
    }
    return NextResponse.json({ ok: true });
  }
  // Edit display name / child name / phone (only provided fields change).
  // Built as a dynamic template for the shared sql tag: each value is
  // still a bound $n parameter, never interpolated.
  const parts: string[] = [];
  const vals: unknown[] = [];
  if (body.display_name !== undefined) { parts.push('display_name = '); vals.push(body.display_name || null); }
  if (body.child_name !== undefined) { parts.push('child_name = '); vals.push(body.child_name || null); }
  if (body.phone !== undefined) { parts.push('phone = '); vals.push(body.phone || null); }
  if (parts.length === 0) {
    return NextResponse.json({ error: 'لا يوجد ما يتم تعديله' }, { status: 400 });
  }
  const strings: string[] = ['UPDATE users SET '];
  parts.forEach((p, i) => {
    strings[strings.length - 1] += p;
    if (i < parts.length - 1) strings.push(', ');
    else strings.push(' WHERE id = ');
  });
  strings.push(" AND role = 'parent'");
  await sql(strings as unknown as TemplateStringsArray, ...vals, id);
  return NextResponse.json({ ok: true });
}
