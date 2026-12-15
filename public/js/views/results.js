import { BASE, main, state, api, token, clearToken, esc, fmt1, pct, label, listJoin, date, toast, copyText, setError, busy, reduceMotion, ROLE_ORDER, edition, store, roundShares } from '../core.js';
import { circuit, roleRows, downloadSvgAsPng, pulseLines } from '../charts.js';
import { shape, nickname, poem, mirror, orb, signature, colorName, tuning, instinctTones, CHAKRA } from '../art.js';
import { setView, go } from '../main.js';
import { SAMPLE_ME } from '../demo.js';

const QUIPS = {
  spark: 'Ideas arrive faster than calendars can hold them.',
  amplifier: 'You could make a spreadsheet sound like a trailer.',
  filter: 'You have probably already found the flaw in this sentence.',
  ground: 'Things you touch tend to end up finished. Suspiciously often.',
  conductor: 'You knew who should read this before they did.',
};
const DEPTH = { quick: 'Quick Read', standard: 'Standard', deep: 'Deep' };
const rank = (obj) => [...ROLE_ORDER].sort((a, b) => (obj[b] ?? -1) - (obj[a] ?? -1));
const pick = (src, key) => (src ? Object.fromEntries(ROLE_ORDER.map((r) => [r, src[r]?.[key] ?? null])) : null);

import { studyPanel, wireStudyPanel } from './study.js';

