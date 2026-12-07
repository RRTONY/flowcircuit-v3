import { BASE, main, state, api, token, esc, fmt1, label, listJoin, toast, copyText, setError, busy, ROLE_ORDER, edition } from '../core.js';
import { circuit, quadrant, scaleHTML, wireScales, advance } from '../charts.js';
import { mold, river, shape, lightField, lightMeter, teamLight, colorName, CHAKRA } from '../art.js';
import { setView, go } from '../main.js';
import { SAMPLE_CIRCLE } from '../demo.js';

const VIS = {
  named: ['Named', 'Your name and bands appear on the team map. Small circles need 3 named members.'],
  aggregate: ['Counted, not named', 'Your levels count toward the map, but your name never appears.'],
  hidden: ['Hidden', 'You stay a member, but your results are not used.'],
};
const visOptions = (cur) => Object.entries(VIS).map(([v, [t, d]]) => `<label class="opt"><input type="radio" name="vis" value="${v}" ${cur === v ? 'checked' : ''}><span><strong>${t}</strong><br><span class="small muted">${d}</span></span></label>`).join('');
const OUR = { 'Work team': 'Our team', 'Founding pair': 'The two of us', Family: 'Our family', Community: 'Our community', 'Creative partnership': 'Our partnership' };
const words = (type, t) => {
  let s = t.replace(/^Our circle/, OUR[type] || 'Our circle');
  if (type !== 'Work team') s = s.replace('owners, dates and next steps', 'who is doing what and by when').replace('a plan', 'what we are building together');
  return s;
};
const READ = {
  Covered: 'Two or more members are Strong or Signature.',
  Thin: 'One person carries it. If they are out, it stops.',
  Borrowed: 'Nobody is above Reliable. Someone is doing it outside their strength.',
  Missing: 'Nobody is above Available.',
};
const CVP = {
  Healthy: 'Strong in the room and showing up in the work. Protect it.',
  Suppressed: 'The strength is in the room, but the circle is not using it.',
  Borrowed: 'Showing up more than the room\'s strength suggests. Check for burnout.',
  Missing: 'Neither in the room nor in the work. Hire, partner or redesign.',
};
const initials = (name) => name.split(/\s+/).map((w) => w[0]).join('').slice(0, 2).toUpperCase();

export async function circles() {
  if (!token()) return go('/start', true);
  const d = await api('GET', '/me');
  setView(`<div class="narrow">
    <h1>Circles</h1>
    <p class="lead">A circle is any group that does work together: a team, a founding pair, a family, a community or a creative partnership.</p>
    ${d.circles.length ? `<div class="panel"><h2 class="first">Your circles</h2><ul>${d.circles.map((c) => `<li><a href="${BASE}/circle/${esc(c.slug)}">${esc(c.name)}</a> <span class="small muted">${esc(c.type)}</span></li>`).join('')}</ul></div>` : `<div class="panel flat"><p>You are not in a circle yet. Join one with a code, or create your own. <a href="${BASE}/circle/sample">See a sample team map</a>.</p></div>`}
    <form id="join" class="panel" novalidate><h2 class="first">Join with a code</h2>
      <label for="code">Team code</label><p class="hint" id="ch">Six letters and numbers, from the person who invited you.</p>
      <input id="code" type="text" maxlength="12" autocapitalize="characters" autocomplete="off" spellcheck="false" aria-describedby="ch">
      <fieldset class="bare"><legend class="label">How do you want to be shown?</legend>${visOptions('aggregate')}</fieldset>
      <div data-error></div><button class="btn" type="submit">Join circle</button></form>
    <form id="make" class="panel" novalidate><h2 class="first">Create a circle</h2>
      ${d.locked ? `<p>Creating a circle comes with the free ${state.cfg.trialDays} day trial. No card.</p><a class="btn" href="${BASE}/trial">Start free for ${state.cfg.trialDays} days</a>` : `
      <label for="cname">Name</label><input id="cname" type="text" maxlength="80" placeholder="For example: Launch team">
      <label for="ctype">Kind of circle</label><select id="ctype">${state.cfg.circleTypes.map((t) => `<option>${esc(t)}</option>`).join('')}</select>
      <p class="hint">The kind only changes the wording people see.</p>
      <div data-error></div><button class="btn" type="submit">Create circle</button>`}</form></div>`, 'Circles');
  const join = document.getElementById('join');
  join.addEventListener('submit', (e) => {
    e.preventDefault();
    if (!join.code.value.trim()) { setError(join, new Error('Enter the team code you were given.')); return join.code.focus(); }
    busy(join.querySelector('button[type=submit]'), async () => {
      try { const r = await api('POST', '/circles/join', { code: join.code.value.trim(), visibility: join.vis.value }); toast('You joined the circle'); go(`/circle/${r.slug}`); }
      catch (err) { setError(join, err); }
    });
  });
  const mk = document.getElementById('make');
  mk.addEventListener('submit', (e) => {
    e.preventDefault();
    if (!mk.cname) return;
    if (!mk.cname.value.trim()) { setError(mk, new Error('Give the circle a name.')); return mk.cname.focus(); }
    busy(mk.querySelector('button[type=submit]'), async () => {
      try { const r = await api('POST', '/circles', { name: mk.cname.value.trim(), type: mk.ctype.value }); toast('Circle created'); go(`/circle/${r.slug}`); }
      catch (err) { setError(mk, err); }
    });
  });
}

