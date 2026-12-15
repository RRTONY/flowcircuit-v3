import { BASE, main, state, api, token, store, esc, shuffle, chunk, setError, reduceMotion } from '../core.js';
import { scaleHTML, wireScales, advance, meter } from '../charts.js';
import { setView, go } from '../main.js';

// In-progress answers are saved on this device after every tap, so a reload or a lost connection costs nothing.
const KEY = 'fc_progress_v3';
let A = null;
const save = () => store.setJson(KEY, { ...A, owner: token()?.slice(0, 8) });
const load = () => { const s = store.json(KEY); return s && s.owner === token()?.slice(0, 8) ? s : null; };
const clear = () => { store.del(KEY); A = null; };

const SECS = { quick: 22, graded: 9, context: 9 };
function totals() {
  const q = state.cfg.quick.length, g = A.depth === 'quick' ? 0 : state.cfg.graded.length, c = A.depth === 'deep' ? state.cfg.context.length : 0;
  const doneQ = A.step === 'quick' ? A.qi : q;
  const doneG = A.step === 'quick' ? 0 : Object.keys(A.graded).length;
  const doneC = Object.keys(A.context).length;
  const done = doneQ + doneG + doneC, total = q + g + c;
  const secs = (q - doneQ) * SECS.quick + (g - doneG) * SECS.graded + (c - doneC) * SECS.context;
  return { done, total, mins: secs < 60 ? 0 : Math.ceil(secs / 60) };
}
function flowbar(text) {
  const t = totals();
  return `<div class="flowbar">${meter(t.done, t.total)}<div class="flowmeta"><span>${esc(text)}</span><span>${t.mins === 0 ? 'Under 1 min left' : `About ${t.mins} min left`}</span></div></div>`;
}

export function assessment() {
  if (!token()) return go('/start', true);
  if (!A) A = load();
  if (!A || A.step === 'depth') return depthStep();
  if (A.step === 'quick') return quickStep();
  return pagedStep(A.step);
}

function newRun(depth) {
  const cfg = state.cfg;
  const ctxPages = cfg.contexts.map((c) => cfg.context.filter((it) => it.context === c.id).map((it) => it.id));
  A = {
    step: 'quick', depth, qi: 0, page: 0,
    quick: cfg.quick.map(() => ({ first: null, second: null })),
    order: cfg.quick.map(() => shuffle(cfg.roles)),
    graded: {}, context: {},
    gradedPages: chunk(shuffle(cfg.graded.map((g) => g.id)), 6),
    contextPages: ctxPages,
  };
  save();
}

function depthStep() {
  const saved = load();
  const t = saved && saved.step !== 'depth' ? (() => { const keep = A; A = saved; const x = totals(); A = keep; return x; })() : null;
  const opts = [
    ['quick', 'Quick Read', 'About 5 minutes', '12 choices. A first read of what you reach for.'],
    ['standard', 'Standard', 'About 12 minutes', 'Starts again with the 12 choices, then 30 statements about what you actually did. Unlocks Practice and the gap report.'],
    ['deep', 'Deep', 'About 20 minutes', '12 choices and 50 statements. Shows how you shift under pressure.'],
  ];
  setView(`<div class="narrow">
    <h1>How deep do you want to go?</h1>
    <p class="lead">Standard gives you the most for the time. You can go deeper later.</p>
    ${t ? `<div class="panel flat"><p><strong>You have a ${esc(saved.depth)} assessment in progress.</strong> ${t.done} of ${t.total} answered, ${t.mins === 0 ? 'under 1 min left' : `about ${t.mins} min left`}.</p><div class="row"><button type="button" class="btn" data-act="resume">Resume</button><button type="button" class="btn quiet" data-act="restart">Start over</button></div></div>` : ''}
    <div class="choices">${opts.map(([v, title, time, d]) => `<button type="button" class="choice" data-depth="${v}"><span><strong>${title}</strong> <span class="pill ${v === 'standard' ? 'act' : ''}">${time}</span><br><span class="small muted">${d}</span></span></button>`).join('')}</div>
  </div>`, 'Choose your depth');
  main.onclick = (e) => {
    const b = e.target.closest('[data-depth],[data-act]');
    if (!b) return;
    if (b.dataset.act === 'resume') { A = saved; return assessment(); }
    if (b.dataset.act === 'restart') { clear(); return depthStep(); }
    newRun(b.dataset.depth);
    assessment();
  };
}