export async function results({ sample = false } = {}) {
  if (!sample && !token()) return go('/start', true);
  const d = sample ? SAMPLE_ME : await api('GET', '/me');
  const cfg = state.cfg;
  const P = d.person;
  if (!d.assessment) {
    setView(`<div class="narrow"><h1>Welcome, ${esc(P.name)}</h1>${studyPanel(d)}<div class="panel"><p>Your circuit appears here after your first assessment. ${d.study?.length ? 'For the study, choose Standard.' : 'The Quick Read takes about 5 minutes.'}</p><a class="btn" href="${BASE}/assessment">Take the assessment</a></div><p><a href="${BASE}/sample">See what a full result looks like</a></p></div>`, 'Results');
    return wireStudyPanel(document.getElementById('main'), () => results());
  }
  const as = d.assessment;
  const inst = pick(d.instinct, 'share'), prac = pick(d.practice, 'level'), seen = d.seen?.ready ? Object.fromEntries(ROLE_ORDER.map((r) => [r, d.seen.overall[r].hidden ? null : d.seen.overall[r].level])) : null;
  const prev = d.history?.[0] || null;
  const lead = leadOf(d);
  const ed = edition(P);
  if (!d.sample && P.edition) store.set('fc_edition', P.edition);
  const lenses = [['instinct', 'Instinct', !!inst], ['practice', 'Practice', !!prac], ['seen', 'Seen', !!seen], ['compare', 'Compare', !!(prac && seen)]];
  let lens = seen && prac ? 'compare' : prac ? 'practice' : 'instinct';

  const head = `
    ${d.sample ? `<div class="sample-bar"><p><strong>This is a sample result</strong> for a made-up person, so you can see what you get.</p><div class="row"><a class="btn quiet-inv" href="${BASE}/sample?edition=${ed === 'spectrum' ? 'corporate' : 'spectrum'}">See the ${ed === 'spectrum' ? 'Corporate' : 'Spectrum'} edition</a><a class="btn" href="${BASE}/start">Take my own</a></div></div>` : ''}
    <h1 class="verdict">${esc(d.sample ? `${P.name}'s` : 'Your')} circuit runs on ${esc(label(lead[0]))} and ${esc(label(lead[1]))}.</h1>
    ${P.humor ? `<p class="quip">${esc(QUIPS[lead[0]])}</p>` : ''}
    <div class="meta"><span class="pill">${esc(DEPTH[as.depth])}${as.imported ? ', carried over' : ''}</span><span>Taken ${esc(date(as.created))}</span>${prev ? `<span>Compared with ${esc(date(prev.created))}</span>` : ''}</div>
    ${as.depth === 'quick' ? `<div class="note"><p><strong>This is a first read.</strong> Instinct alone has wide ranges. Standard adds what you actually do and unlocks the gap report.</p><a class="btn small" href="${BASE}/assessment">Take Standard, about 12 minutes</a></div>` : ''}`;

  const shapeLevels = prac || Object.fromEntries(ROLE_ORDER.map((r) => [r, Math.min(6, ((inst[r] ?? 0) / 40) * 6)]));
  const toneLevels = prac || instinctTones(inst);
  const tune = tuning(toneLevels, inst);
  const left = `<div class="stick">
    <div class="panel hero-shape">
      <p class="nick-row"><span class="cover-nick"><span class="dot2"></span>${esc(nickname(lead[0], lead[1]))}</span></p>
      <p class="poem">${esc(poem(lead[0], lead[1]))}</p>
      <div class="sig-row">${orb(toneLevels, 56, `Your color: ${colorName(signature(toneLevels))}`)}<p><span class="sig-k">Your color</span><span class="sig-v">${esc(colorName(signature(toneLevels)))}</span></p><p><span class="sig-k">Your tuning</span><span class="sig-v">${esc(tune.overall)}</span></p></div>
      <div id="shape">${shape({ levels: d.matched && seen ? d.matched : shapeLevels, others: seen, ghost: !seen, labelsAt: ed === 'spectrum' ? CHAKRA : tune.state, title: 'Your energy shape' })}</div>
      ${ed === 'spectrum' ? '<p class="lineage">Spectrum edition. The colors follow the chakra order, from root to third eye, as a metaphor borrowed with respect from the yogic tradition. FlowCircuit measures what you do, not an energy body.</p>' : ''}
      <p class="legend-row"><span><span class="lg-blob"></span>Your shape</span>${seen ? '<span><span class="lg-dots"></span>How others see you</span>' : '<span><span class="lg-dots"></span>Completes at 3 answers</span>'}</p>
      <p class="small muted">Not a type: the shape your energy took over the last 90 days. The further a point reaches, the more often that function shows up.</p>
      <div class="row noprint"><a class="btn small" href="${BASE}${d.sample ? '/report/sample' : '/report'}">Open my report</a><button type="button" class="btn small quiet" data-act="png">Save as image</button></div>
    </div>
    <details class="disclose noprint" id="circuit-view"><summary>Circuit view, lens by lens</summary><div class="in">
      <div class="seg" role="group" aria-label="Choose a lens">${lenses.map(([k, t, ok]) => `<button type="button" data-lens="${k}" aria-pressed="${k === lens}" ${ok ? '' : 'disabled'}>${t}</button>`).join('')}</div>
      <div id="circuit"></div>
      <p class="small muted" id="lens-note" aria-live="polite"></p></div></details></div>`;

  const right = [];
  right.push(seenSection(d, P, cfg).replace('<h2 id="h-seen">', '<h2 id="h-seen" class="first">'));
  right.push(gapSection(d, cfg));
  right.push('<section id="numbers" aria-labelledby="h-detail"><h2 id="h-detail">The numbers behind your shape</h2><details class="disclose"><summary>Show the numbers, lens by lens</summary><div class="in" id="rows"></div></details></section>');
  if (d.notes?.length) right.push(`<section id="notes"><h2>What people would miss</h2>${d.notes.map((n) => `<div class="panel flat"><p>${esc(n.note)}</p>${n.signed ? `<p class="small muted">Signed by ${esc(n.signed)}</p>` : '<p class="small muted">Unsigned</p>'}</div>`).join('')}</section>`);
  if (d.context) right.push(contextSection(d.context));
  right.push(pulseSection(d.pulses, cfg));
  right.push(circleSection(d));
  right.push(`<section id="next"><h2>Next steps</h2><div class="panel"><p>Retake around <strong>${esc(date(as.retake_due))}</strong>. Your next result will show what changed since this one.</p>
    <div class="row"><a class="btn ghost" href="${BASE}/assessment">Retake now</a><a class="btn quiet" href="${BASE}/pulse">Monthly pulse</a></div></div>
    ${d.sample ? '' : `<details class="disclose noprint"><summary>Settings</summary><div class="in">
      <fieldset class="bare"><legend class="label">Edition</legend>
        <label class="opt"><input type="radio" name="edition" value="corporate" data-act="edition" ${ed === 'corporate' ? 'checked' : ''}><span><strong>Corporate</strong><br><span class="small muted">The spectrum of tones and the language of resonance, with no spiritual references.</span></span></label>
        <label class="opt"><input type="radio" name="edition" value="spectrum" data-act="edition" ${ed === 'spectrum' ? 'checked' : ''}><span><strong>Spectrum</strong><br><span class="small muted">Adds the chakra names the colors echo, from root to third eye, as inspiration. For retreats, coaching and personal work.</span></span></label></fieldset>
      <label class="switch"><span>Add a little humor to my results<br><span class="small muted">Off unless you turn it on. Only you see it.</span></span><input type="checkbox" role="switch" data-act="humor" ${P.humor ? 'checked' : ''}></label></div></details>
    <details class="disclose noprint"><summary>Your data</summary><div class="in"><p>Download everything stored about you, or delete it. Deleting cannot be undone.</p>
    <div class="row"><button type="button" class="btn quiet" data-act="export">Download my data</button><button type="button" class="btn danger" data-act="delete">Delete everything</button></div><div data-error></div></div></details>`}</section>`);

  const jumps = [['seen360', '360'], ['gaps', 'Gaps'], ['numbers', 'Numbers'], d.notes?.length && ['notes', 'Notes'], d.context && ['pressure', 'Pressure'], ['pulse', 'Pulse'], ['circles', 'Circles'], ['next', 'Next steps']].filter(Boolean);
  const jumpNav = `<nav class="jump noprint" aria-label="On this page">${jumps.map(([id, t]) => `<a href="#${id}" data-jump="${id}">${t}</a>`).join('')}</nav>`;
  if (!sample && d.study?.length) right.unshift(studyPanel(d));
  setView(`${head}${jumpNav}<div class="split">${left}<div>${right.join('')}</div></div>`, d.sample ? 'Sample result' : 'Your results');
  if (!sample) wireStudyPanel(document.getElementById('main'), () => results());
  if (new URLSearchParams(location.search).get('fresh')) { toast('Your circuit is ready'); history.replaceState({}, '', `${BASE}/me`); }

  const draw = () => {
    const sub = {};
    let values, max = 6, outer = null, note = '', fmt = fmt1, rows = [], unit = '';
    if (lens === 'instinct') {
      const instR = roundShares(inst) || inst;
      values = instR; max = 100; fmt = (v) => pct(v);
      note = 'Instinct: what you reach for when you must choose. The five shares add up to 100, so the rings together make one full circle.';
      rows = ROLE_ORDER.map((r) => ({ role: r, value: instR[r], range: d.instinct[r].range, prev: prev?.instinct?.[r] ?? null, note: d.instinct[r].range ? `Likely between ${Math.round(d.instinct[r].range[0])}% and ${Math.round(d.instinct[r].range[1])}%.` : 'Carried over, so no range.' }));
      unit = '%';
    } else if (lens === 'practice') {
      values = prac;
      ROLE_ORDER.forEach((r) => { sub[r] = d.practice[r].band; });
      note = 'Practice: how often you do each function, 0 never to 6 almost always, over the last 90 days. Bands are provisional.';
      rows = ROLE_ORDER.map((r) => ({ role: r, value: prac[r], band: d.practice[r].band, range: d.practice[r].range, prev: prev?.practice?.[r] ?? null, note: d.practice[r].range ? `Likely between ${fmt1(d.practice[r].range[0])} and ${fmt1(d.practice[r].range[1])}. Share of your energy: ${pct(d.practice[r].share)}.` : '' }));
    } else if (lens === 'seen') {
      values = seen;
      ROLE_ORDER.forEach((r) => { sub[r] = d.seen.overall[r].band || 'Too few ratings'; });
      note = `Seen: what ${d.seen.total} reviewers experience from you. Shown only where 3 or more rated it.`;
      rows = ROLE_ORDER.map((r) => { const x = d.seen.overall[r]; return { role: r, value: x.hidden ? null : x.level, band: x.band, range: x.range, emptyText: 'Fewer than 3 ratings', note: x.hidden ? '' : x.mixed ? 'Reviewers saw this very differently from each other.' : `${x.k} reviewers, who agreed ${x.spread < 0.75 ? 'closely' : 'broadly'}.${x.dependable === false ? ' An early read: five or more reviewers make it dependable.' : ''}` }; });
    } else {
      values = d.matched || prac; outer = seen;
      note = 'Inner ring: how often you say you do it. Outer ring: what others see. Compared on the same 15 statements.';
      rows = ROLE_ORDER.map((r) => ({ role: r, value: seen[r], prev: (d.matched || prac)[r], noDelta: true, emptyText: 'Fewer than 3 ratings', note: seen[r] == null ? `You ${fmt1((d.matched || prac)[r])}. Others: fewer than 3 people rated this.` : `Others ${fmt1(seen[r])}, you ${fmt1((d.matched || prac)[r])}. The bar is others, the dashed line is you.` }));
    }
    main.querySelector('#circuit').innerHTML = circuit({ values, max, outer, sub, fmt, title: `${lens} lens: ${ROLE_ORDER.map((r) => `${label(r)} ${values[r] == null ? 'not rated' : fmt(values[r])}`).join(', ')}` })
      + (outer ? '<div class="circuit-legend"><span><span class="lg-line"></span> You</span><span><span class="lg-line outer"></span> Others</span></div>' : '');
    main.querySelector('#lens-note').textContent = note;
    main.querySelector('#rows').innerHTML = (prev && (lens === 'instinct' || lens === 'practice') ? `<p class="small muted">The dashed line marks your result from ${esc(date(prev.created))}.</p>` : '') + roleRows(rows, { max, unit });
  };
  draw();

  main.onclick = async (e) => {
    const j = e.target.closest('[data-jump]');
    if (j) { e.preventDefault(); const el = document.getElementById(j.dataset.jump); el?.scrollIntoView({ behavior: reduceMotion() ? 'auto' : 'smooth' }); el?.querySelector('h2')?.setAttribute('tabindex', '-1'); el?.querySelector('h2')?.focus({ preventScroll: true }); return; }
    const b = e.target.closest('[data-lens],[data-act]');
    if (!b) return;
    if (b.dataset.lens) {
      lens = b.dataset.lens;
      main.querySelectorAll('[data-lens]').forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
      return draw();
    }
    const act = b.dataset.act;
    try {
      if (act === 'edition') { if (d.sample) { history.replaceState({}, '', `${BASE}/sample?edition=${b.value}`); return results({ sample: true }); } await api('PUT', '/me/settings', { edition: b.value }); toast(b.value === 'spectrum' ? 'Spectrum edition is on' : 'Corporate edition is on'); return results(); }
      if (act === 'humor') { await api('PUT', '/me/settings', { humor: b.checked }); toast(b.checked ? 'Humor is on' : 'Humor is off'); return results(); }
      if (act === 'png') return downloadSvgAsPng(main.querySelector('#shape svg'), 'my-flowcircuit-shape.png');
      if (act === 'print') return window.print();
      if (d.sample && ['mklink', 'copylink', 'copymsg', 'share'].includes(act)) return toast('This is a sample. Take your own to get a real link.');
      if (act === 'mklink') return busy(b, async () => { await api('POST', '/me/link'); toast('Your 360 link is ready'); results(); });
      if (act === 'copylink') return copyText(b.dataset.url, 'Link copied');
      if (act === 'copymsg') return copyText(main.querySelector('#invite').value, 'Message copied');
      if (act === 'share') return navigator.share({ title: 'How do you see me?', text: main.querySelector('#invite').value }).catch(() => {});
      if (act === 'export') return exportData();
      if (act === 'delete') {
        if (b.dataset.armed !== '1') { b.dataset.armed = '1'; b.textContent = 'Tap again to delete everything'; return; }
        await api('DELETE', '/me'); clearToken(); toast('Your data is deleted'); return go('/');
      }
    } catch (err) { setError(b.closest('.panel, .in') || main, err); }
  };
}

function seenSection(d, P, cfg) {
  const out = ['<section id="seen360" aria-labelledby="h-seen"><h2 id="h-seen">How others see you</h2>'];
  if (d.locked) {
    out.push(`<div class="panel"><p><strong>Asking is a leadership act.</strong> Sending one link says "I want to know." Three answers unlock your gap report.</p>
      ${d.locked === 'trial_ended'
        ? '<div class="note warn"><p>Your free 30 days have ended. Your live counter, gap report and team maps have stopped updating.</p></div>'
        : `<p class="muted">The 360, gap report and circles come with the free ${cfg.trialDays} day trial. No card.</p><a class="btn" href="${BASE}/trial">Start free for ${cfg.trialDays} days</a>`}</div>`);
    if (d.instinct) out.push(coldStart(d, cfg, leadOf(d)));
    out.push('</section>');
    return out.join('');
  }
  const c = d.counter, goal = Math.max(5, c.answered);
  out.push(`<div class="panel"><div class="counter"><span class="big">${c.answered}</span><div><div class="pips" aria-hidden="true">${Array.from({ length: goal }, (_, i) => `<span class="pip ${i < c.answered ? 'on' : ''} ${i === c.needed - 1 ? 'goal' : ''}"></span>`).join('')}</div><p class="small muted">${c.answered >= c.needed ? 'answered. Your gap report is open, and it sharpens with every answer.' : `of ${goal} answered. Your gap report opens at ${c.needed}, ${c.needed - c.answered} to go.`}</p></div></div>`);
  if (d.link) {
    const url = d.sample ? `${location.origin}${BASE}/360/your-link` : `${location.origin}${BASE}/360/${d.link.token}`;
    const msg = `Hi, I took a short assessment about how I work with others. Now I would like to know how you see me. It is 15 short questions, about 5 minutes. You do not need an account. I only see answers in groups of three or more. Here is the link: ${url}\n\nThank you. I mean it.\n${P.name}`;
    const sampleNote = d.sample ? '<p class="small muted">Example only: this is not a live link. Create your own 360 link to invite people.</p>' : '';
    out.push(`<p class="label">${d.sample ? 'Example link' : 'Your link'}</p><p class="linkbox">${esc(url)}</p>${sampleNote}
      <div class="row">${d.sample ? '' : `<button type="button" class="btn small" data-act="copylink" data-url="${esc(url)}">Copy link</button>`}${navigator.share && !d.sample ? '<button type="button" class="btn small ghost" data-act="share">Share</button>' : ''}</div>
      <details class="disclose"><summary>Invite message you can edit</summary><div class="in"><label for="invite" class="sr">Invite message</label><textarea id="invite">${esc(msg)}</textarea><button type="button" class="btn small" data-act="copymsg">Copy message</button></div></details>
      <p class="small muted">Pick 3 to 5 people: one who sees you under pressure, one you work with daily, one from another team, one above you and, if you lead, one who reports to you.</p>`);
  } else {
    out.push('<button type="button" class="btn" data-act="mklink">Create my 360 link</button><div data-error></div>');
  }
  out.push('</div>');
  if (d.seen?.ready) {
    const groups = Object.entries(d.seen.groups);
    out.push(groups.length
      ? `<details class="disclose"><summary>By how people know you</summary><div class="in"><p class="small muted">Groups smaller than 3 are merged into Others or left out.</p><div class="table-wrap"><table><thead><tr><th scope="col">Group</th>${ROLE_ORDER.map((r) => `<th scope="col">${esc(label(r))}</th>`).join('')}</tr></thead><tbody>
        ${groups.map(([tag, g]) => `<tr><th scope="row">${esc(state.cfg.groupLabel[tag] || tag)} (${g.n})</th>${ROLE_ORDER.map((r) => `<td>${g.roles[r].hidden ? 'n/a' : fmt1(g.roles[r].level)}</td>`).join('')}</tr>`).join('')}</tbody></table></div></div></details>`
      : '');
  } else if (d.instinct) out.push(coldStart(d, cfg, lead));
  out.push('</section>');
  return out.join('');
}

// The headline's top two: Practice when it exists, otherwise Instinct. Used by the headline and the questions alike.
function leadOf(d) {
  const prac = pick(d.practice, 'level'), inst = pick(d.instinct, 'share');
  return prac ? rank(prac).slice(0, 2) : rank(inst).slice(0, 2);
}
// The questions use the same top two as the headline, so the two never disagree.
function coldStart(d, cfg, top) {
  const qs = [cfg.gapActions.hidden[top[0]].ask, cfg.gapActions.hidden[top[1]].ask, cfg.gapActions.mixed[top[0]].ask];
  return `<div class="panel flat"><h3>While you wait: three questions to ask this week</h3><p class="small muted">Drawn from your top two, ${esc(label(top[0]))} and ${esc(label(top[1]))}. Ask one person, one question at a time.</p><ol>${qs.map((q) => `<li>${esc(q)}</li>`).join('')}</ol></div>`;
}

function gapSection(d, cfg) {
  const g = d.gaps || { instinctVsPractice: [], practiceVsSeen: [] };
  const out = ['<section id="gaps" aria-labelledby="h-gap"><h2 id="h-gap">Your gap report</h2>'];
  if (!d.practice) {
    out.push('<div class="panel flat"><p>The gap report compares what you reach for, what you do and what others see. It needs the Standard depth.</p></div></section>');
    return out.join('');
  }
  const NAMES = { hidden: 'Hidden strength', unlanded: 'Effort that is not landing', mixed: 'Mixed view', tentative: 'Possible gap' };
  const READ = {
    hidden: (r, x) => `Others see more ${r} from you than you count yourself: you ${fmt1(x.practice)}, others ${fmt1(x.seen)}.`,
    unlanded: (r, x) => `You do more ${r} than others notice: you ${fmt1(x.practice)}, others ${fmt1(x.seen)}.`,
    mixed: () => 'Reviewers saw this very differently from each other. We show that instead of averaging it away.',
    tentative: (r, x) => `You ${fmt1(x.practice)}, others ${fmt1(x.seen)}. The difference is within what reviewer noise alone could produce, so treat it as a question, not a finding. More reviewers will settle it.`,
  };
  if (d.seen?.ready) {
    if (!g.practiceVsSeen.length) out.push('<div class="panel flat"><p>Others see you much as you see yourself. No gaps of 1 point or more.</p></div>');
    else out.push('<p class="muted">A gap is called only when it is 1 point or more and bigger than reviewer noise could explain. <a href="how-scoring-works#evidence">How we test this</a>.</p>');
    for (const x of g.practiceVsSeen) {
      const lab = x.label || 'mixed', act = cfg.gapActions[lab === 'tentative' ? (x.diff > 0 ? 'hidden' : 'unlanded') : lab][x.role];
      out.push(`<article class="gap ${x.role}">${x.practice != null && x.seen != null ? mirror(x.role, x.practice, x.seen) : ''}<h3>${esc(label(x.role))}: ${NAMES[lab]}${x.size ? ` <span class="pill">${x.size}</span>` : ''}</h3>
        <p>${esc(READ[lab](label(x.role), x))}${x.mixedToo ? ' Reviewers also disagreed with each other here.' : ''}</p>
        <dl><dt>Ask someone you trust</dt><dd>${esc(act.ask)}</dd><dt>Try for two weeks</dt><dd>${esc(act.try)}</dd></dl></article>`);
    }
  } else out.push(`<div class="panel flat"><p>The comparison with how others see you opens when ${cfg.minReviewers} people have answered.</p></div>`);
  for (const x of g.instinctVsPractice) {
    const text = x.direction === 'less_in_practice'
      ? `${label(x.role)} is your number ${x.instinctRank} instinct but number ${x.practiceRank} in practice. Your work may be keeping you from it.`
      : `${label(x.role)} is number ${x.practiceRank} in what you do but number ${x.instinctRank} by instinct. Your work may be asking for more of it than you would choose.`;
    out.push(`<article class="gap ${x.role}"><h3>${esc(label(x.role))}: off your grain</h3><p>${esc(text)}</p><dl><dt>Ask yourself</dt><dd>Where in a normal week could you use more of what you reach for?</dd></dl></article>`);
  }
  if (!g.instinctVsPractice.length) out.push('<p class="muted">The gap report appears once three people have answered.</p>');
  out.push('</section>');
  return out.join('');
}

function contextSection(ctx) {
  const cols = [['calm', 'Calm'], ['pressure', 'Pressure'], ['early', 'Early'], ['late', 'Late']];
  const r1 = ctx.rises[0], f1 = ctx.falls[0];
  const line = listJoin([r1 && `${label(r1.role)} rises under pressure`, f1 && `${label(f1.role)} drops`].filter(Boolean)) || 'Your functions hold steady when the stakes go up';
  return `<section id="pressure"><h2>Under pressure</h2><div class="panel"><p><strong>${esc(line)}.</strong></p><div class="table-wrap"><table><caption class="sr">How often each function shows up in four settings, 0 to 6</caption><thead><tr><th scope="col">Function</th>${cols.map(([, l]) => `<th scope="col">${l}</th>`).join('')}</tr></thead><tbody>
    ${ROLE_ORDER.map((r) => `<tr><th scope="row"><span class="rname"><span class="rdot ${r}"></span>${esc(label(r))}</span></th>${cols.map(([c]) => `<td class="num">${ctx.grid[r][c] ?? 'n/a'}</td>`).join('')}</tr>`).join('')}</tbody></table></div></div></section>`;
}

function pulseSection(pulses, cfg) {
  if (!pulses?.length) return `<section id="pulse"><h2>Monthly pulse</h2><div class="panel flat"><p>Eight statements, about 2 minutes, once a month. It shows a trend, not a profile.</p><a class="btn ghost" href="${BASE}/pulse">Take this month's pulse</a></div></section>`;
  const latest = pulses[pulses.length - 1];
  const charts = pulses.length > 1
    ? `<h3>Functions</h3>${pulseLines(pulses, cfg.pulse, 'role')}<h3>Handoffs</h3>${pulseLines(pulses, cfg.pulse, 'handoff')}<p class="small muted">${esc(pulses[0].month)} to ${esc(latest.month)}, 0 to 6.</p>`
    : '<p class="muted">Your trend lines appear after your second month.</p>';
  return `<section id="pulse"><h2>Monthly pulse</h2><div class="panel">${charts}
    <details class="disclose"><summary>${esc(latest.month)} answers</summary><div class="in"><div class="table-wrap"><table><tbody>${cfg.pulse.map((it) => `<tr><td>${esc(it.text)}</td><td class="num">${latest.values[it.id]}</td></tr>`).join('')}</tbody></table></div></div></details>
    <a class="btn small ghost" href="${BASE}/pulse">Update this month</a></div></section>`;
}

