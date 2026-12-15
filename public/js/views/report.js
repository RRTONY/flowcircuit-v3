// Printable reports: the personal report and the team report. Letter size, one idea per page.
// On screen they show as sheets; "Save as PDF" uses the browser's print dialog.
import { BASE, main, state, api, token, esc, fmt1, pct, label, listJoin, date, ROLE_ORDER, edition } from '../core.js';
import { shape, mold, pair, river, path, seats, mirror, glyph, nickname, poem, META, orb, signature, colorName, tuning, instinctTones, CHAKRA, lightField, lightMeter, teamLight } from '../art.js';
import { setView, go } from '../main.js';
import { SAMPLE_ME, SAMPLE_CIRCLE } from '../demo.js';
import qrcode from '../vendor/qrcode.js';

const STATUS = 'Research instrument. Development use only. Not a hiring, firing or promotion tool.';
const rank = (obj) => [...ROLE_ORDER].sort((a, b) => (obj[b] ?? -1) - (obj[a] ?? -1));

// QR code as one SVG path (attributes only, no inline style, so it passes the CSP).
export function qrSvg(text, size = 132) {
  const q = qrcode(0, 'M'); q.addData(text); q.make();
  const n = q.getModuleCount(), quiet = 2, total = n + quiet * 2;
  let d = '';
  for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) if (q.isDark(r, c)) d += `M${c + quiet} ${r + quiet}h1v1h-1z`;
  return `<svg class="qr" viewBox="0 0 ${total} ${total}" width="${size}" height="${size}" role="img" aria-label="QR code for ${esc(text)}" shape-rendering="crispEdges"><rect width="${total}" height="${total}" class="qr-bg"/><path d="${d}" class="qr-fg"/></svg>`;
}

const mark = '<svg class="rp-mark" viewBox="0 0 40 40" aria-hidden="true"><path class="brand-wire" d="M10 10H30V30H10Z"/><path class="brand-wire" d="M10 10L20 20L30 10M10 30L20 20L30 30"/><circle cx="10" cy="10" r="4.5" class="f-spark"/><circle cx="30" cy="10" r="4.5" class="f-amplifier"/><circle cx="30" cy="30" r="4.5" class="f-filter"/><circle cx="10" cy="30" r="4.5" class="f-ground"/><circle cx="20" cy="20" r="5" class="f-conductor"/></svg>';

function sheets(pages, who, kind) {
  const n = pages.length;
  return pages.map((p, i) => `<article class="sheet" aria-label="Page ${i + 1} of ${n}">
    <header class="rp-head">${mark}<span class="rp-brand">FlowCircuit</span><span class="rp-who">${esc(kind)} for ${esc(who)}</span></header>
    <div class="rp-body">${p}</div>
    <footer class="rp-foot"><span>${STATUS}</span><span>Page ${i + 1} of ${n}</span></footer></article>`).join('');
}
function toolbar(back, title) {
  return `<div class="rp-bar noprint"><a class="btn small quiet" href="${BASE}${back}">Back</a><p class="rp-bar-t">${esc(title)}</p><button type="button" class="btn small" data-act="print">Save as PDF</button></div>
    <p class="small muted noprint rp-tip">In the print dialog, choose "Save as PDF". Letter size, no margins needed.</p>`;
}

// ---------------- Shared story pieces ----------------
const BODY_LIST = 'Ground as Root, Spark as Sacral, Conductor as Heart, Amplifier as Throat and Filter as Third eye';
const chapter = (n, title, kicker) => `<div class="ch"><span class="ch-num" aria-hidden="true">${n}</span><h1 class="ch-t">${esc(title)}</h1>${kicker ? `<p class="ch-k">${esc(kicker)}</p>` : ''}</div>`;
const BAND_LEVEL = { Dormant: 0.7, Available: 2.2, Reliable: 3.5, Strong: 4.5, Signature: 5.6 };
const first = (name) => name.split(/\s+/)[0];
const initials = (name) => name.split(/\s+/).map((w) => w[0]).join('').slice(0, 2).toUpperCase();
const glyphLegend = () => `<p class="glyph-legend">${ROLE_ORDER.map((r) => `<span><svg class="art" viewBox="-16 -16 32 32" aria-hidden="true">${glyph(r, 0, 0, 12)}</svg>${esc(label(r))}</span>`).join('')}</p>`;
const legend = (others) => `<p class="legend-row"><span><span class="lg-blob"></span>Your shape: how often each function shows up</span>${others ? '<span><span class="lg-dots"></span>How others see you</span>' : ''}</p>`;

