import { NextRequest, NextResponse } from 'next/server';
import { sql } from '@/lib/db';
import { ensureAdmin } from '@/lib/db';
import { COOKIE_NAME, createSession, sessionCookieOptions, verifyPassword } from '@/lib/auth';

export async function POST(req: NextRequest) {
  try {
    await ensureAdmin();
    const { username, password } = await req.json();
    if (!username || !password) {
      return NextResponse.json({ error: 'أدخل اسم المستخدم وكلمة المرور' }, { status: 400 });
    }
    const rows = await sql`SELECT id, username, role, display_name, child_name, disabled, password_hash FROM users WHERE username = ${String(username).trim().toLowerCase()}`;
    if (rows.rows.length === 0) {
      return NextResponse.json({ error: 'اسم المستخدم أو كلمة المرور غير صحيحة' }, { status: 401 });
    }
    const user = rows.rows[0];
    // Disabled accounts cannot log in at all (enforced here, server-side).
    if (user.disabled) {
      return NextResponse.json({ error: 'الحساب معطّل، تواصل مع إدارة المنصة' }, { status: 403 });
    }
    const ok = await verifyPassword(password, user.password_hash);
    if (!ok) {
      return NextResponse.json({ error: 'اسم المستخدم أو كلمة المرور غير صحيحة' }, { status: 401 });
    }
    const token = await createSession(user.id);
    const res = NextResponse.json({
      ok: true,
      user: { username: user.username, role: user.role, display_name: user.display_name, child_name: user.child_name }
    });
    res.cookies.set(COOKIE_NAME, token, sessionCookieOptions());
    return res;
  } catch (e) {
    console.error(e);
    return NextResponse.json({ error: 'حدث خطأ في الخادم، حاول مرة أخرى' }, { status: 500 });
  }
}
