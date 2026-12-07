// Every page path (/, /360/abc, /study/XYZ ...) gets the single page shell; the browser app routes from there.
// Files in public/ (js, css, fonts) are served by Next before this route is reached.
import { indexHtml } from '@/lib/fc/index-html';
import { SECURITY_HEADERS } from '@/lib/fc/http';

export const dynamic = 'force-static';

export function GET() {
  return new Response(indexHtml(process.env.BASE_PATH ?? ''), {
    headers: { ...SECURITY_HEADERS, 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'public, max-age=0, must-revalidate' },
  });
}