function quickStep() {
  const cfg = state.cfg, i = A.qi, q = cfg.quick[i], pick = A.quick[i];
  const lastOfRun = i === cfg.quick.length - 1 && A.depth === 'quick';
  setView(`<div class="narrow">
    ${flowbar(`Choice ${i + 1} of ${cfg.quick.length}`)}
    <h1 class="h-q">${esc(q.q)}</h1>
    <p class="muted" id="qhelp">Tap the one most like you, then your second. Tap again to undo.</p>
    <div class="choices" role="group" aria-describedby="qhelp">${A.order[i].map((r, k) => {
      const rank = pick.first === r ? 1 : pick.second === r ? 2 : 0;
      return `<button type="button" class="choice" data-role="${r}" data-rank="${rank}" aria-pressed="${!!rank}"><span class="badge" aria-hidden="true"><span class="kn">${rank || k + 1}</span></span><span>${esc(q.o[r])}</span>${rank ? `<span class="choice-tag">${rank === 1 ? 'Most like me' : 'Second'}</span>` : ''}</button>`;
    }).join('')}</div>
    <div class="dock"><button type="button" class="btn quiet" data-act="back">Back</button><button type="button" class="btn" data-act="next" ${pick.first && pick.second ? '' : 'disabled'}>${lastOfRun ? 'See my result' : 'Next'}</button></div>
    <p class="keys">Keys: 1 to 5 to choose, Enter for next, Backspace for back.</p>
    <div data-error></div></div>`, `Choice ${i + 1}`);
  window.scrollTo({ top: 0, behavior: 'auto' });

  const choose = (r) => {
    if (pick.first === r) { pick.first = pick.second; pick.second = null; }
    else if (pick.second === r) pick.second = null;
    else if (!pick.first) pick.first = r;
    else pick.second = r;
    save();
    const complete = pick.first && pick.second;
    quickStep();
    if (complete && !lastOfRun) setTimeout(() => { if (A?.step === 'quick' && A.qi === i) next(); }, reduceMotion() ? 400 : 1500);
    else main.querySelector(`[data-role="${r}"]`)?.focus();
  };
  const next = () => {
    if (!(pick.first && pick.second)) return;
    if (i < cfg.quick.length - 1) { A.qi++; save(); return quickStep(); }
    if (A.depth === 'quick') return submit();
    A.step = 'graded'; A.page = 0; save(); assessment();
  };
  const back = () => {
    if (i === 0) { A.step = 'depth'; save(); A = null; return assessment(); }
    A.qi--; save(); quickStep();
  };
  main.onclick = (e) => {
    const b = e.target.closest('[data-role],[data-act]');
    if (!b) return;
    if (b.dataset.role) return choose(b.dataset.role);
    if (b.dataset.act === 'back') return back();
    if (b.dataset.act === 'next') return next();
  };
  keys((e) => {
    if (/^[1-5]$/.test(e.key)) { choose(A.order[i][Number(e.key) - 1]); return true; }
    if (e.key === 'Enter' && !e.target.closest('button')) { next(); return true; }
    if (e.key === 'Backspace' || (e.key === 'ArrowLeft' && e.altKey)) { back(); return true; }
    return false;
  });
}

