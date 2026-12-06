import { NextResponse } from 'next/server';
import { createReadStream, promises as fs } from 'fs';
import { Readable } from 'node:stream';
import path from 'path';
import { requireUser } from '@/lib/auth';

// Serves the full protected app (the exported static build) only to
// signed-in users. Unauthenticated requests are redirected by middleware.
// The protected app is one ~42 MB page (base64 audio + images).
// It MUST be streamed, not returned as one big string: Vercel rejects
// any non-streamed function response over 4.5 MB
// (FUNCTION_RESPONSE_PAYLOAD_TOO_LARGE), and the scripts that wire up
// every button live at the very end of this file — so with a buffered
// response the browser never received them: the page rendered (hero,
// nav, footer) but every JavaScript control was dead — clicking
// «ركن الأطفال» only changed the URL hash and «تسجيل الخروج» did
// nothing at all. A streamed response is exempt from that cap, and
// the browser can also start rendering while the rest streams in.
// (Reading the file from disk per request is cheap — well under a
// second — the old ~90s sign-in was the database round trips, which
// are already cached per instance in lib/db.ts.)
export async function GET() {
  const user = await requireUser();
  if (!user) return NextResponse.redirect(new URL('/login', 'https://aya-tara.vercel.app'));
  const file = path.join(process.cwd(), 'public', 'app.html');
  const { size } = await fs.stat(file);
  const stream = Readable.toWeb(createReadStream(file));
  return new NextResponse(stream as unknown as BodyInit, {
    headers: {
      'Content-Type': 'text/html; charset=utf-8',
      'Cache-Control': 'no-store',
      'Content-Length': String(size),
    },
  });
}
