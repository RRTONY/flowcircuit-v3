// Router and app shell.
import { BASE, main, state, api, token, esc, reduceMotion, store } from './core.js';
import { home } from './views/home.js';
import { start } from './views/start.js';
import { assessment } from './views/assessment.js';
import { results } from './views/results.js';
import { reviewer } from './views/reviewer.js';
import { circles, circle, orgView } from './views/circles.js';
import { pulse } from './views/pulse.js';
import { trial, scoringPage, privacyPage } from './views/pages.js';
import { importPage } from './views/import.js';
import { personalReport, teamReport } from './views/report.js';
import { studyJoin, studyIpip, outcomeForm, studyAdmin } from './views/study.js';

const nav = document.getElementById('nav');
const ROUTES = [
  [/^\/$/, home], [/^\/start$/, start], [/^\/assessment$/, assessment],
  [/^\/me$/, () => results()], [/^\/sample$/, () => results({ sample: true })],
  [/^\/circles$/, circles], [/^\/report$/, () => personalReport()], [/^\/report\/sample$/, () => personalReport({ sample: true })], [/^\/circle\/([\w-]+)\/report$/, teamReport], [/^\/circle\/sample$/, () => circle('sample')],
  [/^\/circle\/([\w-]+)\/org$/, orgView], [/^\/circle\/([\w-]+)$/, circle],
  [/^\/pulse$/, pulse], [/^\/import$/, importPage], [/^\/trial$/, trial], [/^\/how-scoring-works$/, scoringPage], [/^\/privacy$/, privacyPage],
  [/^\/360\/([\w-]+)$/, reviewer],
  [/^\/study\/outcome\/([\w-]+)$/, outcomeForm], [/^\/study\/([A-Za-z0-9]+)\/statements$/, studyIpip], [/^\/study\/([A-Za-z0-9]+)$/, studyJoin], [/^\/study-admin$/, studyAdmin],
];

export const path = () => {
  let p = location.pathname;
  if (BASE && p.startsWith(BASE)) p = p.slice(BASE.length);
  return p.replace(/\/+$/, '') || '/';
};
export function go(to, replace = false) {
  const url = BASE + (to === '/' ? '/' : to);
  if (replace) history.replaceState({}, '', url); else history.pushState({}, '', url);
  render();
}

export function setView(html, title) {
  main.onclick = null;
  main.innerHTML = html;
  document.title = title ? `${title}: FlowCircuit` : 'FlowCircuit';
  setNav();
}

function setNav() {
  const p = path();
  const links = token()
    ? [['/me', 'Results'], ['/circles', 'Circles'], ['/pulse', 'Pulse']]
    : [['/sample', 'Sample'], ['/start', 'Start']];
  nav.innerHTML = links.map(([href, t]) => `<a href="${BASE}${href}" ${p === href || (href === '/circles' && p.startsWith('/circle')) ? 'aria-current="page"' : ''}>${t}</a>`).join('');
}

let seq = 0;
export async function render() {
  const my = ++seq;
  const p = path();
  // Skeleton only if the view takes a moment.
  const sk = setTimeout(() => { if (my === seq) main.innerHTML = '<div class="sk sk-title"></div><div class="sk sk-block"></div>'; }, 120);
  try {
    if (!state.cfg) {
      // Config rarely changes: keep the last copy so the app still opens offline.
      try { state.cfg = await api('GET', '/config'); store.setJson('fc_cfg', state.cfg); }
      catch (err) { state.cfg = store.json('fc_cfg'); if (!state.cfg) throw err; }
    }
    const hit = ROUTES.find(([re]) => re.test(p));
    if (!hit) { clearTimeout(sk); return setView(`<div class="narrow"><h1>That page does not exist</h1><p>The link may be old or mistyped.</p><a class="btn" href="${BASE}/">Go to the front door</a></div>`, 'Not found'); }
    await hit[1](...(p.match(hit[0]).slice(1)));
  } catch (err) {
    if (my !== seq) return;
    if (err.status === 401) { clearTimeout(sk); return go('/start', true); }
    setView(`<div class="narrow"><h1>That did not load</h1><p class="error" role="alert">${esc(err.message)}</p><div class="row"><button class="btn" type="button" id="retry">Try again</button><a class="btn quiet" href="${BASE}/">Front door</a></div></div>`, 'Error');
    document.getElementById('retry')?.addEventListener('click', render);
  } finally {
    clearTimeout(sk);
    if (my === seq) {
      window.scrollTo({ top: 0, behavior: 'auto' });
      main.focus({ preventScroll: true });
    }
  }
}

document.addEventListener('click', (e) => {
  const a = e.target.closest('a[href]');
  if (!a || a.target || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || a.hasAttribute('download')) return;
  if (a.getAttribute('href').startsWith('#')) return; // in-page links: <base> would otherwise send them to the front door
  const u = new URL(a.href, location.href);
  if (u.origin !== location.origin || !(u.pathname === BASE || u.pathname === BASE + '/' || u.pathname.startsWith(BASE + '/'))) return;
  if (u.pathname.startsWith(BASE + '/api/') || /\.\w+$/.test(u.pathname)) return;
  e.preventDefault();
  if (u.pathname + u.search === location.pathname + location.search) return;
  history.pushState({}, '', u.pathname + u.search);
  render();
});
window.addEventListener('popstate', render);
// An error message disappears as soon as the person starts fixing it.
['input', 'change'].forEach((ev) => main.addEventListener(ev, (e) => {
  const box = e.target.closest('form')?.querySelector('[data-error]');
  if (box?.firstChild && !e.target.closest('[data-scale]')) box.replaceChildren();
}));
const top = document.querySelector('.top');
window.addEventListener('scroll', () => top.classList.toggle('scrolled', window.scrollY > 4), { passive: true });
if (reduceMotion()) document.documentElement.classList.add('rm');

// Connection status: say it once, plainly, and say that answers are safe.
function netBar() {
  let bar = document.getElementById('offline');
  if (navigator.onLine) { bar?.remove(); return; }
  if (!bar) { bar = document.createElement('div'); bar.id = 'offline'; bar.className = 'offline'; bar.setAttribute('role', 'status'); document.body.prepend(bar); }
  bar.textContent = 'You are offline. Answers are saved on this device and will send when you reconnect.';
}
window.addEventListener('online', netBar);
window.addEventListener('offline', netBar);
netBar();
if ('serviceWorker' in navigator) navigator.serviceWorker.register(`${BASE}/sw.js`, { scope: `${BASE}/` }).catch(() => {});
render();