function circleSection(d) {
  const vis = { named: 'named', aggregate: 'counted, not named', hidden: 'hidden' };
  return `<section id="circles"><h2>Your circles</h2><div class="panel">${d.circles.length
    ? `<div class="roles-list">${d.circles.map((c) => `<div class="rrow"><div class="rname"><a href="${BASE}/circle/${esc(c.slug)}">${esc(c.name)}</a></div><div class="rval">${c.ready ? '<span class="pill act">Map ready</span>' : '<span class="pill">Waiting for members</span>'}</div><div class="rnote">${esc(c.type)}${c.members ? `, ${c.members} member${c.members === 1 ? '' : 's'}` : ''}. You are shown as ${esc(vis[c.visibility])}.</div></div>`).join('')}</div>`
    : '<p>A circle is any group that works together: a team, a founding pair, a family, a community or a creative partnership.</p>'}
    <a class="btn small ghost" href="${BASE}/circles">Create or join a circle</a></div></section>`;
}

async function exportData() {
  const r = await fetch(`${BASE}/api/me/export`, { headers: { 'x-owner-token': token() } });
  if (!r.ok) throw new Error('The download did not start. Try again.');
  const text = await r.text();
  const a = document.createElement('a');
  a.href = `data:application/json;charset=utf-8,${encodeURIComponent(text)}`;
  a.download = 'flowcircuit-export.json';
  document.body.append(a); a.click(); a.remove();
  toast('Download started');
}
