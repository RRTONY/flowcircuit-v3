// All /api/* calls go to the FlowCircuit router (lib/fc/api.ts).
import { NextRequest } from 'next/server';
import { getApi } from '@/lib/fc/server';
import { HttpError, Res, SECURITY_HEADERS, makeReq } from '@/lib/fc/http';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const clientIp = (r: NextRequest) =>
  r.headers.get('x-nf-client-connection-ip') || r.headers.get('x-forwarded-for')?.split(',')[0].trim() || 'unknown';

async function handle(request: NextRequest) {
  const url = new URL(request.url);
  const raw = ['GET', 'HEAD'].includes(request.method) ? '' : await request.text();
  const res = new Res();
  const req = makeReq(request.method, url, request.headers, raw, clientIp(request));
  if (req instanceof HttpError) res.set(SECURITY_HEADERS).set('Cache-Control', 'no-store').status(req.status).json({ error: req.message });
  else {
    try { await (await getApi()).api.handle(req, res); }
    catch (e) { console.error(e); res.set(SECURITY_HEADERS).status(500).json({ error: 'Something went wrong on our side. Please try again.' }); }
  }
  return new Response(request.method === 'HEAD' ? null : res.body, { status: res.statusCode, headers: res.headers });
}

export { handle as GET, handle as POST, handle as PUT, handle as DELETE, handle as HEAD };
