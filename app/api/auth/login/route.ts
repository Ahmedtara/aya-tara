import { NextRequest, NextResponse } from 'next/server';
import { sql } from '@vercel/postgres';
import { ensureAdmin } from '@/lib/db';
import { COOKIE_NAME, createSession, sessionCookieOptions, verifyPassword } from '@/lib/auth';

export async function POST(req: NextRequest) {
  try {
    await ensureAdmin();
    const { username, password } = await req.json();
    if (!username || !password) {
      return NextResponse.json({ error: 'أدخل اسم المستخدم وكلمة المرور' }, { status: 400 });
    }
    const rows = await sql`SELECT id, username, role, display_name, password_hash FROM users WHERE username = ${username}`;
    if (rows.rows.length === 0) {
      return NextResponse.json({ error: 'اسم المستخدم أو كلمة المرور غير صحيحة' }, { status: 401 });
    }
    const user = rows.rows[0];
    const ok = await verifyPassword(password, user.password_hash);
    if (!ok) {
      return NextResponse.json({ error: 'اسم المستخدم أو كلمة المرور غير صحيحة' }, { status: 401 });
    }
    const token = await createSession(user.id);
    const res = NextResponse.json({
      ok: true,
      user: { username: user.username, role: user.role, display_name: user.display_name }
    });
    res.cookies.set(COOKIE_NAME, token, sessionCookieOptions());
    return res;
  } catch (e) {
    console.error(e);
    return NextResponse.json({ error: 'حدث خطأ في الخادم، حاول مرة أخرى' }, { status: 500 });
  }
}
