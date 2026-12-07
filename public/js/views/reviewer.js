import { BASE, api, store, esc, nonce, setError, busy, reduceMotion } from '../core.js';
import { scaleHTML, wireScales, advance, meter } from '../charts.js';
import { setView } from '../main.js';

// No account. Draft answers stay on this device until sent.
export async function reviewer(tok) {
  const d = await api('GET', `/360/${tok}`);
  const nk = `fc_nonce_${tok}`, dk = `fc_draft_${tok}`;
  if (!store.get(nk)) store.set(nk, nonce());
  const draft = store.json(dk) || { tag: null, ans: {} };
  const ans = draft.ans;
  const n = esc(d.name);
  const total = d.items.length;
  setView(`<div class="narrow">
    <h1>${n} asked how you see them.</h1>
    <div class="panel flat">
      <p>It takes about 5 minutes. You are not grading ${n}. You are telling ${n} what you see.</p>
      <p>Your answers are grouped with at least two other people before ${n} sees anything. Nobody sees who said what unless you sign a note.</p>
      <p class="small muted">No account needed. Your answers are stored apart from anything that identifies you, with no key that joins them.</p>
    </div>
    <form id="rf" novalidate>
      <h2>How do you know ${n}?</h2>
      <div class="choices" role="radiogroup" aria-label="How you know ${n}">${d.relationships.map((r) => `<button type="button" class="choice" role="radio" data-tag="${esc(r.v)}" aria-checked="${draft.tag === r.v}" data-rank="${draft.tag === r.v ? 1 : 0}"><span class="badge" aria-hidden="true"></span><span>${esc(r.label)}</span></button>`).join('')}</div>
      <h2>In the last 90 days, how often...</h2>
      <p class="muted">If you have not had a chance to see something, choose "I have not seen this". It is left out, not counted as zero.</p>
      <div class="panel items" id="items">${d.items.map((it) => `<div class="item" data-id="${it.id}"><p class="item-text">${esc(it.text)}</p>${scaleHTML(it.id, ans[it.id], true)}</div>`).join('')}</div>
      <h2>One more thing (optional)</h2>
      <label for="note">What does ${n} do that the team would miss?</label>
      <textarea id="note" maxlength="500">${esc(draft.note || '')}</textarea>
      <p class="hint">Notes show only after 3 people have answered. A single unsigned note stays hidden, because it would point to you.</p>
      <label for="signed">Sign your note</label>
      <p class="hint" id="sh">Optional. Leave empty to stay anonymous.</p>
      <input id="signed" type="text" maxlength="60" autocomplete="name" aria-describedby="sh" value="${esc(draft.signed || '')}">
      <label for="fu">Want your own free Quick Read afterwards?</label>
      <p class="hint" id="fh">Optional email. Stored on its own, with no link to ${n} or to your answers.</p>
      <input id="fu" type="email" inputmode="email" maxlength="160" autocomplete="email" aria-describedby="fh">
      <div data-error></div>
      <div class="dock ${draft.tag ? '' : 'hide'}" id="dock"><span class="small muted" id="left" aria-live="polite"></span><button class="btn" type="submit">Send my answers</button></div>
      <div id="meter"></div>
    </form>
    <p class="small muted">Research instrument for development only. Not for decisions about anyone's job.</p></div>`, `For ${d.name}`);
  const f = document.getElementById('rf'), box = document.getElementById('items');
  const persist = () => store.setJson(dk, { tag: draft.tag, ans, note: f.note.value, signed: f.signed.value });
  const sync = () => {
    const k = d.items.filter((it) => it.id in ans).length;
    f.querySelector('#left').textContent = `${k} of ${total} answered`;
    f.querySelector('#meter').innerHTML = meter(k, total);
  };
  sync();
  const firstOpen = [...box.querySelectorAll('.item')].find((it) => !(it.dataset.id in ans));
  if (Object.keys(ans).length) firstOpen?.classList.add('current');
  wireScales(box, ans, (name, v, item) => { persist(); sync(); advance(box, ans, item); });
  f.addEventListener('input', persist);
  f.addEventListener('click', (e) => {
    const b = e.target.closest('[data-tag]');
    if (!b) return;
    draft.tag = b.dataset.tag; persist();
    f.querySelector('#dock').classList.remove('hide');
    f.querySelectorAll('[data-tag]').forEach((x) => { const on = x === b; x.setAttribute('aria-checked', String(on)); x.dataset.rank = on ? 1 : 0; });
    if (!Object.keys(ans).length) setTimeout(() => box.querySelector('.item')?.scrollIntoView({ block: 'start', behavior: reduceMotion() ? 'auto' : 'smooth' }), 120);
  });
  f.addEventListener('submit', (e) => {
    e.preventDefault();
    if (!draft.tag) { setError(f, new Error(`Choose how you know ${d.name} first.`)); return f.querySelector('[data-tag]').focus(); }
    const open = d.items.filter((it) => !(it.id in ans));
    if (open.length) {
      setError(f, new Error(`${open.length} statement${open.length > 1 ? 's' : ''} left. Answer each one, or choose "I have not seen this".`));
      const el = box.querySelector(`[data-id="${open[0].id}"]`);
      box.querySelectorAll('.item').forEach((x) => x.classList.toggle('current', x === el));
      el.scrollIntoView({ block: 'center' }); el.querySelector('[data-v="3"]').focus({ preventScroll: true });
      return;
    }
    if (f.fu.value && !f.fu.checkValidity()) { setError(f, new Error('Check the email address, or leave it empty.')); return f.fu.focus(); }
    busy(f.querySelector('button[type=submit]'), async () => {
      try {
        await api('POST', `/360/${tok}`, { tag: draft.tag, answers: ans, note: f.note.value, signed_name: f.signed.value, followup_email: f.fu.value.trim() || undefined, nonce: store.get(nk) }, { retries: 2 });
        store.del(dk);
        thanks(d.name);
      } catch (err) {
        if (err.status === 409) { store.del(dk); return thanks(d.name, err.message); }
        setError(f, err);
      }
    });
  });
}

function thanks(name, msg) {
  setView(`<div class="narrow"><svg class="done-mark" viewBox="0 0 120 120" aria-hidden="true"><circle cx="60" cy="60" r="54"/><path d="M38 62l15 15 30-32"/></svg>
    <h1>Thank you. That matters.</h1>
    <p class="lead">${esc(msg || `Your answers are in. ${name} will only see them grouped with others.`)}</p>
    <div class="panel"><h2 class="first">Curious about your own circuit?</h2><p>The Quick Read is 12 choices, about 5 minutes, and free.</p><div class="row"><a class="btn" href="${BASE}/start">Take my Quick Read</a><a class="btn quiet" href="${BASE}/sample">See a sample first</a></div></div></div>`, 'Thank you');
}
