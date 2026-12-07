// Study mode screens: join (consent), the Mini-IPIP, the manager outcome form, and the coordinator dashboard.
import { BASE, api, token, setToken, esc, setError, busy, toast, date, copyText } from '../core.js';
import { setView, go } from '../main.js';

// On narrow screens the word labels give way to numbers, with the end labels shown underneath.
const radios = (name, labels, legend, cls = '', ends = null) => `<fieldset class="opts ${cls}"><legend>${esc(legend)}</legend>${labels
  .map((l, i) => `<label><input type="radio" name="${esc(name)}" value="${i + 1}" aria-label="${esc(l)}"><span class="full" aria-hidden="true">${esc(l)}</span><span class="short" aria-hidden="true">${i + 1}</span></label>`).join('')}${ends ? `<p class="opt-ends" aria-hidden="true"><span>${esc(ends[0])}</span><span>${esc(ends[1])}</span></p>` : ''}</fieldset>`;
const picked = (form, name) => { const v = form.querySelector(`input[name="${CSS.escape(name)}"]:checked`); return v ? Number(v.value) : null; };

export const CONSENT_HTML = `
  <h3>What this study is</h3><p>FlowCircuit is testing whether its measures are reliable and useful. You are invited because your organization is taking part. It is run for research, not to evaluate you.</p>
  <h3>What you would do</h3><p>Take the Standard assessment (about 12 minutes), answer 20 short statements about yourself (about 2 minutes), invite five or more people who work with you to answer 15 statements each, link your team, and retake the assessment about 30 days later. Your manager may rate how your team performs, as a team, never you as a person.</p>
  <h3>What is collected</h3><p>Your answers, your reviewers' combined answers, the optional background questions you choose to answer, and your team's outcome ratings. Researchers receive these under a random study ID. They never receive your name or email.</p>
  <h3>Who sees what</h3><p>Your employer never sees your individual answers or results from this study. You see your own results as usual. Reviewers stay anonymous under the same rules as always: nothing is shown until three people answer.</p>
  <h3>Risks and benefits</h3><p>The main risk is discomfort with feedback about how others see you. You may skip the study, or leave it, at any time. The benefit is a fuller picture of your own work and a contribution to better team research.</p>
  <h3>Leaving the study</h3><p>You can leave from your results page at any time with no effect on your job or your FlowCircuit account. Leaving deletes your study answers and removes you from every research file not yet published. Deleting your account does the same.</p>
  <h3>Questions</h3><p>Ask the study coordinator named by your organization. An ethics review contact will be listed here once the study is approved.</p>`;

export async function studyJoin(code) {
  let s;
  try { s = await api('GET', `/study/${encodeURIComponent(code)}`); } catch (err) { return setView(`<div class="narrow"><h1>Study not found</h1><p class="lead">${esc(err.message)} Check the code with your coordinator.</p></div>`, 'Study'); }
  const D = s.demographics;
  const sel = (k, lab) => `<label for="d-${k}">${lab}</label><select id="d-${k}" name="${k}"><option value="">Prefer not to say</option>${D[k].map((o) => `<option>${esc(o)}</option>`).join('')}</select>`;
  setView(`<div class="narrow">
    <h1>${esc(s.name)}</h1>
    <p class="lead">${s.org ? `${esc(s.org)} is taking part in a study of how teams work. ` : ''}Joining takes about 20 minutes in total, spread over a month.</p>
    ${s.status !== 'open' ? '<div class="note"><p>This study is not enrolling right now.</p></div>' : `
    <form id="jf" novalidate>
      ${token() ? '' : `<div class="panel"><label for="name">Your first name</label><p class="hint">Shown only to you. Researchers never receive it.</p><input id="name" name="name" type="text" autocomplete="given-name" maxlength="80" required></div>`}
      <h2>Research consent</h2>
      <div class="consent" tabindex="0" aria-label="Research consent, version ${esc(s.consentVersion)}">${CONSENT_HTML}</div>
      <label class="check"><input type="checkbox" id="ok" name="ok"> I have read this, I am 18 or older, and I agree to take part.</label>
      <h2>About you, if you like</h2>
      <p class="muted">Optional. Used only to check the measures work the same way for different groups.</p>
      <div class="cols2">${sel('age_band', 'Age')}${sel('gender', 'Gender')}${sel('region', 'Region')}${sel('level', 'Role level')}${sel('tenure', 'Time in this organization')}</div>
      <div data-error></div>
      <div class="dock"><button class="btn block" type="submit">Join the study</button></div>
    </form>`}
  </div>`, s.name);
  const f = document.getElementById('jf'); if (!f) return;
  f.addEventListener('submit', (e) => {
    e.preventDefault();
    if (!token() && !f.name.value.trim()) { setError(f, new Error('Add your first name.')); return f.name.focus(); }
    if (!f.ok.checked) { setError(f, new Error('Tick the box to give consent, or close this page to decline.')); return f.ok.focus(); }
    const demographics = Object.fromEntries(Object.keys(D).map((k) => [k, f[k].value]).filter(([, v]) => v));
    busy(f.querySelector('button[type=submit]'), async () => {
      try {
        if (!token()) setToken((await api('POST', '/people', { name: f.name.value.trim(), accept_terms: true })).owner_token);
        await api('POST', `/study/${s.code}/enroll`, { consent: true, consentVersion: s.consentVersion, demographics });
        toast('You are in the study'); go('/me');
      } catch (err) { setError(f, err); }
    });
  });
}

