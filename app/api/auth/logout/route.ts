import { NextResponse } from 'next/server';
import { cookies } from 'next/headers';
import { COOKIE_NAME, destroySession } from '@/lib/auth';

export async function POST() {
  const token = cookies().get(COOKIE_NAME)?.value;
  await destroySession(token);
  const res = NextResponse.json({ ok: true });
  res.cookies.set(COOKIE_NAME, '', { path: '/', maxAge: 0 });
  return res;
}
