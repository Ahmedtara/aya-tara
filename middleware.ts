import { NextResponse, type NextRequest } from 'next/server';

// Server-side gate: everything except the login page and the auth APIs
// requires a session cookie. The protected app itself (/app) is served
// only after this check, so no visitor can reach it unauthenticated.
export function middleware(req: NextRequest) {
  const { pathname } = req.nextUrl;
  const isPublic =
    pathname === '/login' ||
    pathname.startsWith('/api/auth/') ||
    pathname === '/favicon.ico';
  if (isPublic) return NextResponse.next();

  const token = req.cookies.get('maan_session')?.value;
  if (!token) {
    const url = req.nextUrl.clone();
    url.pathname = '/login';
    return NextResponse.redirect(url);
  }
  return NextResponse.next();
}

export const config = {
  matcher: ['/((?!_next/static|_next/image|favicon.ico).*)']
};
