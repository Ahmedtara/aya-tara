import { NextResponse } from 'next/server';
import { promises as fs } from 'fs';
import path from 'path';
import { requireUser } from '@/lib/auth';

// Serves the full protected app (the exported static build) only to
// signed-in users. Unauthenticated requests are redirected by middleware.
// The protected app is one ~41 MB page (base64 audio + images), so
// reading it from disk and building a new 41 MB string on EVERY visit
// was a large part of the ~90-second sign-in: after login the browser
// waits for this whole page before anything renders. Cache it in
// memory once per server instance instead; a redeploy starts a fresh
// instance, so visitors always get the deployed version. If the read
// fails, the cache is cleared so the next request retries.
let cachedHtml: Promise<string> | null = null;
function loadAppHtml() {
  if (!cachedHtml) {
    cachedHtml = fs
      .readFile(path.join(process.cwd(), 'public', 'app.html'), 'utf8')
      .catch((e) => {
        cachedHtml = null;
        throw e;
      });
  }
  return cachedHtml;
}

export async function GET() {
  const user = await requireUser();
  if (!user) return NextResponse.redirect(new URL('/login', 'https://aya-tara.vercel.app'));
  const html = await loadAppHtml();
  return new NextResponse(html, {
    headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' }
  });
}