export async function circle(slug) {
  const sample = slug === 'sample';
  if (!sample && !token()) return go('/start', true);
  const c = sample ? SAMPLE_CIRCLE : await api('GET', `/circles/${slug}`);
  const cfg = state.cfg;
  const out = [];
  if (c.sample) out.push(`<div class="sample-bar"><p><strong>This is a sample team map</strong> with made-up people.</p><a class="btn" href="${BASE}/${token() ? 'circles' : 'start'}">Map my own circle</a></div>`);
  out.push(`<h1>${esc(c.name)}</h1><div class="meta"><span class="pill">${esc(c.type)}</span><span>${c.members} member${c.members === 1 ? '' : 's'}</span>${c.completed != null ? `<span>${c.completed} with a Standard or Deep result</span>` : ''}</div>`);
  if (c.isOwner) {
    const msg = `Join "${c.name}" on FlowCircuit. Take the assessment at ${location.origin}${BASE}/start, then open Circles and enter the code ${c.join_code}.`;
    out.push(`<div class="panel flat noprint"><p class="label">Team code</p><p class="code-big">${esc(c.join_code)}</p>
      <details class="disclose"><summary>Invite message you can edit</summary><div class="in"><label for="joinmsg" class="sr">Invite message</label><textarea id="joinmsg">${esc(msg)}</textarea></div></details>
      <div class="row"><button type="button" class="btn small" data-act="copyjoin">Copy invite</button><button type="button" class="btn small ghost" data-act="copycode">Copy code</button><a class="btn small quiet" href="${BASE}/circle/${esc(slug)}/org">Organization view</a></div></div>`);
  }
  if (c.locked) {
    out.push(`<div class="note warn"><p>${c.locked === 'trial_ended' ? "This circle's free 30 days have ended, so the map has stopped updating." : 'The map turns on when the circle owner starts the free trial.'}</p></div>`);
  } else {
    // Team circuit map
    const members = {};
    if (c.people) for (const r of ROLE_ORDER) members[r] = c.people.filter((p) => ['Strong', 'Signature'].includes(p.bands[r])).map((p) => initials(p.name));
    const thin = ROLE_ORDER.filter((r) => c.map?.[r]?.reading === 'Thin'), miss = ROLE_ORDER.filter((r) => ['Missing', 'Borrowed'].includes(c.map?.[r]?.reading));
    const verdict = c.mapMode === 'locked' ? 'The map is almost ready.'
      : miss.length ? `This circle runs short on ${listJoin(miss.map(label))}.`
        : thin.length === 1 ? `${label(thin[0])} rests on one person.` : thin.length ? `${listJoin(thin.map(label))} each rest on one person.` : 'Every function is covered.';
    const weakest = Object.entries(c.handoffs || {}).filter(([, h]) => !h.hidden).sort((a, b) => a[1].mean - b[1].mean)[0];
    const BL = { Dormant: 0.7, Available: 2.2, Reliable: 3.5, Strong: 4.5, Signature: 5.6 };
    const openEdges = c.map ? Object.fromEntries(ROLE_ORDER.map((r) => [r, ['Missing', 'Borrowed'].includes(c.map[r].reading)])) : {};
    const heroArt = c.mapMode === 'locked' ? shape({ levels: { spark: 0, amplifier: 0, filter: 0, ground: 0, conductor: 0 }, ghost: true, title: 'The circle shape appears when enough members join' })
      : c.people ? mold({ members: c.people.map((p) => ({ levels: Object.fromEntries(ROLE_ORDER.map((r) => [r, BL[p.bands[r]] ?? 2])) })), open: openEdges, title: `${c.name}: each member's shape laid over the others` })
        : mold({ members: [{ levels: Object.fromEntries(ROLE_ORDER.map((r) => [r, c.capacity?.[r] ?? 2])) }], open: openEdges, title: `${c.name}: the circle's combined shape` });
    const memberLevels = c.people ? c.people.map((p) => Object.fromEntries(ROLE_ORDER.map((r) => [r, BL[p.bands[r]] ?? 2]))) : c.capacity ? [Object.fromEntries(ROLE_ORDER.map((r) => [r, c.capacity[r] ?? 2]))] : null;
    const TL = memberLevels && c.mapMode !== 'locked' ? teamLight(memberLevels, c.handoffs) : null;
    const lightHero = TL ? `<div class="panel hero-light">
      <h2 class="first">The circle as light</h2>
      <p class="poem">${TL.clarity >= 80 ? 'Every tone is shining, and the light runs close to white.' : TL.missing.length ? `Without ${listJoin(TL.missing.map(label))}, the light runs ${esc(colorName(TL))}.` : TL.flow != null && TL.flow < 0.6 ? 'Every tone is here, but friction clouds the light.' : `The light runs ${esc(colorName(TL))}.`}</p>
      ${lightField({ memberLevels, handoffs: c.handoffs, flicker: c.flicker, title: `${c.name} as light` })}
      <div class="lm-row"><span class="lm-word">${esc(TL.word)}</span>${lightMeter(TL.clarity)}</div>
      <p class="small muted">All colors of light together make white. Each member adds their tones; when every tone is present and handoffs land, the center runs white. A missing tone leaves a color cast, friction shows as haze${c.flicker && !c.flicker.hidden && c.flicker.swing >= 1.5 ? ', and big month-to-month swings in the pulse show as flicker' : ''}. A picture of balance and friction, not a score of anyone's worth.</p>
      ${edition() === 'spectrum' ? `<p class="lineage">Spectrum edition: the tones echo the chakras from body to mind, ${['ground', 'spark', 'conductor', 'amplifier', 'filter'].map((r) => `${label(r)} as ${CHAKRA[r]}`).join(', ')}. A metaphor, borrowed with respect; FlowCircuit measures behavior.</p>` : ''}
    </div>` : '';
    out.push(`<div class="split"><div class="stick">${lightHero}<div class="panel hero-shape">
      ${c.mapMode === 'locked' ? `<h2 class="first">The shape of this circle</h2><p>It appears with ${c.needs.named} members who chose Named, or ${c.needs.aggregate} who chose Named or Counted.</p><p class="num">${c.needs.namedCount} named, ${c.needs.aggCount} counted so far</p>` : ''}
      <div id="mold">${heroArt}</div>
      ${c.mapMode === 'locked' ? '' : `<p class="small muted">${c.people ? 'Each translucent shape is one named member. Where they pile up, the circle is dense; where nobody reaches, it is open.' : 'Members are counted without names, so the circle is drawn as one combined shape.'}</p>`}
    </div>
    <details class="disclose noprint"><summary>Circuit view with handoff wires</summary><div class="in">
      ${c.mapMode === 'locked'
        ? circuit({ mode: 'team', team: null, handoffs: c.handoffs, title: 'Team map, not enough members yet', animate: false })
        : `${circuit({ mode: 'team', team: c.map, members, handoffs: c.handoffs, title: `Team map. ${ROLE_ORDER.map((r) => `${label(r)}: ${c.map[r].reading}`).join('. ')}` })}
           <div class="circuit-legend"><span>Center number: members Strong or above</span><span><span class="lg-line good"></span> Healthy handoff, 4 or more</span><span><span class="lg-line weak"></span> Weak, under 3</span><span><span class="lg-line dash"></span> Fewer than 3 ratings</span></div>`}
    </div></details>
      </div></div><div>
      <h2 class="first">${esc(verdict)}</h2>
      ${c.mapMode === 'locked' ? '' : `<p><a class="btn small quiet" href="${BASE}/circle/${esc(slug)}/report">Open the team report</a></p><p class="muted">Built from ${c.counted} members' Practice levels${c.mapMode === 'aggregate' ? ', with no names shown' : ''}. Bands are provisional.</p>
        <div class="panel"><div class="roles-list">${ROLE_ORDER.map((r) => `<div class="rrow"><div class="rname"><span class="rdot ${r}"></span>${esc(label(r))}</div><div class="rval"><span class="pill">${c.map[r].reading}</span>${c.map[r].crowded ? ' <span class="pill">Crowded</span>' : ''}</div><div class="rnote">${READ[c.map[r].reading]}${c.map[r].crowded ? ' Three or more Signature here, so watch for collisions.' : ''}</div></div>`).join('')}</div></div>`}
      <h2>How work travels</h2>
      <p class="muted">Rated by whoever receives the work, shown by connection and never person to person. Each one needs 3 raters. The wider the water, the better the work arrives.</p>
      <div class="panel">${river({ handoffs: c.handoffs, labels: Object.fromEntries(cfg.handoffs.map((h) => [h.id, h.label])) })}</div>
      <div class="panel"><div class="roles-list">${cfg.handoffs.map((h) => { const x = c.handoffs?.[h.id];
        const ok = x && !x.hidden;
        return `<div class="rrow"><div class="rname">${esc(h.label)}</div><div class="rval">${ok ? `<span class="num">${fmt1(x.mean)}</span> <span class="small muted">of 6</span>` : `<span class="small muted">${x ? x.raters : 0} of 3 raters</span>`}</div><div class="rnote">${esc(h.from)} to ${esc(h.to)}.${ok ? ` Weakest part: ${esc(cfg.handoffItems.find((i) => i.no === x.weakest).text.toLowerCase())}` : ''}</div></div>`; }).join('')}</div>
        ${weakest ? `<p class="small"><strong>Start here:</strong> the ${esc(cfg.handoffs.find((h) => h.id === weakest[0]).label.toLowerCase())} handoff is the weakest link.</p>` : ''}</div>
      </div></div>`);

    if (c.mapMode !== 'locked') {
      out.push(`<h2>Capacity against performance <span class="pill">Research concept</span></h2>
        <p class="muted">Capacity is the strength members bring (the average of the top two Practice levels). Performed is how members rate what the circle actually does.</p>`);
      if (c.performed.hidden) out.push(`<div class="panel flat"><p>This opens when ${cfg.minReviewers} members have rated the circle as a whole. So far: ${c.performed.raters}.</p></div>`);
      else {
        out.push(`<div class="cols2"><div class="panel">${quadrant(c.capacity, c.performed.byRole)}</div><div class="panel"><div class="roles-list">${ROLE_ORDER.map((r) => { const v = c.capacityVsPerformed?.[r];
          return `<div class="rrow"><div class="rname"><span class="rdot ${r}"></span>${esc(label(r))}</div><div class="rval">${v ? `<span class="pill">${v}</span>` : 'n/a'}</div><div class="rnote">Capacity ${fmt1(c.capacity[r])}, performed ${fmt1(c.performed.byRole[r])}. ${v ? CVP[v] : ''}</div></div>`; }).join('')}</div></div></div>`);
      }
      out.push(`<h2>Under pressure</h2>`);
      if (!c.pressure || c.pressure.hidden) out.push(`<div class="panel flat"><p>The team's pressure shift appears when ${cfg.minReviewers} counted members have taken the Deep assessment. So far: ${c.pressure ? c.pressure.n : 0}.</p></div>`);
      else {
        const sh = ROLE_ORDER.map((r) => [r, c.pressure.shift[r]]).sort((a, b) => b[1] - a[1]);
        const up = sh.filter(([, v]) => v >= 0.5), down = sh.filter(([, v]) => v <= -0.5).reverse();
        out.push(`<div class="panel"><p><strong>${up.length ? `${esc(listJoin(up.map(([r]) => label(r))))} ${up.length > 1 ? 'rise' : 'rises'} when the stakes go up` : 'Nothing rises much under pressure'}${down.length ? `, and ${esc(listJoin(down.map(([r]) => label(r))))} ${down.length > 1 ? 'fall' : 'falls'}` : ''}.</strong></p>
          <div class="roles-list">${sh.map(([r, v]) => `<div class="rrow"><div class="rname"><span class="rdot ${r}"></span>${esc(label(r))}</div><div class="rval num">${v > 0 ? '+' : ''}${fmt1(v)}</div></div>`).join('')}</div>
          <p class="small muted">Average change from calm to pressure, from ${c.pressure.n} Deep members.</p></div>`);
      }
      if (typeof c.divergent === 'number') out.push(`<p class="muted">${c.divergent === 0 ? 'Nobody counted here is working far from their instinct.' : `${c.divergent} of ${c.counted} counted members ${c.divergent === 1 ? 'is' : 'are'} working far from their instinct in at least one function. Names are never shown for this.`}</p>`);
      if (c.people) out.push(`<details class="disclose"><summary>Named members and their bands</summary><div class="in"><div class="table-wrap"><table><thead><tr><th scope="col">Name</th>${ROLE_ORDER.map((r) => `<th scope="col">${esc(label(r))}</th>`).join('')}</tr></thead><tbody>${c.people.map((p) => `<tr><th scope="row">${esc(p.name)}</th>${ROLE_ORDER.map((r) => `<td>${esc(p.bands[r])}</td>`).join('')}</tr>`).join('')}</tbody></table></div></div></details>`);
    }

    if (!c.sample) {
      out.push(`<h2>Add your view</h2>
        <details class="disclose"><summary>Rate the circle as a whole, 15 statements</summary><div class="in"><form id="colf" novalidate><p class="muted">In the last 90 days, how often is this true?</p>
          <div id="colitems" class="items">${cfg.collective.map((i) => `<div class="item" data-id="${i.id}"><p class="item-text">${esc(words(c.type, i.text))}</p>${scaleHTML(i.id, undefined, true)}</div>`).join('')}</div>
          <div data-error></div><button class="btn" type="submit">Save my rating</button></form></div></details>
        <details class="disclose"><summary>Rate the handoffs you receive</summary><div class="in"><form id="hof" novalidate><p class="muted">Only rate handoffs where you are the one receiving the work. Skip the rest.</p>
          ${cfg.handoffs.map((h) => `<h3>${esc(h.label)}</h3><div class="hgroup">${cfg.handoffItems.map((it) => `<div class="item" data-id="${h.id}.${it.no}"><p class="item-text">${esc(it.text)}</p>${scaleHTML(`${h.id}.${it.no}`, undefined, true)}</div>`).join('')}</div>`).join('')}
          <div data-error></div><button class="btn" type="submit">Save handoff ratings</button></form></div></details>`);
    }
  }
  if (!c.sample) {
    out.push(`<h2>How you appear</h2><form id="visf" class="panel" novalidate><fieldset class="bare"><legend class="sr">Visibility</legend>${visOptions(c.you.visibility)}</fieldset><div data-error></div>
      <div class="row"><button class="btn" type="submit">Save</button><button type="button" class="btn danger" data-act="leave">Leave this circle</button></div></form>`);
  }
  setView(out.join(''), c.name);

  main.onclick = async (e) => {
    const b = e.target.closest('[data-act]');
    if (!b) return;
    if (b.dataset.act === 'copycode') return copyText(c.join_code, 'Code copied');
    if (b.dataset.act === 'copyjoin') return copyText(main.querySelector('#joinmsg').value, 'Invite copied');
    if (b.dataset.act === 'leave') {
      if (b.dataset.armed !== '1') { b.dataset.armed = '1'; b.textContent = 'Tap again to leave'; return; }
      try { await api('DELETE', `/circles/${slug}/membership`); toast('You left the circle'); go('/circles'); } catch (err) { setError(b.closest('form'), err); }
    }
  };
  const visf = main.querySelector('#visf');
  visf?.addEventListener('submit', (e) => {
    e.preventDefault();
    busy(visf.querySelector('button[type=submit]'), async () => {
      try { await api('PUT', `/circles/${slug}/visibility`, { visibility: visf.vis.value }); toast('Saved'); circle(slug); } catch (err) { setError(visf, err); }
    });
  });
  const colf = main.querySelector('#colf');
  if (colf) {
    const ans = {}, box = colf.querySelector('#colitems');
    wireScales(box, ans, (n, v, item) => advance(box, ans, item));
    colf.addEventListener('submit', (e) => {
      e.preventDefault();
      const open = cfg.collective.filter((i) => !(i.id in ans)).length;
      if (open) return setError(colf, new Error(`${open} left. Answer each one, or choose "I have not seen this".`));
      busy(colf.querySelector('button[type=submit]'), async () => {
        try { await api('POST', `/circles/${slug}/collective`, { answers: ans }); toast('Rating saved'); circle(slug); } catch (err) { setError(colf, err); }
      });
    });
  }
  const hof = main.querySelector('#hof');
  if (hof) {
    const ans = {};
    wireScales(hof, ans);
    hof.addEventListener('submit', (e) => {
      e.preventDefault();
      const ratings = {};
      for (const [k, v] of Object.entries(ans)) { const [f, no] = k.split('.'); (ratings[f] ||= {})[no] = v; }
      if (!Object.keys(ratings).length) return setError(hof, new Error('Rate at least one handoff, or close this section.'));
      busy(hof.querySelector('button[type=submit]'), async () => {
        try { await api('POST', `/circles/${slug}/handoff`, { ratings }); toast('Handoff ratings saved'); circle(slug); } catch (err) { setError(hof, err); }
      });
    });
  }
}

export async function orgView(slug) {
  if (!token()) return go('/start', true);
  const d = await api('GET', `/circles/${slug}/org`);
  setView(`<h1>Organization view</h1><p class="lead">Circles only, never people. A circle appears only when ${state.cfg.teamMinAggregate} or more members agreed to be counted.</p>
    <div class="cols2">${d.circles.map((c) => `<div class="panel"><h2 class="first">${esc(c.name)}</h2><p class="small muted">${esc(c.type)}</p>${c.displayed
      ? `${circuit({ mode: 'team', team: c.map, title: `${c.name} team map`, animate: false })}<p class="small muted">${c.counted} members counted.</p>`
      : `<p class="muted">${esc(c.reason)}</p>`}</div>`).join('')}</div>
    <p><a class="btn ghost" href="${BASE}/circle/${esc(slug)}">Back to the circle</a></p>`, 'Organization view');
}
