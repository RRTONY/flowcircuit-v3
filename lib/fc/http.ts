// A small Express-style router so the build 8 handlers keep their shape (req.body, req.params, res.status().json()).
// The same router serves Next.js route handlers (app/api/[...path]/route.ts) and the plain Node server the tests use.

export class HttpError extends Error {
  constructor(public status: number, message: string, public extra: Record<string, unknown> = {}) { super(message); }
}

export interface Req {
  method: string;
  path: string; // path inside /api, e.g. /me
  baseUrl: string; // always /api
  params: Record<string, string>;
  query: Record<string, string>;
  body: any;
  ip: string;
  get(name: string): string | undefined;
}

export class Res {
  statusCode = 200;
  headers: Record<string, string> = {};
  body: string | null = null;
  sent = false;
  status(n: number) { this.statusCode = n; return this; }
  set(k: string | Record<string, string>, v?: string) {
    if (typeof k === 'string') this.headers[k.toLowerCase()] = v ?? '';
    else for (const [a, b] of Object.entries(k)) this.headers[a.toLowerCase()] = b;
    return this;
  }
  type(t: string) { this.headers['content-type'] = t.includes('/') ? (t.includes('charset') ? t : `${t}; charset=utf-8`) : `text/${t}; charset=utf-8`; return this; }
  json(o: unknown) { this.headers['content-type'] = 'application/json; charset=utf-8'; this.body = JSON.stringify(o); this.sent = true; return this; }
  send(s: string) { this.headers['content-type'] ??= 'text/html; charset=utf-8'; this.body = s; this.sent = true; return this; }
}

export type Handler = (req: Req, res: Res) => unknown | Promise<unknown>;
interface Route { method: string; parts: string[]; handlers: Handler[] }

export class Router {
  private routes: Route[] = [];
  private uses: Handler[] = [];
  use(h: Handler) { this.uses.push(h); }
  private add(method: string, path: string, handlers: Handler[]) { this.routes.push({ method, parts: path.split('/').filter(Boolean), handlers }); }
  get(path: string, ...h: Handler[]) { this.add('GET', path, h); }
  post(path: string, ...h: Handler[]) { this.add('POST', path, h); }
  put(path: string, ...h: Handler[]) { this.add('PUT', path, h); }
  delete(path: string, ...h: Handler[]) { this.add('DELETE', path, h); }

  private match(method: string, path: string): { route: Route; params: Record<string, string> } | null {
    const segs = path.split('/').filter(Boolean);
    for (const route of this.routes) {
      if (route.method !== method || route.parts.length !== segs.length) continue;
      const params: Record<string, string> = {};
      let ok = true;
      for (let i = 0; i < segs.length; i++) {
        const p = route.parts[i];
        if (p.startsWith(':')) {
          try { params[p.slice(1)] = decodeURIComponent(segs[i]); } catch { ok = false; break; }
        } else if (p.toLowerCase() !== segs[i].toLowerCase()) { ok = false; break; }
      }
      if (ok) return { route, params };
    }
    return null;
  }

  /** Runs one request. Thrown HttpErrors become JSON errors, as the Express error handler did. */
  async handle(req: Req, res: Res): Promise<Res> {
    try {
      for (const h of this.uses) await h(req, res);
      const m = this.match(req.method === 'HEAD' ? 'GET' : req.method, req.path);
      if (!m) throw new HttpError(404, 'Not found');
      req.params = m.params;
      for (const h of m.route.handlers) { await h(req, res); if (res.sent) break; }
      if (!res.sent) throw new HttpError(404, 'Not found');
    } catch (err) {
      if (err instanceof HttpError) res.status(err.status).json({ error: err.message, ...err.extra });
      else { console.error(err); res.status(500).json({ error: 'Something went wrong on our side. Please try again.' }); }
    }
    return res;
  }
}

export const SECURITY_HEADERS: Record<string, string> = {
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'same-origin',
  'X-Frame-Options': 'DENY',
  'Content-Security-Policy': "default-src 'self'; style-src 'self'; font-src 'self'; img-src 'self' data:; script-src 'self'; connect-src 'self'; frame-ancestors 'none'; base-uri 'self'; form-action 'self'",
};

const BODY_LIMIT = 100 * 1024; // express.json({ limit: '100kb' })

/** Builds a Req from raw parts. Returns an HttpError for unreadable or oversized JSON, as express.json did. */
export function makeReq(method: string, url: URL, headers: Headers, rawBody: string, ip: string): Req | HttpError {
  let body: any = {};
  if (rawBody) {
    if (Buffer.byteLength(rawBody) > BODY_LIMIT) return new HttpError(400, 'That request could not be read.');
    const ct = headers.get('content-type') || '';
    if (ct.includes('json')) {
      try { body = JSON.parse(rawBody); } catch { return new HttpError(400, 'That request could not be read.'); }
      if (body === null || typeof body !== 'object') return new HttpError(400, 'That request could not be read.');
    }
  }
  const apiPath = url.pathname.replace(/^\/api(?=\/|$)/, '') || '/';
  return {
    method: method.toUpperCase(), path: apiPath, baseUrl: '/api', params: {}, query: Object.fromEntries(url.searchParams), body, ip,
    get: (name) => headers.get(name) ?? undefined,
  };
}
