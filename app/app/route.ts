import { NextResponse } from 'next/server';
import { createReadStream, promises as fs } from 'fs';
import { Readable } from 'node:stream';
import path from 'path';
import { requireUser } from '@/lib/auth';

// Serves the full protected app (the exported static build) only to
// signed-in users. Unauthenticated requests are redirected by middleware.
// Since fixed18 the page itself is small (~0.4 MB): its audio and photos
// live as separate static files under /audio and /images and load lazily.
// It MUST still be streamed, not returned as one big string: Vercel rejects
// any non-streamed function response over 4.5 MB
// (FUNCTION_RESPONSE_PAYLOAD_TOO_LARGE), and the scripts that wire up
// every button live at the very end of this file — so with a buffered
// response the browser never received them: the page rendered (hero,
// nav, footer) but every JavaScript control was dead — clicking
// «ركن الأطفال» only changed the URL hash and «تسجيل الخروج» did
// nothing at all. A streamed response is exempt from that cap, and
// the browser can also start rendering while the rest streams in.
// (Reading the file from disk per request is cheap — well under a
// second. The old ~2-minute load was the ~49 MB page itself: every
// audio clip and photo was base64-inlined into the single HTML file,
// so the browser had to download all of it before the scripts at the
// end of the file could run.)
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
