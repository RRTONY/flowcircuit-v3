// Shared helpers: API, storage, escaping, formatting, toasts, routing primitives.
export const BASE = (document.querySelector('base')?.getAttribute('href') || '/').replace(/\/$/, '');
export const main = document.getElementById('main');
export const state = { cfg: null };
export const reduceMotion = () => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

export const store = {
  get(k) { try { return localStorage.getItem(k); } catch { return null; } },
  set(k, v) { try { localStorage.setItem(k, v); } catch { /* private mode */ } },
  del(k) { try { localStorage.removeItem(k); } catch { /* private mode */ } },
  json(k) { try { return JSON.parse(localStorage.getItem(k) || 'null'); } catch { return null; } },
  setJson(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* full or private */ } },
};
const TOKEN = 'fc_owner_token';
export const token = () => store.get(TOKEN);
export const setToken = (t) => store.set(TOKEN, t);
export const clearToken = () => store.del(TOKEN);

export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export const fmt1 = (x) => (x == null || Number.isNaN(x) ? 'n/a' : (Math.round(x * 10) / 10).toFixed(1));
export const pct = (x) => (x == null ? 'n/a' : `${Math.round(x)}%`);
// Largest-remainder rounding: whole-number shares that add up to exactly 100 (so 19/11/22/14/33 can't show 99).
export function roundShares(shares, roles = ROLE_ORDER) {
  const raw = roles.map((r) => Math.max(0, Number(shares?.[r]) || 0));
  const total = raw.reduce((a, b) => a + b, 0);
  if (!total) return null;
  const scaled = raw.map((v) => (v * 100) / total);
  const floors = scaled.map(Math.floor);
  let left = 100 - floors.reduce((a, b) => a + b, 0);
  const order = scaled.map((v, i) => [v - floors[i], i]).sort((a, b) => b[0] - a[0]);
  for (let k = 0; k < left; k++) floors[order[k][1]]++;
  return Object.fromEntries(roles.map((r, i) => [r, floors[i]]));
}
export const ROLE_ORDER = ['spark', 'amplifier', 'filter', 'ground', 'conductor'];
export const label = (r) => state.cfg?.roleInfo?.[r]?.label ?? r[0].toUpperCase() + r.slice(1);
export const shuffle = (a) => { const b = [...a]; for (let i = b.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [b[i], b[j]] = [b[j], b[i]]; } return b; };
export const chunk = (a, n) => Array.from({ length: Math.ceil(a.length / n) }, (_, i) => a.slice(i * n, i * n + n));
export const nonce = () => (crypto.randomUUID ? crypto.randomUUID() : Array.from(crypto.getRandomValues(new Uint8Array(16)), (b) => b.toString(16).padStart(2, '0')).join(''));
export const listJoin = (xs) => (xs.length < 2 ? xs.join('') : `${xs.slice(0, -1).join(', ')} and ${xs[xs.length - 1]}`);
export const date = (iso) => { try { return new Date(`${iso}T12:00:00`).toLocaleDateString(undefined, { month: 'long', day: 'numeric', year: 'numeric' }); } catch { return iso; } };

export class ApiError extends Error { constructor(msg, status, data) { super(msg); this.status = status; this.data = data; } }
export async function api(method, url, body, { retries = 1, headers: extra = {} } = {}) {
  const headers = { ...extra };
  if (body !== undefined) headers['content-type'] = 'application/json';
  const t = token();
  if (t) headers['x-owner-token'] = t;
  let r;
  for (let attempt = 0; ; attempt++) {
    try {
      r = await fetch(`${BASE}/api${url}`, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) });
      break;
    } catch {
      if (attempt >= retries) throw new ApiError('You look offline. Your answers are saved on this device. Reconnect and try again.', 0, {});
      await new Promise((res) => setTimeout(res, 700));
    }
  }
  const data = await r.json().catch(() => ({}));
  if (!r.ok) {
    if (r.status === 401) clearToken();
    throw new ApiError(data.error || 'That did not work. Please try again.', r.status, data);
  }
  return data;
}

// Toasts: short confirmations that do not move the page.
export function toast(msg, kind = '') {
  const box = document.getElementById('toasts');
  box.replaceChildren(); // one message at a time, newest wins
  const el = document.createElement('div');
  el.className = `toast ${kind}`;
  el.textContent = msg;
  box.append(el);
  setTimeout(() => el.remove(), 2600);
}

export function setError(root, err) {
  const box = root.querySelector('[data-error]') || root;
  box.innerHTML = err ? `<p class="error" role="alert">${esc(err.message || err)}</p>` : '';
  if (err) box.scrollIntoView?.({ block: 'nearest', behavior: reduceMotion() ? 'auto' : 'smooth' });
}

export async function copyText(text, msg = 'Copied') {
  try { await navigator.clipboard.writeText(text); }
  catch {
    const ta = document.createElement('textarea'); ta.value = text; ta.setAttribute('readonly', ''); ta.className = 'sr';
    document.body.append(ta); ta.select();
    try { document.execCommand('copy'); } catch { /* ignore */ }
    ta.remove();
  }
  toast(msg);
}

// Busy state for a button during a request: prevents double submits.
export async function busy(btn, fn) {
  if (!btn || btn.dataset.busy) return;
  btn.dataset.busy = '1'; btn.disabled = true;
  const old = btn.textContent;
  btn.textContent = 'Working';
  try { return await fn(); }
  finally { if (btn.isConnected) { btn.disabled = false; btn.textContent = old; } delete btn.dataset.busy; }
}

// Edition: 'corporate' (default) or 'spectrum'. A ?edition= in the address previews either one.
export function edition(person) {
  const q = new URLSearchParams(location.search).get('edition');
  if (q === 'spectrum' || q === 'corporate') return q;
  const e = person?.edition ?? store.get('fc_edition');
  return e === 'spectrum' ? 'spectrum' : 'corporate';
}
