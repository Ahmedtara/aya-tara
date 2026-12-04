import { NextResponse } from 'next/server';
import { promises as fs } from 'fs';
import path from 'path';
import { requireUser } from '@/lib/auth';

// Serves the full protected app (the exported static build) only to
// signed-in users. Unauthenticated requests are redirected by middleware.
export async function GET() {
  const user = await requireUser();
  if (!user) return NextResponse.redirect(new URL('/login', 'https://aya-tara.vercel.app'));
  const file = path.join(process.cwd(), 'public', 'app.html');
  const html = await fs.readFile(file, 'utf8');
  return new NextResponse(html, {
    headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' }
  });
}
