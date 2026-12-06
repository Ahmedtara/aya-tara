import { NextResponse } from 'next/server';
import { cookies } from 'next/headers';
import { COOKIE_NAME, destroySession, sessionCookieOptions } from '@/lib/auth';

export async function POST() {
  try {
    const token = cookies().get(COOKIE_NAME)?.value;
    await destroySession(token);
  } catch (e) {
    // A failed delete used to be invisible: the old code had no try/catch,
    // so it returned 500 without clearing anything, while the client
    // redirected to /login anyway — and /login sends a still-valid session
    // straight back to /app, so logout looked like it did nothing.
    console.error('logout failed', e);
    return NextResponse.json({ error: 'تعذّر إنهاء الجلسة، حاول مرة أخرى' }, { status: 500 });
  }
  const res = NextResponse.json({ ok: true });
  // Clear with the SAME attributes login used (httpOnly, secure,
  // sameSite: lax, path '/'). The old clear used only path + maxAge, so
  // the Secure cookie could survive in the browser and the next visit
  // to /login bounced straight back into /app.
  res.cookies.set(COOKIE_NAME, '', sessionCookieOptions(0));
  return res;
}