export async function studyIpip(code) {
  if (!token()) return go(`/study/${code}`, true);
  const s = await api('GET', `/study/${encodeURIComponent(code)}`);
  setView(`<div class="narrow">
    <h1>Twenty statements about you</h1>
    <p class="lead">Describe yourself as you generally are now, not as you wish to be. About 2 minutes. These are public research items used around the world, so we can compare FlowCircuit with a well-known measure.</p>
    <form id="ip" novalidate><div class="panel">${s.ipip.map((it, i) => radios(it.id, s.ipipScale, `${i + 1}. ${it.text}`, '', [s.ipipScale[0], s.ipipScale[4]])).join('')}</div>
    <div data-error></div><div class="dock"><button class="btn block" type="submit">Save</button></div></form></div>`, 'Study statements');
  const f = document.getElementById('ip');
  f.addEventListener('submit', (e) => {
    e.preventDefault();
    const answers = Object.fromEntries(s.ipip.map((it) => [it.id, picked(f, it.id)]));
    const open = Object.values(answers).filter((v) => v == null).length;
    if (open) return setError(f, new Error(`${open} left. Answer all 20 to save.`));
    busy(f.querySelector('button[type=submit]'), async () => {
      try { await api('POST', `/study/${s.code}/ipip`, { answers }); toast('Saved'); go('/me'); } catch (err) { setError(f, err); }
    });
  });
}

// Panel on the results page.
const STEP = {
  standard: ['Take the Standard assessment', 'assessment'],
  ipip: ['Answer 20 statements', null],
  reviewers: ['Get 5 or more reviewers', '#seen360'],
  team: ['Link your team', null],
  retest: ['Retake about 30 days later', 'assessment'],
};
export function studyPanel(d) {
  if (!d.study?.length) return '';
  return d.study.map((st) => `<section class="panel st-panel" aria-labelledby="h-st-${esc(st.code)}"><h2 id="h-st-${esc(st.code)}">${esc(st.name)}</h2>
    <p class="muted">Thank you for taking part. Your next step is highlighted.</p>
    <ol class="st-steps">${st.steps.map((x) => {
      const [t, href] = STEP[x.id];
      const link = x.id === 'ipip' ? `study/${st.code}/statements` : href;
      const extra = x.id === 'retest' && !x.done ? `<span class="small muted">from ${esc(date(x.due))}</span>` : '';
      const action = x.done ? '<span class="small muted">Done</span>' : x.id === 'team'
        ? (d.circles?.length ? `<select data-team="${esc(st.code)}" aria-label="Your team"><option value="">Choose</option>${d.circles.map((c) => `<option value="${esc(c.slug)}">${esc(c.name)}</option>`).join('')}</select>` : '<a href="circles">Make or join a circle</a>')
        : link && (x.id === st.next || x.id === 'ipip') ? `<a class="btn small" href="${link}">Start</a>` : extra;
      return `<li class="${x.done ? 'done' : ''}${x.id === st.next ? ' now' : ''}"><span class="tick" aria-hidden="true">${x.done ? '✓' : ''}</span><span>${esc(t)}${x.done ? '<span class="sr-only">, done</span>' : ''}</span><span class="st-act">${action}</span></li>`;
    }).join('')}</ol>
    <p class="small"><button type="button" class="linkish" data-leave="${esc(st.code)}">Leave the study</button></p></section>`).join('');
}
export function wireStudyPanel(root, refresh) {
  root.querySelectorAll('[data-team]').forEach((sel) => sel.addEventListener('change', async () => {
    if (!sel.value) return;
    try { await api('POST', `/study/${sel.dataset.team}/team`, { slug: sel.value }); toast('Team linked'); refresh(); } catch (err) { toast(err.message, 'bad'); }
  }));
  root.querySelectorAll('[data-leave]').forEach((b) => b.addEventListener('click', async () => {
    if (b.dataset.confirm !== '1') { b.dataset.confirm = '1'; b.textContent = 'Tap again to leave and delete your study answers'; return; }
    try { await api('POST', `/study/${b.dataset.leave}/withdraw`, {}); toast('You have left the study'); refresh(); } catch (err) { toast(err.message, 'bad'); }
  }));
}

