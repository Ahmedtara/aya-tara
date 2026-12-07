import { NextResponse } from 'next/server';
import { sql, ensureSchema } from '@/lib/db';
import { requireUser } from '@/lib/auth';

// Mark the admin's replies as seen (fixed23). Parent-only, and only
// their OWN inquiries: when the parent opens their notifications
// section, the client calls this so the unread-reply badge clears.
export async function POST() {
  const user = await requireUser();
  if (!user) return NextResponse.json({ error: 'غير مصرّح' }, { status: 401 });
  if (user.role !== 'parent') return NextResponse.json({ error: 'للأولياء الأمور فقط' }, { status: 403 });
  await ensureSchema();
  const rows = await sql`
    UPDATE inquiries SET reply_seen = TRUE
    WHERE user_id = ${user.id} AND reply IS NOT NULL AND reply_seen = FALSE
    RETURNING id`;
  return NextResponse.json({ marked: rows.rows.length });
}
