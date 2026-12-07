import { state, api, token, esc, setError, busy, toast } from '../core.js';
import { scaleHTML, wireScales, advance } from '../charts.js';
import { setView, go } from '../main.js';

export function pulse() {
  if (!token()) return go('/start', true);
  const cfg = state.cfg, ans = {};
  setView(`<div class="narrow">
    <h1>This month's pulse</h1>
    <p class="lead">Eight statements about the last few weeks. About 2 minutes. You can update it any time this month.</p>
    <form id="pf" novalidate><div class="panel items" id="pitems">${cfg.pulse.map((i) => `<div class="item" data-id="${i.id}"><p class="item-text">${esc(i.text)}</p>${scaleHTML(i.id, undefined, false)}</div>`).join('')}</div>
    <div data-error></div><div class="dock"><button class="btn" type="submit">Save this month</button></div></form>
    <h2>Friction Dividend</h2>
    <p class="muted">A rough estimate of the time a circle gets back when handoffs get cleaner. It estimates opportunity, not cash.</p>
    <form id="ff" class="panel" novalidate><div class="cols2">
      <div><label for="fm">Minutes saved per person, per week</label><input id="fm" type="number" inputmode="decimal" min="0" value="30"></div>
      <div><label for="fp">People</label><input id="fp" type="number" inputmode="numeric" min="0" value="8"></div>
      <div><label for="fw">Weeks</label><input id="fw" type="number" inputmode="numeric" min="0" value="12"></div>
      <div><label for="fr">Hourly rate you can defend</label><input id="fr" type="number" inputmode="decimal" min="0" value="75"></div></div>
      <div data-error></div><div class="row"><button class="btn ghost" type="submit">Estimate</button></div><p id="fout" class="lead" aria-live="polite"></p></form></div>`, 'Pulse');
  const pf = document.getElementById('pf'), box = document.getElementById('pitems');
  wireScales(box, ans, (n, v, item) => advance(box, ans, item));
  pf.addEventListener('submit', (e) => {
    e.preventDefault();
    const open = cfg.pulse.filter((i) => !Number.isInteger(ans[i.id])).length;
    if (open) return setError(pf, new Error(`${open} left. Answer all 8 to save.`));
    busy(pf.querySelector('button[type=submit]'), async () => {
      try { await api('POST', '/pulse', { values: ans }); toast('Pulse saved'); go('/me'); } catch (err) { setError(pf, err); }
    });
  });
  const ff = document.getElementById('ff');
  ff.addEventListener('submit', async (e) => {
    e.preventDefault();
    const q = new URLSearchParams({ minutes: ff.fm.value, people: ff.fp.value, weeks: ff.fw.value, rate: ff.fr.value });
    try {
      const r = await api('GET', `/tools/friction?${q}`);
      ff.querySelector('#fout').innerHTML = `About <strong class="num">${Math.round(r.hours).toLocaleString()} hours</strong> back, worth roughly <strong class="num">${Math.round(r.value).toLocaleString()}</strong> in your currency. ${esc(r.note)}`;
      setError(ff, null);
    } catch (err) { setError(ff, err); }
  });
}