export async function outcomeForm(t) {
  let o;
  try { o = await api('GET', `/study/outcome/${encodeURIComponent(t)}`); } catch (err) { return setView(`<div class="narrow"><h1>Link not found</h1><p class="lead">${esc(err.message)}</p></div>`, 'Team outcomes'); }
  if (o.used) return setView('<div class="narrow"><h1>Thank you</h1><p class="lead">This team has already been rated for this round.</p></div>', 'Team outcomes');
  const AG = ['Strongly disagree', 'Disagree', 'Somewhat disagree', 'Neutral', 'Somewhat agree', 'Agree', 'Strongly agree'];
  setView(`<div class="narrow">
    <h1>How is ${esc(o.team)} doing?</h1>
    <p class="lead">For ${esc(o.study)}. Rate the team as a whole, not any one person. About 3 minutes. Your answers go to researchers under a random team ID.</p>
    <form id="of" novalidate><div class="panel">${o.items.map((it) => radios(it.id, AG, it.text, 'n7', [AG[0], AG[6]])).join('')}
</div>
      <h2>Numbers, if you have them</h2><p class="muted">Optional. Leave blank if you do not track these.</p>
      <div class="panel">${o.objective.map((f) => `<label for="${f.id}">${esc(f.label)}</label><input id="${f.id}" name="${f.id}" type="number" inputmode="decimal" min="${f.min}" max="${f.max}">`).join('')}</div>
      <div data-error></div><div class="dock"><button class="btn block" type="submit">Send ratings</button></div></form></div>`, 'Team outcomes');
  const f = document.getElementById('of');
  f.addEventListener('submit', (e) => {
    e.preventDefault();
    const ratings = Object.fromEntries(o.items.map((it) => [it.id, picked(f, it.id)]));
    if (Object.values(ratings).some((v) => v == null)) return setError(f, new Error('Rate all six statements.'));
    const objective = Object.fromEntries(o.objective.map((x) => [x.id, f[x.id].value]));
    busy(f.querySelector('button[type=submit]'), async () => {
      try { await api('POST', `/study/outcome/${t}`, { ratings, objective }); setView('<div class="narrow"><h1>Thank you</h1><p class="lead">Your ratings are in.</p></div>', 'Team outcomes'); } catch (err) { setError(f, err); }
    });
  });
}

