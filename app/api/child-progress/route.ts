import { NextRequest, NextResponse } from 'next/server';
import { sql, query, ensureSchema } from '@/lib/db';
import { requireUser, requireAdmin } from '@/lib/auth';

// Child progress on the server (fixed21).
// Before this, progress lived only in the playing device's localStorage,
// so it never showed in /admin or on any other device. Now every play
// and win is saved here, linked to the parent account, and:
// - Parent: GET returns their own progress; POST merges (max per game)
//   the progress recorded on this device. The parent's «تطوّر طفلي»
//   section reads the merged result, so it works from any device.
// - Admin: GET ?user_id=<id> returns one parent's progress;
//   GET ?all=1 returns every parent's progress keyed by user id, so
//   /admin shows the summary under each account from any device.
// Values only ever grow (max-merge), so progress from several devices
// can never erase each other.

type GameProgress = {
  plays: number;
  wins: number;
  stars: number;
  lastPlayed: string | null;
};

function toGames(rows: Array<{ game: string; plays: number; wins: number; stars: number; last_played: string | null }>) {
  const games: Record<string, GameProgress> = {};
  for (const r of rows) {
    games[r.game] = {
      plays: Number(r.plays) || 0,
      wins: Number(r.wins) || 0,
      stars: Number(r.stars) || 0,
      lastPlayed: r.last_played ? new Date(r.last_played).toISOString() : null,
    };
  }
  return games;
}

function cleanGames(body: unknown): Record<string, GameProgress> | null {
  if (!body || typeof body !== 'object') return null;
  const input = (body as { games?: unknown }).games;
  if (!input || typeof input !== 'object' || Array.isArray(input)) return null;
  const out: Record<string, GameProgress> = {};
  const keys = Object.keys(input as Record<string, unknown>);
  if (keys.length > 30) return null;
  for (const k of keys) {
    if (!/^[a-z0-9-]+$/i.test(k) || k.length > 64) return null;
    const v = (input as Record<string, unknown>)[k];
    if (!v || typeof v !== 'object' || Array.isArray(v)) return null;
    const vv = v as Record<string, unknown>;
    const num = (x: unknown) => {
      const n = Math.floor(Number(x));
      return Number.isFinite(n) ? Math.max(0, Math.min(100000, n)) : 0;
    };
    let lastPlayed: string | null = null;
    if (typeof vv.lastPlayed === 'string' && vv.lastPlayed) {
      const d = new Date(vv.lastPlayed);
      if (!Number.isNaN(d.getTime())) lastPlayed = d.toISOString();
    }
    out[k] = { plays: num(vv.plays), wins: num(vv.wins), stars: num(vv.stars), lastPlayed };
  }
  return out;
}

export async function GET(req: NextRequest) {
  const user = await requireUser();
  if (!user) return NextResponse.json({ error: 'غير مصرّح' }, { status: 401 });
  await ensureSchema();
  const q = req.nextUrl.searchParams;
  if (q.get('all') === '1') {
    if (user.role !== 'admin') return NextResponse.json({ error: 'غير مصرّح' }, { status: 403 });
    const rows = await sql`
      SELECT user_id, game, plays, wins, stars, last_played
      FROM child_progress ORDER BY user_id, game`;
    const progress: Record<number, Record<string, GameProgress>> = {};
    for (const r of rows.rows) {
      const uid = Number(r.user_id);
      if (!progress[uid]) progress[uid] = {};
      progress[uid][String(r.game)] = {
        plays: Number(r.plays) || 0,
        wins: Number(r.wins) || 0,
        stars: Number(r.stars) || 0,
        lastPlayed: r.last_played ? new Date(String(r.last_played)).toISOString() : null,
      };
    }
    return NextResponse.json({ progress });
  }
  let userId = user.id;
  const uidParam = q.get('user_id');
  if (uidParam) {
    if (user.role !== 'admin') return NextResponse.json({ error: 'غير مصرّح' }, { status: 403 });
    userId = Number(uidParam);
    if (!Number.isFinite(userId)) return NextResponse.json({ error: 'حساب غير صحيح' }, { status: 400 });
  }
  const rows = await sql<{ game: string; plays: number; wins: number; stars: number; last_played: string | null }>`
    SELECT game, plays, wins, stars, last_played
    FROM child_progress WHERE user_id = ${userId} ORDER BY game`;
  return NextResponse.json({ games: toGames(rows.rows) });
}

export async function POST(req: NextRequest) {
  const user = await requireUser();
  if (!user) return NextResponse.json({ error: 'غير مصرّح' }, { status: 401 });
  if (user.role !== 'parent') return NextResponse.json({ error: 'تقدّم الطفل لأولياء الأمور فقط' }, { status: 403 });
  const body = await req.json().catch(() => null);
  const incoming = cleanGames(body);
  if (!incoming) return NextResponse.json({ error: 'بيانات تقدّم غير صحيحة' }, { status: 400 });
  await ensureSchema();
  // Merge with what the server already has (max per game, latest
  // lastPlayed), then upsert the merged values — progress from any
  // device is kept, never overwritten by an older device.
  const existing = await sql<{ game: string; plays: number; wins: number; stars: number; last_played: string | null }>`
    SELECT game, plays, wins, stars, last_played
    FROM child_progress WHERE user_id = ${user.id}`;
  const merged = toGames(existing.rows);
  for (const k of Object.keys(incoming)) {
    const cur = merged[k] || { plays: 0, wins: 0, stars: 0, lastPlayed: null };
    const inc = incoming[k];
    merged[k] = {
      plays: Math.max(cur.plays, inc.plays),
      wins: Math.max(cur.wins, inc.wins),
      stars: Math.max(cur.stars, inc.stars),
      lastPlayed:
        inc.lastPlayed && (!cur.lastPlayed || inc.lastPlayed > cur.lastPlayed)
          ? inc.lastPlayed
          : cur.lastPlayed,
    };
  }
  // Batch upsert (fixed26): only the games in this save are written,
  // all of them in ONE statement. Before, every merged game was upserted
  // with its own awaited query in a loop — up to ~19 sequential database
  // round trips per save (the write-side form of N+1). GREATEST keeps
  // the max-merge rule safe even if two devices save at the same moment.
  const changedKeys = Object.keys(incoming);
  if (changedKeys.length > 0) {
    const values: unknown[] = [];
    const rowsSql = changedKeys.map((k, i) => {
      const g = merged[k];
      values.push(user.id, k, g.plays, g.wins, g.stars, g.lastPlayed);
      const b = i * 6;
      return `($${b + 1}, $${b + 2}, $${b + 3}, $${b + 4}, $${b + 5}, $${b + 6}, NOW())`;
    });
    await query(
      `INSERT INTO child_progress (user_id, game, plays, wins, stars, last_played, updated_at)
       VALUES ${rowsSql.join(', ')}
       ON CONFLICT (user_id, game) DO UPDATE SET
         plays = GREATEST(child_progress.plays, EXCLUDED.plays),
         wins = GREATEST(child_progress.wins, EXCLUDED.wins),
         stars = GREATEST(child_progress.stars, EXCLUDED.stars),
         last_played = GREATEST(child_progress.last_played, EXCLUDED.last_played),
         updated_at = NOW()`,
      values
    );
  }
  return NextResponse.json({ games: merged });
}
