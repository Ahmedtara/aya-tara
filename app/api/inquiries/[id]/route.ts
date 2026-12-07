import { NextRequest, NextResponse } from 'next/server';
import { sql, ensureSchema } from '@/lib/db';
import { requireAdmin } from '@/lib/auth';

// Admin reply to a parent inquiry (fixed20). Admin-only: the reply is
// saved on the server with its timestamp, and the parent sees it in
// their own notifications section from any device.
export async function PATCH(req: NextRequest, { params }: { params: { id: string } }) {
  const admin = await requireAdmin();
  if (!admin) return NextResponse.json({ error: 'غير مصرّح' }, { status: 403 });
  const id = Number(params.id);
  if (!Number.isFinite(id)) return NextResponse.json({ error: 'استفسار غير صحيح' }, { status: 400 });
  const body = await req.json();
  const reply = String(body.reply ?? '').trim();
  if (!reply) return NextResponse.json({ error: 'اكتب الرد أولاً' }, { status: 400 });
  if (reply.length > 2000) return NextResponse.json({ error: 'الرد طويل جداً — اختصره من فضلك' }, { status: 400 });
  await ensureSchema();
  const rows = await sql`
    UPDATE inquiries SET reply = ${reply}, replied_at = NOW(), reply_seen = FALSE WHERE id = ${id}
    RETURNING id, user_id, parent_name, message, reply, reply_seen, replied_at, created_at`;
  if (rows.rows.length === 0) return NextResponse.json({ error: 'الاستفسار غير موجود' }, { status: 404 });
  return NextResponse.json({ inquiry: rows.rows[0] });
}
