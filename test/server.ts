// Test and local robot server: the same router as production, on PGlite (Postgres in process).
// Mirrors the Next.js deployment: /api/* -> router, files in public/ served (gzip when asked), any other path -> page shell.
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';
import { Db, pgliteBackend } from '../lib/fc/db';
import { createApi } from '../lib/fc/api';
import { HttpError, Res, SECURITY_HEADERS, makeReq } from '../lib/fc/http';
import { indexHtml } from '../lib/fc/index-html';

const PUBLIC = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'public');
const TYPES: Record<string, string> = {
  '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml', '.woff2': 'font/woff2',
  '.webmanifest': 'application/manifest+json', '.txt': 'text/plain; charset=utf-8', '.json': 'application/json',
};

export async function startServer({ basePath = '', adminKey = 'k', port = 0 }: { basePath?: string; adminKey?: string; port?: number } = {}) {
  const db = new Db(await pgliteBackend(), 'fc3');
  await db.init();
  const { api } = createApi({ db, adminKey });

  const server = http.createServer(async (rq, rs) => {
    const url = new URL(rq.url || '/', 'http://local');
    if (basePath && !url.pathname.startsWith(basePath)) { rs.writeHead(404).end(); return; }
    url.pathname = url.pathname.slice(basePath.length) || '/';
    const send = (status: number, headers: Record<string, string>, body: Buffer | string | null) => {
      let out = body == null ? null : Buffer.from(body);
      if (out && out.length > 1024 && /gzip/.test(String(rq.headers['accept-encoding'] || ''))) { out = zlib.gzipSync(out); headers['content-encoding'] = 'gzip'; }
      rs.writeHead(status, { ...SECURITY_HEADERS, ...headers }).end(rq.method === 'HEAD' ? undefined : out ?? undefined);
    };

    // Test-only time travel for the local robot (build 8 did this straight in the SQLite file). Not in production.
    if (url.pathname === '/__test/shift-days' && rq.method === 'POST') {
      const days = Number(url.searchParams.get('days') || 35);
      await db.run("UPDATE assessments SET created=to_char(created::date - ?::int, 'YYYY-MM-DD')", days);
      await db.run("UPDATE study_participants SET enrolled=to_char(enrolled::date - ?::int, 'YYYY-MM-DD')", days);
      return send(200, { 'content-type': 'application/json' }, '{"ok":true}');
    }
    if (url.pathname === '/api' || url.pathname.startsWith('/api/')) {
      const chunks: Buffer[] = [];
      for await (const c of rq) chunks.push(c as Buffer);
      const hdrs = new Headers(Object.entries(rq.headers).flatMap(([k, v]) => (v == null ? [] : [[k, String(v)]])) as [string, string][]);
      const res = new Res();
      const req = makeReq(rq.method || 'GET', url, hdrs, Buffer.concat(chunks).toString('utf8'), rq.socket.remoteAddress || 'local');
      if (req instanceof HttpError) res.set('Cache-Control', 'no-store').status(req.status).json({ error: req.message });
      else await api.handle(req, res);
      return send(res.statusCode, res.headers, res.body);
    }
    const file = path.join(PUBLIC, path.normalize(decodeURIComponent(url.pathname)));
    if (file.startsWith(PUBLIC) && fs.existsSync(file) && fs.statSync(file).isFile()) {
      return send(200, { 'content-type': TYPES[path.extname(file)] || 'application/octet-stream' }, fs.readFileSync(file));
    }
    if (url.pathname.includes('.')) return send(404, { 'content-type': 'application/json' }, JSON.stringify({ error: 'Not found' }));
    return send(200, { 'content-type': 'text/html; charset=utf-8' }, indexHtml(basePath));
  });
  await new Promise<void>((r) => server.listen(port, '127.0.0.1', r));
  const addr = server.address() as import('node:net').AddressInfo;
  return {
    db, base: `http://127.0.0.1:${addr.port}${basePath}`,
    close: async () => { await new Promise((r) => server.close(r)); await db.close(); },
  };
}