// ---------------- Personal report ----------------
export async function personalReport({ sample = false } = {}) {
  if (!sample && !token()) return go('/start', true);
  const d = sample ? SAMPLE_ME : await api('GET', '/me');
  if (!d.assessment) return go('/me', true);
  const cfg = state.cfg, P = d.person, as = d.assessment, nm = first(P.name);
  const inst = Object.fromEntries(ROLE_ORDER.map((r) => [r, d.instinct?.[r]?.share ?? null]));
  const prac = d.practice ? Object.fromEntries(ROLE_ORDER.map((r) => [r, d.practice[r].level])) : null;
  // With instinct only, shares (which add to 100) are drawn on the same 0 to 6 scale: 40 percent fills the shape.
  const self = prac || Object.fromEntries(ROLE_ORDER.map((r) => [r, Math.min(6, ((inst[r] ?? 0) / 40) * 6)]));
  const seen = d.seen?.ready ? Object.fromEntries(ROLE_ORDER.map((r) => [r, d.seen.overall[r].hidden ? null : d.seen.overall[r].level])) : null;
  const lead = rank(prac || inst).slice(0, 2);
  const link = d.link ? (sample ? 'https://tonygreenberg.com/flow-circuit/360/your-link' : `${location.origin}${BASE}/360/${d.link.token}`) : null;
  const gaps = d.seen?.ready ? d.gaps.practiceVsSeen : [];
  const ed = edition(P), tone = prac || instinctTones(inst), tune = tuning(tone, inst);
  const pages = [];

  // Cover: the shape
  pages.push(`<p class="rp-kind">Personal report, ${esc(date(as.created))}</p>
    <h1 class="cover-name">${esc(P.name)}</h1>
    <p><span class="cover-nick"><span class="dot2"></span>${esc(nickname(lead[0], lead[1]))}</span></p>
    <p class="big-line">${esc(poem(lead[0], lead[1]))}</p>
    <div class="sig-row">${orb(tone, 52, `Signature color: ${colorName(signature(tone))}`)}<p><span class="sig-k">Your color</span><span class="sig-v">${esc(colorName(signature(tone)))}</span></p><p><span class="sig-k">Your tuning</span><span class="sig-v">${esc(tune.overall)}</span></p>${ed === 'spectrum' ? '<p><span class="sig-k">Edition</span><span class="sig-v">Spectrum</span></p>' : ''}</div>
    <figure class="art-hero">${shape({ levels: self, labelsAt: ed === 'spectrum' ? CHAKRA : tune.state, title: `${P.name}'s energy shape` })}</figure>
    <p class="whisper">This is not a type. It is the shape your energy took over the last 90 days: the further a point reaches, the more often that function shows up in your work. Your color is your tones mixed as light. Shapes change, and that is the point. ${as.depth === 'quick' ? 'This first read is drawn from your 12 choices; Standard sharpens it.' : ''}</p>`);

  // Chapter 1: seen through others
  {
    const biggest = [...gaps].filter((g) => g.label === 'hidden' || g.label === 'unlanded').sort((a, b) => Math.abs(b.diff) - Math.abs(a.diff))[0];
    const line = !seen ? `Three people will finish this picture. Until then, the dotted outline is a promise.`
      : biggest ? (biggest.label === 'hidden' ? `Others see more ${label(biggest.role)} in you than you see in yourself.` : `You give more ${label(biggest.role)} than people around you notice.`)
        : 'The people around you see the shape you see.';
    const call = gaps.slice(0, 3).map((g) => `<div class="callout ${g.role}"><h3>${esc(label(g.role))}: ${g.label === 'hidden' ? 'a hidden strength' : g.label === 'unlanded' ? 'not landing yet' : g.label === 'tentative' ? 'a possible gap' : 'seen differently'}</h3><p>${g.label === 'mixed' ? 'People who know you in different places see different things here.' : `You ${fmt1(g.practice)}, others ${fmt1(g.seen)}.`}</p></div>`).join('');
    pages.push(`${chapter(1, 'Seen through others', seen ? `${d.seen.total} people answered` : 'Waiting for three answers')}
      <p class="big-line">${esc(line)}</p>
      <figure class="art-mid">${shape({ levels: d.matched || self, others: seen, ghost: !seen, title: 'Your shape and how others see it' })}</figure>
      ${legend(!!seen)}${call ? `<div class="callouts">${call}</div>` : ''}`);
  }

  // Chapter 2: where the light gets in (gaps), at most 3 per page
  const lights = gaps.map((g) => { const lab = g.label || 'mixed', a = cfg.gapActions[lab === 'tentative' ? (g.diff > 0 ? 'hidden' : 'unlanded') : lab][g.role];
    return `<div class="light">${mirror(g.role, g.practice ?? 0, g.seen ?? 0)}<div><h3>${esc(label(g.role))}: ${lab === 'hidden' ? 'others see more than you count' : lab === 'unlanded' ? 'your effort is not landing yet' : lab === 'tentative' ? 'worth a question, not yet a finding' : 'people see it differently'}</h3>
      <div class="act2"><div><b>Ask someone you trust</b>${esc(a.ask)}</div><div><b>Try for two weeks</b>${esc(a.try)}</div></div></div></div>`; });
  if (!seen) {
    const top = rank(inst).slice(0, 2);
    [cfg.gapActions.hidden[top[0]].ask, cfg.gapActions.hidden[top[1]].ask, cfg.gapActions.mixed[top[0]].ask].forEach((q, i) => {
      const r = i === 1 ? top[1] : top[0];
      lights.push(`<div class="light"><svg class="art" viewBox="-30 -30 60 60" aria-hidden="true">${glyph(r, 0, 0, 22)}</svg><div><h3>Ask this week</h3><p>${esc(q)}</p></div></div>`);
    });
  }
  const grain = (d.gaps?.instinctVsPractice || []).map((x) => `${label(x.role)} is number ${x.instinctRank} by instinct and number ${x.practiceRank} in your days. ${x.direction === 'less_in_practice' ? 'Your work may be keeping you from it.' : 'Your work asks for more of it than you would choose.'}`);
  const lightGroups = []; for (let i = 0; i < lights.length; i += 3) lightGroups.push(lights.slice(i, i + 3));
  if (!lightGroups.length) lightGroups.push([]);
  lightGroups.forEach((g, i) => pages.push(`${i ? `<h1 class="ch-t">Where the light gets in, continued</h1>` : chapter(2, 'Where the light gets in', 'Gaps are openings, not faults')}
    ${i ? '' : `<p class="big-line">${seen ? (gaps.length ? 'Pick one opening. Ask one question. Try one thing for two weeks.' : 'No gaps of a point or more. Keep asking; shapes drift.') : 'Before anyone answers, these three questions start the conversation.'}</p>`}
    ${g.join('')}${i === lightGroups.length - 1 && grain.length && (g.length <= 2 || grain.length <= 2) ? `<h2>Off your grain</h2>${grain.map((t) => `<p>${esc(t)}</p>`).join('')}` : ''}`));
  if (grain.length > 2 && lightGroups[lightGroups.length - 1].length > 2) pages.push(`<h1 class="ch-t">Off your grain</h1><p class="big-line">Where your days pull you away from what you reach for.</p>${grain.map((t) => `<p>${esc(t)}</p>`).join('')}`);

  // Chapter 3: ask for the mirror
  const answered = d.counter?.answered ?? 0;
  pages.push(`${chapter(3, 'Ask for the mirror', 'Fifteen statements, five minutes, no account')}
    <p class="big-line">Sending the link says "I want to know." That is a leadership act.</p>
    <div class="mirrorframe">${link ? qrSvg(link) : '<div class="qr-empty">Create your 360 link on your results page, then print again.</div>'}
      <div><p class="label">Scan or type</p><p class="rp-link">${esc(link || 'Not created yet')}</p>
      <p class="rp-count"><span class="num">${answered}</span> ${answered === 1 ? 'person has' : 'people have'} answered. ${answered >= 3 ? 'Your picture is complete; more answers sharpen it.' : 'Your picture completes at 3.'}</p></div></div>
    <div class="twoup"><figure>${seats(['Under pressure', 'Every day', 'Another team', 'Above you', 'Reports to you'])}<figcaption>Five seats at your table</figcaption></figure>
      <div><ol class="rp-steps"><li><span><strong>Fill the seats.</strong> Write a name by each one.</span></li><li><span><strong>Send the link</strong> to 3 to 5 of them.</span></li><li><span><strong>Watch your shape</strong> complete at 3 answers.</span></li><li><span><strong>Talk about one opening</strong> with someone you trust.</span></li></ol>
      <p class="whisper">They read: "You are not grading ${esc(nm)}. You are telling ${esc(nm)} what you see." Answers are grouped, never shown one by one.</p></div></div>`);

  // Chapter 4: under pressure (Deep only)
  if (d.context) {
    const calm = Object.fromEntries(ROLE_ORDER.map((r) => [r, d.context.grid[r].calm ?? 0]));
    const press = Object.fromEntries(ROLE_ORDER.map((r) => [r, d.context.grid[r].pressure ?? 0]));
    const r1 = d.context.rises[0], f1 = d.context.falls[0];
    pages.push(`${chapter(4, 'Under pressure', 'How your shape changes when the stakes go up')}
      <p class="big-line">${esc(listJoin([r1 && `${label(r1.role)} swells`, f1 && `${label(f1.role)} pulls in`].filter(Boolean)) || 'Your shape holds steady')} when it matters most.</p>
      <div class="twoup"><figure>${shape({ levels: calm, R: 120, pad: 44, names: 'glyph', title: 'Your shape in calm times' })}<figcaption>In calm times</figcaption></figure><figure>${shape({ levels: press, R: 120, pad: 44, names: 'glyph', title: 'Your shape under pressure' })}<figcaption>Under pressure</figcaption></figure></div>
      ${glyphLegend()}<p class="whisper">Neither shape is better. Knowing which one shows up under pressure helps the people around you plan for it.</p>`);
  }

  // Chapter 5: the next 30 days
  const quotes = (d.notes || []).slice(0, 2).map((n) => `<div class="quoteblob">"${esc(n.note)}"<small>${n.signed ? `Signed by ${esc(n.signed)}` : 'Unsigned'}</small></div>`).join('');
  pages.push(`${chapter(d.context ? 5 : 4, 'The next 30 days', 'A path, not a program')}
    ${quotes ? `<p class="label">What people said you bring</p>${quotes}` : ''}
    ${path([
      { t: 'Pick one opening', d: 'From chapter 2. Just one.' },
      { t: 'Have one conversation', d: 'Ask its question of someone you trust.' },
      { t: 'Run the two week experiment', d: 'Small enough to start tomorrow.' },
      { t: `Redraw your shape around ${date(as.retake_due)}`, d: 'Retake and compare with this report.' },
    ])}`);

  // Appendix: the numbers behind the pictures
  pages.push(`<h1 class="ch-t">The numbers behind the pictures</h1><p class="whisper">For anyone who wants the arithmetic. Bands are provisional design choices, not norms.</p>
    <table class="rp-table appendix"><thead><tr><th scope="col">Function</th><th scope="col">Instinct share</th><th scope="col">Practice, 0 to 6</th><th scope="col">Seen, 0 to 6</th></tr></thead><tbody>
    ${ROLE_ORDER.map((r) => `<tr><th scope="row"><span class="rname"><span class="rdot ${r}"></span>${esc(label(r))}</span><span class="rp-does">${esc(META[r].noun)}</span></th><td class="num">${inst[r] == null ? 'n/a' : pct(inst[r])}</td><td>${prac ? `<span class="num">${fmt1(prac[r])}</span> <span class="pill">${esc(d.practice[r].band)}</span>` : 'Standard needed'}</td><td>${seen ? (seen[r] == null ? 'Fewer than 3' : `<span class="num">${fmt1(seen[r])}</span> <span class="pill">${esc(d.seen.overall[r].band)}</span>`) : 'Not yet'}</td></tr>`).join('')}</tbody></table>
    <h2>How the shape is drawn</h2><p class="small">Each point of the shape sits on one function's line. Its distance from the center is how often that function shows up: 0 near the middle, 6 at the outer ring. Instinct comes from 12 forced choices (2 points for a first choice, 1 for a second). Practice is the average of 6 statements per function. Seen is the average of reviewers' ratings on 15 statements; "I have not seen this" is left out, never counted as zero, and nothing appears until 3 people have rated it.</p>
    <h2>How sure we are</h2><p class="small">Three reviewers protect anonymity but give an early read (reliability about .64; five reach about .75, per Conway and Huffcutt, 1997). A gap is called only when it is 1 point or more and larger than reviewer noise could explain; in testing, this cut noise-driven flags from 30 to 8 percent. Ranges never narrow below the scale's measurement error. Full evidence: the FlowCircuit validation dossier.</p>
    ${ed === 'spectrum' ? `<p class="lineage">Spectrum edition. The tones are colored in the chakra order, ${BODY_LIST}, as a metaphor borrowed with respect from the yogic tradition. FlowCircuit measures what people do, not an energy body.</p>` : ''}
    <div class="rp-legal"><p><strong>${STATUS}</strong> FlowCircuit has not been validated to predict performance. Use this report for your own development and for conversations you choose to have.</p></div>`);

  const title = d.sample ? 'Sample personal report' : 'Your personal report';
  setView(`${toolbar(d.sample ? '/sample' : '/me', title)}<div class="sheets">${sheets(pages, P.name, 'Personal report')}</div>`, title);
  wirePrint();
}

// ---------------- Team report ----------------
export async function teamReport(slug) {
  const sample = slug === 'sample';
  if (!sample && !token()) return go('/start', true);
  const c = sample ? SAMPLE_CIRCLE : await api('GET', `/circles/${slug}`);
  const cfg = state.cfg;
  if (c.locked || c.mapMode === 'locked') {
    return setView(`${toolbar(`/circle/${slug}`, 'Team report')}<div class="narrow"><div class="panel"><p>The team report is ready once the team map opens: ${c.needs ? `${c.needs.named} named members, or ${c.needs.aggregate} counted` : 'the owner needs to start the free trial'}.</p></div></div>`, 'Team report');
  }
  const open = Object.fromEntries(ROLE_ORDER.map((r) => [r, ['Missing', 'Borrowed'].includes(c.map[r].reading)]));
  const strongest = [...ROLE_ORDER].sort((a, b) => c.map[b].strong - c.map[a].strong).slice(0, 2);
  const openRoles = ROLE_ORDER.filter((r) => open[r]), thin = ROLE_ORDER.filter((r) => c.map[r].reading === 'Thin');
  const named = (c.people || []).map((p) => ({ name: p.name, initials: initials(p.name), levels: Object.fromEntries(ROLE_ORDER.map((r) => [r, BAND_LEVEL[p.bands[r]] ?? 2])) }));
  const capShape = Object.fromEntries(ROLE_ORDER.map((r) => [r, c.capacity?.[r] ?? 2]));
  const hero = named.length ? mold({ members: named, open, title: `${c.name}: ${named.length} shapes laid over each other` })
    : mold({ members: [{ levels: capShape }], open, title: `${c.name}: the circle's combined shape` });
  const pages = [];
  const ed = edition();
  const verbs = strongest.map((r) => META[r].verb);

  pages.push(`<div class="team-cover"><p class="rp-kind">Team report, ${esc(c.type.toLowerCase())}</p>
    <h1 class="cover-name">${esc(c.name)}</h1>
    <p class="big-line">Together you ${esc(verbs[0])} and ${esc(verbs[1])}.${openRoles.length ? ` The ${esc(listJoin(openRoles.map(label)))} edge${openRoles.length > 1 ? 's are' : ' is'} open.` : ''}</p>
    <figure class="art-hero">${hero}</figure>
    <p class="whisper">${named.length ? `Each translucent shape is one named member. Where shapes pile up, the circle is dense; where nobody reaches, it is open.` : `${c.counted} members are counted without names, so the circle is drawn as one combined shape.`} Drawn from ${c.counted} members' answers about the last 90 days.</p></div>`);

  // Chapter 1: the circle as light. All colors of light add up to white: balance and low friction run white.
  {
    const memberLevels = named.length ? named.map((m) => m.levels) : [capShape];
    const TL = teamLight(memberLevels, c.handoffs);
    const flick = c.flicker && !c.flicker.hidden && c.flicker.swing >= 1.5;
    const line = TL.clarity >= 80 ? 'Every tone is shining. The light runs close to white.'
      : TL.missing.length ? `Without ${listJoin(TL.missing.map(label))}, the light runs ${colorName(TL)}.`
        : TL.flow != null && TL.flow < 0.6 ? 'Every tone is here, but friction clouds the light.' : `The light runs ${colorName(TL)}.`;
    pages.push(`${chapter(1, 'The circle as light', 'All colors of light together make white')}
      <p class="big-line">${esc(line)}</p>
      <figure class="art-light">${lightField({ memberLevels, handoffs: c.handoffs, flicker: c.flicker, title: `${c.name} as light` })}</figure>
      <div class="lm-row"><span class="lm-word">${esc(TL.word)}</span>${lightMeter(TL.clarity)}</div>
      <div class="callouts">
        <div class="callout conductor"><h3>White means flow</h3><p>When every tone is present and work arrives whole, the light runs white: everyone at their best, with little friction.</p></div>
        <div class="callout spark"><h3>A cast means a missing tone</h3><p>${TL.missing.length ? `Here the missing ${listJoin(TL.missing.map(label))} leaves the light ${esc(colorName(TL))}.` : 'No tone is missing here.'}</p></div>
        <div class="callout filter"><h3>${flick ? 'Flicker means swings' : 'Haze means friction'}</h3><p>${flick ? `Members' monthly pulses swing hard, about ${fmt1(c.flicker.swing)} points: the panic and elation cycle. Steady light comes from steady weeks.` : 'Weak handoffs blur the light. Clean handoffs sharpen it.'}</p></div>
      </div>
      <p class="whisper">A picture of balance and friction, not a score of anyone's worth.${ed === 'spectrum' ? ` Spectrum edition: ${BODY_LIST}.` : ''}</p>`);
  }

  // Chapter 2: who completes whom (named) or dense and open (counted)
  if (named.length >= 2) {
    const pairs = [];
    for (let i = 0; i < named.length; i++) for (let j = i + 1; j < named.length; j++) {
      const A = named[i], B = named[j];
      const aGives = ROLE_ORDER.filter((r) => A.levels[r] >= 4.5 && B.levels[r] <= 3.5), bGives = ROLE_ORDER.filter((r) => B.levels[r] >= 4.5 && A.levels[r] <= 3.5);
      if (aGives.length && bGives.length) pairs.push({ A, B, aGives, bGives, score: aGives.length + bGives.length });
    }
    pairs.sort((x, y) => y.score - x.score);
    pages.push(`${chapter(2, 'Who completes whom', 'Pairs whose shapes fill each other in')}
      <p class="big-line">${pairs.length ? 'Some of the best partnerships here are between people who look least alike.' : 'Shapes here are similar, so the circle is strong where it is strong and open where it is open.'}</p>
      ${pairs.length ? `<div class="pairs">${pairs.slice(0, 3).map((p) => pair(p.A, p.B, `${first(p.A.name)}'s ${label(p.aGives[0])} meets ${first(p.B.name)}'s ${label(p.bGives[0])}.`)).join('')}</div>` : ''}
      <h2>Where the circle is open</h2><div class="callouts">${(openRoles.length ? openRoles : thin).slice(0, 3).map((r) => `<div class="callout ${r}"><h3>${esc(label(r))}</h3><p>${c.map[r].reading === 'Thin' ? 'One person carries it. If they are away, it stops.' : c.map[r].reading === 'Missing' ? 'Nobody reaches this edge yet. Partner, hire or redesign.' : 'Someone carries it outside their strength. Check for strain.'}</p></div>`).join('') || '<p>No open edges.</p>'}</div>`);
  } else {
    pages.push(`${chapter(2, 'Dense and open', 'Where the circle is thick, and where it thins out')}
      <p class="big-line">${openRoles.length ? `${listJoin(openRoles.map(label))} ${openRoles.length > 1 ? 'are' : 'is'} where the circle runs thin.` : 'Every edge has someone strong on it.'}</p>
      <figure class="art-mid">${shape({ levels: capShape, others: c.performed?.byRole && !c.performed.hidden ? c.performed.byRole : null, title: 'What the circle brings, and what it does' })}</figure>
      <p class="legend-row"><span><span class="lg-blob"></span>What members bring</span>${c.performed && !c.performed.hidden ? '<span><span class="lg-dots"></span>What the circle actually does</span>' : ''}</p>`);
  }

  // Chapter 2: how work travels
  const shown = Object.entries(c.handoffs || {}).filter(([, h]) => !h.hidden).sort((a, b) => a[1].mean - b[1].mean);
  const weakest = shown[0], hl = Object.fromEntries(cfg.handoffs.map((h) => [h.id, h.label]));
  pages.push(`${chapter(3, 'How work travels', 'Rated by whoever receives the work')}
    <p class="big-line">${weakest ? `Work runs narrow at ${hl[weakest[0]].toLowerCase()}. Start there.` : 'The river is still being mapped: each handoff needs 3 ratings.'}</p>
    <figure class="art-wide">${river({ handoffs: c.handoffs, labels: hl })}</figure>
    <p class="whisper">The wider the water, the better the work arrives: whole, with its reason, with its energy and with a clear ask. Rapids mark where it arrives broken.</p>
    <div class="hcards">${cfg.handoffs.map((h) => { const x = c.handoffs?.[h.id], ok = x && !x.hidden;
      const flow = !ok ? `Waiting: ${x ? x.raters : 0} of 3 ratings` : x.mean >= 4 ? 'Flows freely' : x.mean >= 3 ? 'Flows, with eddies' : 'Narrow, with rapids';
      return `<div class="hcard ${ok && x.mean < 3 ? 'weak' : ''}"><h3>${esc(h.label)}</h3><p class="flow">${flow}</p><p>${ok ? `Weakest part: ${esc(cfg.handoffItems.find((i) => i.no === x.weakest).text.toLowerCase())}` : `${esc(h.from)} to ${esc(h.to)}. Ask whoever receives this work to rate it.`}</p></div>`; }).join('')}</div>`);

  // Chapter 3: the room and the work
  const cvp = c.capacityVsPerformed || {};
  const sup = ROLE_ORDER.filter((r) => cvp[r] === 'Suppressed'), bor = ROLE_ORDER.filter((r) => cvp[r] === 'Borrowed');
  const press = c.pressure && !c.pressure.hidden ? Object.fromEntries(ROLE_ORDER.map((r) => [r, Math.max(0, Math.min(6, capShape[r] + c.pressure.shift[r]))])) : null;
  pages.push(`${chapter(4, 'The room and the work', 'A research concept, not a validated measure')}
    <p class="big-line">${sup.length ? `The ${listJoin(sup.map(label))} strength is in the room, but not yet in the work.` : bor.length ? `${listJoin(bor.map(label))} shows up more than the room's strength suggests. Someone may be stretched.` : 'What the room brings is what the work shows.'}</p>
    <div class="twoup"><figure>${shape({ levels: capShape, others: c.performed && !c.performed.hidden ? c.performed.byRole : null, R: 105, pad: 40, names: 'glyph', title: 'What members bring, and what the circle does' })}<figcaption>Brings, and does</figcaption></figure>
    ${press ? `<figure>${shape({ levels: press, R: 105, pad: 40, names: 'glyph', title: 'The circle under pressure' })}<figcaption>Under pressure</figcaption></figure>` : `<div class="rp-note"><p>The pressure shape appears when 3 counted members have taken the Deep assessment.</p></div>`}</div>
    ${glyphLegend()}<p class="legend-row"><span><span class="lg-blob"></span>What members bring</span><span><span class="lg-dots"></span>What the circle does</span></p>
    ${Object.keys(cvp).length ? `<div class="hcards">${ROLE_ORDER.filter((r) => cvp[r] && cvp[r] !== 'Healthy').sort((a, b) => ['Missing', 'Suppressed', 'Borrowed'].indexOf(cvp[a]) - ['Missing', 'Suppressed', 'Borrowed'].indexOf(cvp[b])).slice(0, 2).map((r) => `<div class="hcard ${cvp[r] === 'Missing' ? 'weak' : ''}"><h3>${esc(label(r))}: ${cvp[r].toLowerCase()}</h3><p>${{ Suppressed: 'In the room, not in the work. What is getting in the way?', Borrowed: 'Showing up beyond the room\'s strength. Who is carrying it, and for how long?', Missing: 'Neither in the room nor in the work. Partner, hire or redesign.' }[cvp[r]]}</p></div>`).join('')}</div>` : ''}
    ${typeof c.divergent === 'number' ? `<p class="whisper">${c.divergent} of ${c.counted} counted members ${c.divergent === 1 ? 'is' : 'are'} working far from their instinct in at least one function. A count only: names are never shown for this.</p>` : ''}`);

  // Chapter 4: the conversation
  const qs = [];
  for (const r of openRoles) qs.push({ t: `Who could hold the ${label(r)} edge?`, d: 'A partner, a hire, or a change in how work is shared.' });
  for (const r of thin) qs.push({ t: `If our ${label(r)} person were away for two weeks?`, d: 'Name what would stop, then who could step in.' });
  if (weakest) qs.push({ t: `What would make ${hl[weakest[0]].toLowerCase()} arrive whole?`, d: 'With its reason, its energy and a clear ask.' });
  for (const r of sup) qs.push({ t: `What is keeping our ${label(r)} out of the work?`, d: 'The strength is in the room already.' });
  qs.push({ t: 'Which one change would we notice in two weeks?', d: 'Write it below. Revisit it in 14 days.' });
  pages.push(`${chapter(5, 'The conversation', '45 minutes, in order, one agreement')}
    ${path(qs.slice(0, 4).concat(qs.slice(-1)).filter((v, i, a) => a.indexOf(v) === i).slice(0, 5))}
    <p class="label">What we agree to try for two weeks</p><div class="rp-lines"><span></span><span></span></div>`);

  // Appendix
  pages.push(`<h1 class="ch-t">The numbers behind the pictures</h1><p class="whisper">For anyone who wants the arithmetic. Bands are provisional.</p>
    <table class="rp-table appendix"><thead><tr><th scope="col">Function</th><th scope="col">Reading</th><th scope="col">Strong or above</th><th scope="col">Brings</th><th scope="col">Does</th></tr></thead><tbody>
    ${ROLE_ORDER.map((r) => `<tr><th scope="row"><span class="rname"><span class="rdot ${r}"></span>${esc(label(r))}</span></th><td>${c.map[r].reading}${c.map[r].crowded ? ', crowded' : ''}</td><td class="num">${c.map[r].strong}</td><td class="num">${fmt1(c.capacity?.[r])}</td><td class="num">${c.performed && !c.performed.hidden ? fmt1(c.performed.byRole[r]) : 'n/a'}</td></tr>`).join('')}</tbody></table>
    <table class="rp-table appendix"><thead><tr><th scope="col">Handoff</th><th scope="col">Average of 6</th><th scope="col">Raters</th></tr></thead><tbody>
    ${cfg.handoffs.map((h) => { const x = c.handoffs?.[h.id]; return `<tr><th scope="row">${esc(h.label)}</th><td class="num">${x && !x.hidden ? fmt1(x.mean) : 'n/a'}</td><td class="num">${x ? x.raters : 0}</td></tr>`; }).join('')}</tbody></table>
    <h2>Privacy in this report</h2><p class="small">Only members who chose Named or Counted are included. In counted mode, no names or individual shapes appear. Named members' shapes are drawn from their bands. Handoffs are shown by connection, never person to person, and only with 3 or more raters.</p>
    <h2>How sure we are</h2><p class="small">Self-ratings run high, so with fixed cuts most teams look covered; read Covered as probably covered and check it against how others see the team. Once 300 people have results, Strong means the top 30 percent for that function. Handoff health draws on team process research (Marks, Mathieu and Zaccaro, 2001; LePine and colleagues, 2008), where process quality relates to team effectiveness at about .30. FlowCircuit has not yet tested that link on its own data.</p>
    <div class="rp-legal"><p><strong>${STATUS}</strong></p></div>`);

  setView(`${toolbar(sample ? '/circle/sample' : `/circle/${slug}`, c.sample ? 'Sample team report' : 'Team report')}<div class="sheets">${sheets(pages, c.name, 'Team report')}</div>`, 'Team report');
  wirePrint();
}

function wirePrint() {
  main.onclick = (e) => { if (e.target.closest('[data-act="print"]')) window.print(); };
}
