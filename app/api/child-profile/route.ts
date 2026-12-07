import { NextRequest, NextResponse } from 'next/server';
import { sql, ensureSchema } from '@/lib/db';
import { requireUser, requireAdmin } from '@/lib/auth';

// Child profile of the parent account (fixed20).
// - Parent: GET returns their own profile (or null); POST saves it once
//   (upsert by user_id); the parent can NEVER edit it afterwards —
//   only the admin can (PATCH, admin-only, by ?user_id=).
// - Admin: GET ?user_id=<id> returns that parent's profile; PATCH edits
//   any parent's profile and the parent sees the change on next load.

const FIELDS = [
  'guardian', 'relation', 'phone', 'email', 'child_name', 'age',
  'gender', 'city', 'diagnosis', 'goal', 'concerns', 'notes',
] as const;

function clean(v: unknown): string | null {
  const s = String(v ?? '').trim();
  return s ? s : null;
}

export async function GET(req: NextRequest) {
  const user = await requireUser();
  if (!user) return NextResponse.json({ error: 'غير مصرّح' }, { status: 401 });
  await ensureSchema();
  let userId = user.id;
  const q = req.nextUrl.searchParams.get('user_id');
  if (q) {
    if (user.role !== 'admin') return NextResponse.json({ error: 'غير مصرّح' }, { status: 403 });
    userId = Number(q);
    if (!Number.isFinite(userId)) return NextResponse.json({ error: 'حساب غير صحيح' }, { status: 400 });
  }
  const rows = await sql`SELECT * FROM child_profiles WHERE user_id = ${userId}`;
  return NextResponse.json({ profile: rows.rows[0] ?? null });
}

export async function POST(req: NextRequest) {
  const user = await requireUser();
  if (!user) return NextResponse.json({ error: 'غير مصرّح' }, { status: 401 });
  if (user.role !== 'parent') return NextResponse.json({ error: 'هذه الاستمارة لأولياء الأمور فقط' }, { status: 403 });
  const body = await req.json();
  // Required fields mirror the form's required (*) fields.
  const required: Array<[string, string]> = [
    ['guardian', 'اسم ولي الأمر'],
    ['relation', 'صلة القرابة'],
    ['phone', 'رقم الهاتف'],
    ['child_name', 'اسم الطفل'],
    ['age', 'عمر الطفل'],
    ['diagnosis', 'التشخيص / نوع الإعاقة'],
  ];
  for (const [key, label] of required) {
    if (!clean(body[key])) return NextResponse.json({ error: `من فضلك أكمل: ${label}` }, { status: 400 });
  }
  await ensureSchema();
  // One profile per parent: a parent submits once; a second submit is
  // rejected so the parent can never change the data themselves.
  const existing = await sql`SELECT id FROM child_profiles WHERE user_id = ${user.id}`;
  if (existing.rows.length > 0) {
    return NextResponse.json({ error: 'تم إرسال بيانات طفلك من قبل — لا يمكنك تعديلها، وللتعديل تواصل مع إدارة المنصة' }, { status: 409 });
  }
  const vals = FIELDS.map((f) => clean(body[f]));
  const rows = await sql`
    INSERT INTO child_profiles (user_id, guardian, relation, phone, email, child_name, age, gender, city, diagnosis, goal, concerns, notes)
    VALUES (${user.id}, ${vals[0]}, ${vals[1]}, ${vals[2]}, ${vals[3]}, ${vals[4]}, ${vals[5]}, ${vals[6]}, ${vals[7]}, ${vals[8]}, ${vals[9]}, ${vals[10]}, ${vals[11]})
    RETURNING *`;
  // Keep the account's child_name in sync when it is still empty.
  const childName = vals[4];
  if (childName) {
    await sql`UPDATE users SET child_name = ${childName} WHERE id = ${user.id} AND (child_name IS NULL OR child_name = '')`;
  }
  return NextResponse.json({ profile: rows.rows[0] }, { status: 201 });
}

export async function PATCH(req: NextRequest) {
  const admin = await requireAdmin();
  if (!admin) return NextResponse.json({ error: 'غير مصرّح' }, { status: 403 });
  const q = req.nextUrl.searchParams.get('user_id');
  const userId = Number(q);
  if (!q || !Number.isFinite(userId)) return NextResponse.json({ error: 'حدّد حساب ولي الأمر' }, { status: 400 });
  const body = await req.json();
  await ensureSchema();
  const parts: string[] = [];
  const vals: unknown[] = [];
  for (const f of FIELDS) {
    if (body[f] !== undefined) { parts.push(`${f} = `); vals.push(clean(body[f])); }
  }
  if (parts.length === 0) return NextResponse.json({ error: 'لا يوجد ما يتم تعديله' }, { status: 400 });
  // Dynamic SET list built the same way as the accounts PATCH route:
  // each value stays a bound $n parameter, never interpolated.
  const strings: string[] = ['UPDATE child_profiles SET '];
  parts.forEach((p, i) => {
    strings[strings.length - 1] += p;
    if (i < parts.length - 1) strings.push(', ');
    else strings.push(', updated_at = NOW() WHERE user_id = ');
  });
  strings.push('');
  const rows = await sql(strings as unknown as TemplateStringsArray, ...vals, userId);
  if (rows.rowCount === 0) return NextResponse.json({ error: 'لا توجد بيانات طفل محفوظة لهذا الحساب بعد' }, { status: 404 });
  if (body.child_name !== undefined && clean(body.child_name)) {
    await sql`UPDATE users SET child_name = ${clean(body.child_name)} WHERE id = ${userId}`;
  }
  const fresh = await sql`SELECT * FROM child_profiles WHERE user_id = ${userId}`;
  return NextResponse.json({ profile: fresh.rows[0] ?? null });
}