function pagedStep(kind) {
  const cfg = state.cfg;
  const pages = kind === 'graded' ? A.gradedPages : A.contextPages;
  const answers = A[kind];
  const byId = Object.fromEntries((kind === 'graded' ? cfg.graded : cfg.context).map((x) => [x.id, x]));
  const ids = pages[A.page];
  const finalPage = A.page === pages.length - 1 && (kind === 'context' || A.depth === 'standard');
  const ctx = kind === 'context' ? cfg.contexts.find((c) => c.id === byId[ids[0]].context) : null;
  const heading = kind === 'graded' ? 'In the last 90 days, how often is this true of you?' : `${ctx.prefix.replace(/,$/, '')}: how often is this true of you?`;
  const fbText = kind === 'graded' ? `Statements, page ${A.page + 1} of ${pages.length}` : `Setting ${A.page + 1} of ${pages.length}`;
  setView(`<div class="narrow">
    ${flowbar(fbText)}
    ${ctx ? `<p class="setting-name"><strong>${esc(ctx.prefix.replace(/,$/, ''))}</strong></p><p class="muted">Same five statements, in a different setting. Answer each for that situation.</p>` : ''}
    <h1 class="h-q">${esc(heading)}</h1>
    <p class="muted">0 is never, 6 is almost always. Answer for what you did, not what you would like to do.</p>
    <div class="panel items" id="items">${ids.map((id) => `<div class="item" data-id="${id}"><p class="item-text">${esc(kind === 'context' ? byId[id].text.replace(/^[^,]+,\s*/, '').replace(/^./, (c) => c.toUpperCase()) : byId[id].text)}</p>${scaleHTML(id, answers[id], false)}</div>`).join('')}</div>
    <div class="dock"><button type="button" class="btn quiet" data-act="back">Back</button><button type="button" class="btn" data-act="next">${finalPage ? 'See my result' : 'Next'}</button></div>
    <p class="keys">Keys: 0 to 6 to answer the highlighted statement, Enter for next.</p>
    <div data-error></div></div>`, 'Statements');
  window.scrollTo({ top: 0, behavior: 'auto' });
  const box = document.getElementById('items');
  const nextBtn = main.querySelector('[data-act="next"]');
  const left = () => ids.filter((id) => !Number.isInteger(answers[id])).length;
  const sync = () => { nextBtn.disabled = left() > 0; nextBtn.setAttribute('aria-describedby', ''); };
  const firstOpen = [...box.querySelectorAll('.item')].find((it) => !(it.dataset.id in answers));
  firstOpen?.classList.add('current');
  sync();
  wireScales(box, answers, (name, v, item) => {
    save(); sync();
    const fb = main.querySelector('.flowbar'); if (fb) fb.outerHTML = flowbar(fbText);
    const n = advance(box, answers, item);
    if (!n && !left()) setTimeout(() => nextBtn.focus({ preventScroll: false }), reduceMotion() ? 0 : 200);
  });
  const back = () => {
    if (A.page > 0) { A.page--; save(); return assessment(); }
    if (kind === 'context') { A.step = 'graded'; A.page = A.gradedPages.length - 1; save(); return assessment(); }
    A.step = 'quick'; A.qi = cfg.quick.length - 1; save(); assessment();
  };
  const next = () => {
    if (left()) return;
    if (A.page < pages.length - 1) { A.page++; save(); return assessment(); }
    if (kind === 'graded' && A.depth === 'deep') { A.step = 'context'; A.page = 0; save(); return assessment(); }
    submit();
  };
  main.querySelector('[data-act="back"]').onclick = back;
  nextBtn.onclick = next;
  keys((e) => {
    if (/^[0-6]$/.test(e.key) && !e.target.closest('[data-scale]')) {
      const cur = box.querySelector('.item.current') || firstOpen;
      cur?.querySelector(`[data-scale][data-v="${e.key}"]`)?.click();
      return true;
    }
    if (e.key === 'Enter' && !e.target.closest('button')) { next(); return true; }
    return false;
  });
}

async function submit() {
  const body = { depth: A.depth, quick: A.quick.map(({ first, second }) => ({ first, second })) };
  if (A.depth !== 'quick') body.graded = A.graded;
  if (A.depth === 'deep') body.context = A.context;
  setView(`<div class="narrow" aria-busy="true"><svg class="done-mark" viewBox="0 0 120 120" aria-hidden="true"><circle cx="60" cy="60" r="54"/><path d="M38 62l15 15 30-32"/></svg><h1>Building your circuit</h1><p class="lead">Scoring your answers now.</p><div data-error></div></div>`, 'Scoring');
  try {
    await Promise.all([api('POST', '/assessments', body, { retries: 2 }), new Promise((r) => setTimeout(r, reduceMotion() ? 0 : 4000))]);
    clear();
    go('/me?fresh=1');
  } catch (err) {
    setError(main, err);
    main.querySelector('[data-error]').insertAdjacentHTML('beforeend', `<div class="row"><button class="btn" type="button" id="again">Try again</button><a class="btn quiet" href="${BASE}/assessment">Back to my answers</a></div>`);
    document.getElementById('again').onclick = submit;
  }
}

// One keyboard handler at a time, removed when the view changes.
let keyHandler = null;
function keys(fn) {
  if (keyHandler) document.removeEventListener('keydown', keyHandler);
  const owner = main.firstElementChild;
  keyHandler = (e) => {
    if (!owner.isConnected) { document.removeEventListener('keydown', keyHandler); keyHandler = null; return; }
    if (e.metaKey || e.ctrlKey || e.target.closest('input,textarea,select')) return;
    if (fn(e)) e.preventDefault();
  };
  document.addEventListener('keydown', keyHandler);
}
