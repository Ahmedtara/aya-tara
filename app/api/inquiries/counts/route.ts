import { NextResponse } from 'next/server';
import { sql, ensureSchema } from '@/lib/db';
import { requireUser } from '@/lib/auth';

// Notification counts (fixed23) — everything comes from the server,
// never from local state:
// - Admin: per-parent count of UNANSWERED inquiries (reply IS NULL)
//   for the badge next to each account, plus the total pending count
//   for the notifications-section header.
// - Parent: number of admin replies they have NOT seen yet
//   (reply IS NOT NULL AND reply_seen = FALSE) for their unread badge.
export async function GET() {
  const user = await requireUser();
  if (!user) return NextResponse.json({ error: 'غير مصرّح' }, { status: 401 });
  await ensureSchema();
  if (user.role === 'admin') {
    const rows = await sql`
      SELECT user_id, COUNT(*)::int AS n
      FROM inquiries WHERE reply IS NULL GROUP BY user_id`;
    const by_user: Record<number, number> = {};
    let total_pending = 0;
    for (const r of rows.rows as Array<{ user_id: number; n: number }>) {
      by_user[r.user_id] = r.n;
      total_pending += r.n;
    }
    return NextResponse.json({ by_user, total_pending });
  }
  const rows = await sql`
    SELECT COUNT(*)::int AS n FROM inquiries
    WHERE user_id = ${user.id} AND reply IS NOT NULL AND reply_seen = FALSE`;
  return NextResponse.json({ unread_replies: (rows.rows[0] as { n: number }).n });
}
