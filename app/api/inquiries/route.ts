import { NextRequest, NextResponse } from 'next/server';
import { sql, ensureSchema } from '@/lib/db';
import { requireUser } from '@/lib/auth';

// Parent inquiries (fixed20).
// - Parent: GET lists only their own inquiries (with admin replies);
//   POST sends a new inquiry.
// - Admin: GET lists ALL inquiries, newest first, with each parent's
//   display name and username; replies are sent via PATCH /api/inquiries/[id].

export async function GET() {
  const user = await requireUser();
  if (!user) return NextResponse.json({ error: 'غير مصرّح' }, { status: 401 });
  await ensureSchema();
  if (user.role === 'admin') {
    const rows = await sql`
      SELECT i.id, i.user_id, i.parent_name, i.message, i.reply, i.reply_seen, i.replied_at, i.created_at,
             u.username, u.display_name, u.child_name
      FROM inquiries i JOIN users u ON u.id = i.user_id
      ORDER BY i.created_at DESC`;
    return NextResponse.json({ inquiries: rows.rows });
  }
  const rows = await sql`
    SELECT id, user_id, parent_name, message, reply, reply_seen, replied_at, created_at
    FROM inquiries WHERE user_id = ${user.id} ORDER BY created_at DESC`;
  return NextResponse.json({ inquiries: rows.rows });
}

export async function POST(req: NextRequest) {
  const user = await requireUser();
  if (!user) return NextResponse.json({ error: 'غير مصرّح' }, { status: 401 });
  if (user.role !== 'parent') return NextResponse.json({ error: 'الاستفسارات لأولياء الأمور فقط' }, { status: 403 });
  const body = await req.json();
  const message = String(body.message ?? '').trim();
  if (!message) return NextResponse.json({ error: 'اكتب استفسارك أولاً' }, { status: 400 });
  if (message.length > 2000) return NextResponse.json({ error: 'الاستفسار طويل جداً — اختصره من فضلك' }, { status: 400 });
  await ensureSchema();
  const rows = await sql`
    INSERT INTO inquiries (user_id, parent_name, message)
    VALUES (${user.id}, ${user.display_name || user.username}, ${message})
    RETURNING id, user_id, parent_name, message, reply, reply_seen, replied_at, created_at`;
  return NextResponse.json({ inquiry: rows.rows[0] }, { status: 201 });
}