// Coordinator dashboard. The admin key is kept in memory only, never stored.
let adminKey = '';
const bar = (label, have, want) => {
  const w = want ? Math.min(100, (have / want) * 100) : 0;
  return `<div class="bar"><div class="bar-row"><span>${esc(label)}</span><span class="num">${have} of ${want}</span></div><svg viewBox="0 0 100 10" preserveAspectRatio="none" role="img" aria-label="${esc(label)}: ${have} of ${want}"><rect class="track" width="100" height="10" rx="5"/><rect class="fill" width="${w.toFixed(1)}" height="10" rx="5"/></svg></div>`;
};
export function studyAdmin() {
  const A = (m, u, b) => api(m, u, b, { headers: { 'x-admin-key': adminKey } });
  setView(`<div class="narrow">
    <h1>Study coordinator</h1>
    <p class="lead">Create a study, share its join link, watch progress against the pre-registered targets, and export de-identified data.</p>
    <form id="ak" class="panel" novalidate><label for="key">Coordinator key</label><input id="key" type="password" autocomplete="off" value="${esc(adminKey)}"><p class="hint">Kept in this tab only.</p>
      <label for="sc">Study code</label><input id="sc" type="text" autocapitalize="characters" maxlength="12">
      <div data-error></div><div class="row"><button class="btn" type="submit">Open study</button><button class="btn ghost" type="button" id="mk">Create a new study</button></div></form>
    <div id="out"></div></div>`, 'Study coordinator');
  const f = document.getElementById('ak'), out = document.getElementById('out');
  const show = async (c) => {
    const p = await A('GET', `/admin/studies/${encodeURIComponent(c)}/progress`);
    const T = p.targets, join = `${location.origin}${BASE}/study/${p.study.code}`;
    out.innerHTML = `<h2>${esc(p.study.name)}</h2><p class="muted">${p.study.org ? `${esc(p.study.org)}. ` : ''}Code <strong class="num">${esc(p.study.code)}</strong>, ${p.study.status}.</p>
      <div class="row"><button class="btn" type="button" id="cp">Copy join link</button><a class="btn ghost" href="api/admin/studies/${p.study.code}/export?format=csv" id="dl">Download people CSV</a><a class="btn ghost" href="api/admin/studies/${p.study.code}/export?format=csv&amp;table=teams" id="dlt">Download teams CSV</a></div>
      <div class="panel bars">${bar('Enrolled', p.enrolled, T.people)}${bar('Standard done', p.standardDone, T.people)}${bar('Mini-IPIP done', p.ipipDone, T.people)}${bar('Five or more reviewers', p.fivePlusReviewers, T.people)}${bar('Teams with 3 or more in the study', p.teamsWith3, T.teams)}${bar('Team outcome ratings, first round', p.outcomesT0, T.teams)}${bar('Team outcome ratings, 90 days', p.outcomesT90, T.teams)}${bar('Retests done', p.retestsDone, T.retests)}</div>
      <p class="small muted">${p.withdrawn} withdrew. ${p.retestsDue} people are due for their retest.</p>
      <h3>Manager rating link</h3><form id="ol" class="row" novalidate><input id="slug" type="text" placeholder="Circle link name" aria-label="Circle link name"><select id="wave" aria-label="Round"><option value="t0">First round</option><option value="t90">90 days</option></select><button class="btn ghost" type="submit">Make link</button></form><p id="olout" class="small" aria-live="polite"></p>`;
    document.getElementById('cp').onclick = () => copyText(join, 'Join link copied');
    // CSV downloads need the key header, so fetch them instead of following the link.
    out.querySelectorAll('#dl,#dlt').forEach((a) => a.addEventListener('click', async (e) => {
      e.preventDefault();
      const r = await fetch(a.href, { headers: { 'x-admin-key': adminKey } });
      const blob = new Blob([await r.text()], { type: 'text/csv' });
      const u = URL.createObjectURL(blob), x = document.createElement('a');
      x.href = u; x.download = `${p.study.code}-${a.id === 'dl' ? 'people' : 'teams'}.csv`; x.click(); URL.revokeObjectURL(u);
    }));
    document.getElementById('ol').addEventListener('submit', async (e) => {
      e.preventDefault();
      try { const r = await A('POST', `/admin/studies/${p.study.code}/outcome-link`, { slug: e.target.slug.value.trim(), wave: e.target.wave.value }); const url = `${location.origin}${BASE}${r.path}`; document.getElementById('olout').textContent = url; copyText(url, 'Manager link copied'); } catch (err) { toast(err.message, 'bad'); }
    });
  };
  f.addEventListener('submit', (e) => { e.preventDefault(); adminKey = f.key.value; busy(f.querySelector('button[type=submit]'), async () => { try { setError(f, null); await show(f.sc.value.trim()); } catch (err) { setError(f, err); } }); });
  document.getElementById('mk').addEventListener('click', () => {
    adminKey = f.key.value;
    const name = 'FlowCircuit validation pilot';
    busy(document.getElementById('mk'), async () => { try { const r = await A('POST', '/admin/studies', { name }); f.sc.value = r.code; await show(r.code); } catch (err) { setError(f, err); } });
  });
}
