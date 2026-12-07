import { api, token, setToken, esc, label, setError, busy, toast, ROLE_ORDER } from '../core.js';
import { setView, go } from '../main.js';

// Carry over a result from the earlier FlowCircuit app: five shares, no answers.
export function importPage() {
  if (token()) return go('/me', true);
  setView(`<div class="narrow">
    <h1>Bring over your earlier result</h1>
    <p class="lead">If you took the earlier FlowCircuit, enter your five percentages and we will start your circuit from them. No answers are carried over.</p>
    <form id="imf" class="panel" novalidate>
      <label for="iname">What should we call you?</label>
      <input id="iname" type="text" maxlength="80" autocomplete="given-name">
      <div class="cols2">${ROLE_ORDER.map((r) => `<div><label for="s-${r}">${esc(label(r))} %</label><input id="s-${r}" data-role="${r}" type="number" inputmode="numeric" min="0" max="100" step="1"></div>`).join('')}</div>
      <p class="hint" id="sum" aria-live="polite">Total: 0 of 100</p>
      <label for="taken">When you took it (optional)</label>
      <input id="taken" type="text" inputmode="numeric" placeholder="YYYY-MM-DD" maxlength="10" pattern="\\d{4}-\\d{2}-\\d{2}">
      <div class="note"><label class="check"><input type="checkbox" id="iterms"> I will use FlowCircuit for development only, and not for decisions about anyone's job.</label></div>
      <div data-error></div>
      <button class="btn block" type="submit">Bring it over</button>
    </form>
    <p class="small muted">Carried over results show your instinct only, with no ranges. Take Standard afterwards for a full read.</p></div>`, 'Bring over a result');
  const f = document.getElementById('imf');
  const shares = () => Object.fromEntries(ROLE_ORDER.map((r) => [r, Number(f.querySelector(`[data-role="${r}"]`).value || 0)]));
  const total = () => Object.values(shares()).reduce((a, b) => a + b, 0);
  f.addEventListener('input', () => { f.querySelector('#sum').textContent = `Total: ${total()} of 100`; });
  f.addEventListener('submit', (e) => {
    e.preventDefault();
    const name = f.iname.value.trim();
    if (!name) { setError(f, new Error('Add the name you want on your results.')); return f.iname.focus(); }
    const t = total();
    if (t < 95 || t > 105) return setError(f, new Error(`The five numbers add up to ${t}. They should add up to about 100.`));
    if (f.taken.value && !/^\d{4}-\d{2}-\d{2}$/.test(f.taken.value)) return setError(f, new Error('Write the date as year, month, day, like 2026-05-09, or leave it empty.'));
    if (!f.iterms.checked) { setError(f, new Error('Tick the box to confirm development use only.')); return f.iterms.focus(); }
    busy(f.querySelector('button[type=submit]'), async () => {
      try {
        const r = await api('POST', '/import/quick-read', { name, shares: shares(), taken_on: f.taken.value || undefined, accept_terms: true });
        setToken(r.owner_token); toast('Your earlier result is in'); go('/me');
      } catch (err) { setError(f, err); }
    });
  });
}
