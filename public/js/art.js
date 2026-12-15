// Imagery for FlowCircuit: shapes, not tables.
// A person's five functions become one organic shape. Others' view is a second outline.
// A team is many shapes laid over each other: where they overlap, the circle is dense; where nobody reaches, it is open.
// Work moves between functions like a river. All SVG, classes and attributes only (the CSP forbids inline style).
import { esc, label, ROLE_ORDER } from './core.js';

let uid = 0;
const ANG = Object.fromEntries(ROLE_ORDER.map((r, i) => [r, (-90 + i * 72) * (Math.PI / 180)]));
export const META = {
  spark: { verb: 'light the match', noun: 'the spark of a new idea' },
  amplifier: { verb: 'carry the story', noun: 'the voice that makes people lean in' },
  filter: { verb: 'test the bridge', noun: 'the question that finds the crack' },
  ground: { verb: 'lay the stones', noun: 'the hands that finish things' },
  conductor: { verb: 'keep the current moving', noun: 'the thread between people' },
};
const NICK = {
  'amplifier|spark': 'The Torchbearer', 'filter|spark': 'The Inventor', 'ground|spark': 'The Maker', 'conductor|spark': 'The Catalyst',
  'amplifier|filter': 'The Editor', 'amplifier|ground': 'The Campaigner', 'amplifier|conductor': 'The Host',
  'filter|ground': 'The Engineer', 'conductor|filter': 'The Navigator', 'conductor|ground': 'The Keeper',
};
export const nickname = (a, b) => NICK[[a, b].sort().join('|')] || 'The Circuit';
export const poem = (a, b) => `You ${META[a].verb} and ${META[b].verb}.`;

// ---- geometry ----
const radius = (lv, R) => R * (0.2 + 0.8 * Math.max(0, Math.min(6, lv ?? 0)) / 6);
function points(levels, cx, cy, R, waist = 0.8) {
  const pts = [];
  ROLE_ORDER.forEach((r, i) => {
    const a = ANG[r], rr = radius(levels[r], R);
    pts.push([cx + rr * Math.cos(a), cy + rr * Math.sin(a)]);
    const n = ROLE_ORDER[(i + 1) % 5], am = a + (36 * Math.PI) / 180;
    const rm = ((radius(levels[r], R) + radius(levels[n], R)) / 2) * waist;
    pts.push([cx + rm * Math.cos(am), cy + rm * Math.sin(am)]);
  });
  return pts;
}
// Closed Catmull-Rom spline through the points, as cubic Beziers: soft, organic edges.
function blobPath(pts) {
  const n = pts.length, P = (i) => pts[(i + n) % n];
  let d = `M${P(0)[0].toFixed(1)} ${P(0)[1].toFixed(1)}`;
  for (let i = 0; i < n; i++) {
    const p0 = P(i - 1), p1 = P(i), p2 = P(i + 1), p3 = P(i + 2);
    const c1 = [p1[0] + (p2[0] - p0[0]) / 6, p1[1] + (p2[1] - p0[1]) / 6];
    const c2 = [p2[0] - (p3[0] - p1[0]) / 6, p2[1] - (p3[1] - p1[1]) / 6];
    d += `C${c1[0].toFixed(1)} ${c1[1].toFixed(1)} ${c2[0].toFixed(1)} ${c2[1].toFixed(1)} ${p2[0].toFixed(1)} ${p2[1].toFixed(1)}`;
  }
  return `${d}Z`;
}
export const shapePath = (levels, cx, cy, R, waist) => blobPath(points(levels, cx, cy, R, waist));

// Role glyphs: a star, waves, a prism, stacked stones, a knot.
export function glyph(role, x, y, s = 14) {
  const k = s / 14;
  const T = (d) => `<path class="gl s-${role}" transform="translate(${x} ${y}) scale(${k})" d="${d}"/>`;
  switch (role) {
    case 'spark': return T('M0-12L3-3 12 0 3 3 0 12-3 3-12 0-3-3Z');
    case 'amplifier': return T('M-10 0a4 4 0 0 1 4-4M-10 0a4 4 0 0 0 4 4M-4-8a11 11 0 0 1 0 16M2-12a17 17 0 0 1 0 24');
    case 'filter': return T('M0-11L11 8H-11ZM-6 2H6M-3-4H3');
    case 'ground': return T('M-11 8H11M-8 2H8M-5-4H5M-2-10H2');
    default: return T('M-7-3a5 5 0 1 0 7 7a5 5 0 1 0 7-7a5 5 0 1 0-7-7a5 5 0 1 0-7 7Z');
  }
}

// Gradient paint: one soft light per function, placed at that function's tip, clipped to the shape.
function paint(id, levels, cx, cy, R, path, opacity = 1) {
  const defs = ROLE_ORDER.map((r) => `<radialGradient id="${id}-${r}"><stop offset="0" class="st-${r}"/><stop offset="1" class="st-${r}" stop-opacity="0"/></radialGradient>`).join('');
  const lights = ROLE_ORDER.map((r) => {
    const rr = radius(levels[r], R), x = cx + rr * Math.cos(ANG[r]), y = cy + rr * Math.sin(ANG[r]);
    return `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${(R * 0.78).toFixed(1)}" fill="url(#${id}-${r})"/>`;
  }).join('');
  const glow = `<radialGradient id="${id}-glow"><stop offset="0" class="st-glow"/><stop offset="1" class="st-glow" stop-opacity="0"/></radialGradient>`;
  return { defs: `${defs}${glow}<clipPath id="${id}-clip"><path d="${path}"/></clipPath>`, body: `<g clip-path="url(#${id}-clip)" opacity="${opacity}"><path d="${path}" class="blob-base"/>${lights}<circle cx="${cx}" cy="${cy}" r="${(R * 0.34).toFixed(1)}" fill="url(#${id}-glow)"/></g>` };
}

/**
 * A person's shape. opts: levels (0 to 6), others (optional, outline), names (text around the edge), size, title, ghost (dotted outline promise)
 */
export function shape({ levels, others = null, names = true, title = 'Energy shape', R = 150, pad = 70, ghost = false, labelsAt = null }) {
  const id = `s${++uid}`, W = (R + pad) * 2, c = W / 2;
  const path = shapePath(levels, c, c, R);
  const p = paint(id, levels, c, c, R, path);
  const axes = ROLE_ORDER.map((r) => `<line class="axis" x1="${c}" y1="${c}" x2="${(c + R * Math.cos(ANG[r])).toFixed(1)}" y2="${(c + R * Math.sin(ANG[r])).toFixed(1)}"/>`).join('');
  const rings = [2, 4, 6].map((lv) => `<circle class="ring" cx="${c}" cy="${c}" r="${radius(lv, R).toFixed(1)}"/>`).join('');
  const oth = others ? `<path class="others" d="${shapePath(Object.fromEntries(ROLE_ORDER.map((r) => [r, others[r] ?? levels[r]])), c, c, R)}"/>` : '';
  const gh = ghost ? `<path class="ghost" d="${shapePath({ spark: 6, amplifier: 6, filter: 6, ground: 6, conductor: 6 }, c, c, R, 0.8)}"/>` : '';
  const lab = names === 'glyph' ? ROLE_ORDER.map((r) => { const rr = R + 24; return glyph(r, c + rr * Math.cos(ANG[r]), c + rr * Math.sin(ANG[r]), 13); }).join('') : names ? ROLE_ORDER.map((r) => {
    const rr = R + 34, x = c + rr * Math.cos(ANG[r]), y = c + rr * Math.sin(ANG[r]);
    const v = labelsAt?.[r];
    return `<g class="tip">${glyph(r, x, y - 12, 11)}<text class="tipname" x="${x.toFixed(1)}" y="${(y + 12).toFixed(1)}">${esc(label(r))}</text>${v ? `<text class="tipsub" x="${x.toFixed(1)}" y="${(y + 27).toFixed(1)}">${esc(v)}</text>` : ''}</g>`;
  }).join('') : '';
  return `<svg class="art shape" viewBox="0 0 ${W} ${W}" role="img" aria-label="${esc(title)}"><title>${esc(title)}</title><defs>${p.defs}</defs>${rings}${axes}${gh}<g class="breathe">${p.body}<path class="blob-edge" d="${path}"/></g>${oth}${lab}</svg>`;
}

/** Many shapes laid over each other: how people mold together. members: [{levels, initials}] */
export function mold({ members, title = 'How the circle molds together', R = 150, pad = 70, open = {} }) {
  const W = (R + pad) * 2, c = W / 2;
  const layers = members.map((m) => {
    const id = `m${++uid}`, path = shapePath(m.levels, c, c, R);
    const p = paint(id, m.levels, c, c, R, path, members.length > 1 ? 0.34 : 0.9);
    return { defs: p.defs, body: `<g class="layer">${p.body}<path class="layer-edge" d="${path}"/></g>` };
  });
  const axes = ROLE_ORDER.map((r) => `<line class="axis" x1="${c}" y1="${c}" x2="${(c + R * Math.cos(ANG[r])).toFixed(1)}" y2="${(c + R * Math.sin(ANG[r])).toFixed(1)}"/>`).join('');
  const rings = [2, 4, 6].map((lv) => `<circle class="ring" cx="${c}" cy="${c}" r="${radius(lv, R).toFixed(1)}"/>`).join('');
  const tips = ROLE_ORDER.map((r) => {
    const rr = R + 34, x = c + rr * Math.cos(ANG[r]), y = c + rr * Math.sin(ANG[r]);
    const ox = c + radius(4.5, R) * Math.cos(ANG[r]), oy = c + radius(4.5, R) * Math.sin(ANG[r]);
    return `${open[r] ? `<circle class="open" cx="${ox.toFixed(1)}" cy="${oy.toFixed(1)}" r="22"/><text class="openlab" x="${ox.toFixed(1)}" y="${(oy + 4).toFixed(1)}">open</text>` : ''}
      <g class="tip">${glyph(r, x, y - 12, 11)}<text class="tipname" x="${x.toFixed(1)}" y="${(y + 12).toFixed(1)}">${esc(label(r))}</text></g>`;
  }).join('');
  return `<svg class="art shape mold" viewBox="0 0 ${W} ${W}" role="img" aria-label="${esc(title)}"><title>${esc(title)}</title><defs>${layers.map((l) => l.defs).join('')}</defs>${rings}${axes}${layers.map((l) => l.body).join('')}${tips}</svg>`;
}

/** Two shapes leaning into each other: who completes whom. */
export function pair(a, b, caption) {
  const R = 92, pad = 24, W = (R + pad) * 2;
  const one = (lv, cx, cls) => { const id = `p${++uid}`, path = shapePath(lv, cx, W / 2, R); const p = paint(id, lv, cx, W / 2, R, path, 0.8); return { defs: p.defs, body: `<g class="${cls}">${p.body}<path class="blob-edge" d="${path}"/></g>` }; };
  const L = one(a.levels, W / 2 + 6, 'pl'), Rr = one(b.levels, W / 2 + 2 * R - 18, 'pr');
  return `<figure class="pair"><svg class="art" viewBox="0 0 ${W + 2 * R - 12} ${W}" role="img" aria-label="${esc(caption)}"><defs>${L.defs}${Rr.defs}</defs>${L.body}${Rr.body}
    <text class="pairname" x="${W / 2 + 6}" y="${W / 2 + 5}">${esc(a.initials)}</text><text class="pairname" x="${W / 2 + 2 * R - 18}" y="${W / 2 + 5}">${esc(b.initials)}</text></svg><figcaption>${esc(caption)}</figcaption></figure>`;
}

/** Work as a river: Spark to Amplifier to Filter to Ground, with the Conductor's bridge above. */
export function river({ handoffs = {}, labels = {} }) {
  const X = { spark: 70, amplifier: 300, filter: 530, ground: 760 }, Y = 200;
  const segs = [['spark', 'amplifier', 'spark_amplifier'], ['amplifier', 'filter', 'amplifier_filter'], ['filter', 'ground', 'filter_ground']];
  const id = `r${++uid}`;
  let defs = '', body = '';
  segs.forEach(([a, b, k], i) => {
    const h = handoffs[k], m = h && !h.hidden ? h.mean : null;
    const w = m == null ? 4 : 8 + m * 6, x1 = X[a] + 34, x2 = X[b] - 34, mid = (x1 + x2) / 2, bend = i % 2 ? 26 : -26;
    defs += `<linearGradient id="${id}-${i}" gradientUnits="userSpaceOnUse" x1="${x1}" y1="0" x2="${x2}" y2="0"><stop offset="0" class="st-${a}"/><stop offset="1" class="st-${b}"/></linearGradient>`;
    const d = `M${x1} ${Y}Q${mid} ${Y + bend} ${x2} ${Y}`;
    body += `<path d="${d}" class="water ${m == null ? 'dry' : ''}" stroke="url(#${id}-${i})" stroke-width="${w.toFixed(1)}"/>`;
    if (m != null) body += `<path d="${d}" class="flowline" stroke-width="${Math.max(2, w / 5).toFixed(1)}"/>`;
    if (m != null && m < 3) for (let k2 = 0; k2 < 4; k2++) { const t = 0.3 + k2 * 0.13, x = x1 + (x2 - x1) * t, y = Y + bend * 4 * t * (1 - t) / 2; body += `<path class="rapid" d="M${(x - 7).toFixed(1)} ${(y - 6).toFixed(1)}l7 6-7 6"/>`; }
    const ly = Y + (bend > 0 ? 64 : -52);
    body += `<text class="rlabel" x="${mid}" y="${ly}">${esc(labels[k] || '')}</text><text class="rsub" x="${mid}" y="${ly + 17}">${m == null ? 'waiting for 3 ratings' : m >= 4 ? 'flows freely' : m >= 3 ? 'flows, with eddies' : 'narrow, with rapids'}</text>`;
  });
  const ch = handoffs.conductor, cm = ch && !ch.hidden ? ch.mean : null;
  body = `<path class="bridge ${cm == null ? 'dry' : ''}" d="M${X.spark} ${Y - 40}C${X.spark + 120} 20 ${X.ground - 120} 20 ${X.ground} ${Y - 40}" stroke-width="${cm == null ? 2 : (2 + cm).toFixed(1)}"/>
    <text class="rlabel" x="410" y="46">${esc(labels.conductor || 'The Conductor\'s bridge')}</text><text class="rsub" x="410" y="63">${cm == null ? 'waiting for 3 ratings' : cm >= 4 ? 'holds everyone' : 'needs reinforcing'}</text>${body}`;
  for (const r of ['spark', 'amplifier', 'filter', 'ground']) body += `<g><circle class="station" cx="${X[r]}" cy="${Y}" r="34"/>${glyph(r, X[r], Y, 17)}<text class="tipname" x="${X[r]}" y="${Y + 62}">${esc(label(r))}</text></g>`;
  return `<svg class="art river" viewBox="0 0 830 300" role="img" aria-label="How work travels through the circle"><defs>${defs}</defs>${body}</svg>`;
}

/** A winding path with stones: the next steps, in order. */
export function path(steps) {
  const n = steps.length, W = 640, H = 96 + n * 84;
  let d = `M60 40`, stones = '';
  steps.forEach((s, i) => {
    const y = 60 + i * 84, x = i % 2 ? W - 170 : 170;
    d += `S${i % 2 ? W - 60 : 60} ${y - 40} ${x} ${y}`;
    stones += `<g><ellipse class="stone" cx="${x}" cy="${y}" rx="34" ry="24"/><text class="stonenum" x="${x}" y="${y + 6}">${i + 1}</text>
      <foreignObject x="${i % 2 ? 20 : 220}" y="${y - 34}" width="400" height="84"><div xmlns="http://www.w3.org/1999/xhtml" class="stonetext ${i % 2 ? 'r' : ''}"><strong>${esc(s.t)}</strong>${s.d ? `<span>${esc(s.d)}</span>` : ''}</div></foreignObject></g>`;
  });
  return `<svg class="art trail" viewBox="0 0 ${W} ${H}" role="img" aria-label="Next steps, in order"><path class="trailpath" d="${d}"/>${stones}</svg>`;
}

/** Five seats at a table: who to ask for the 360. */
export function seats(names) {
  const c = 170, R = 112, seatsSvg = names.map((nm, i) => {
    const a = (-90 + i * 72) * (Math.PI / 180), x = c + R * Math.cos(a), y = c + R * Math.sin(a);
    const tx = c + (R + 58) * Math.cos(a), ty = c + (R + 58) * Math.sin(a);
    return `<circle class="seat" cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="24"/><text class="seatlab" x="${tx.toFixed(1)}" y="${(ty + 4).toFixed(1)}">${esc(nm)}</text>`;
  }).join('');
  return `<svg class="art seats" viewBox="-40 -10 420 360" role="img" aria-label="Five people to ask"><circle class="table" cx="${c}" cy="${c}" r="62"/><text class="tablelab" x="${c}" y="${c - 4}">You</text><text class="tablesub" x="${c}" y="${c + 14}">at the table</text>${seatsSvg}</svg>`;
}

/** Two small circles: how you rate yourself against how others see you, for one function. */
export function mirror(role, you, them) {
  const r = (v) => 10 + (v / 6) * 30;
  return `<svg class="art mirror" viewBox="0 0 170 92" role="img" aria-label="${esc(label(role))}: you ${you.toFixed(1)}, others ${them.toFixed(1)}">
    <circle class="me s-${role}" cx="48" cy="46" r="${r(you).toFixed(1)}"/><circle class="them f-${role}" cx="122" cy="46" r="${r(them).toFixed(1)}"/>
    <text class="mlab" x="48" y="90">you</text><text class="mlab" x="122" y="90">others</text></svg>`;
}

// ---------------- Spectrum and light ----------------
// The tones run from body to mind. Corporate edition names the poles; Spectrum edition names the chakra lineage as inspiration.
export const CHAKRA = { ground: 'Root', spark: 'Sacral', conductor: 'Heart', amplifier: 'Throat', filter: 'Third eye' };
// Emitted light for additive mixing (brighter than the print tones, as light is).
const EMIT = { ground: [255, 59, 48], spark: [255, 149, 0], conductor: [52, 199, 89], amplifier: [10, 132, 255], filter: [125, 92, 255] };

// Additive mix: every tone adds its light, weighted by strength. Returns the color, and how close it is to white.
export function mixLight(weights) {
  const rgb = [0, 0, 0];
  for (const r of ROLE_ORDER) { const w = Math.max(0, weights[r] || 0); EMIT[r].forEach((v, i) => { rgb[i] += v * w; }); }
  const max = Math.max(...rgb, 1), min = Math.min(...rgb);
  const n = rgb.map((v) => Math.round((v / max) * 255));
  return { rgb: n, css: `rgb(${n.join(' ')})`, whiteness: min / max };
}
// A person's signature color: the blend of their tones.
// Cubed weights let a person's strongest tones lead, so individuals keep a color; only a balanced team approaches white.
export const signature = (levels) => mixLight(Object.fromEntries(ROLE_ORDER.map((r) => [r, ((levels[r] ?? 0) / 6) ** 3])));

// Instinct-only (Quick Read) shares add to 100, so every tone sits near 3 on the 0 to 6 scale and all read "steady" and near white.
// For tuning and color only, spread them around the 20 percent average: each point of share moves a tone 0.3 levels (30 percent = 6, 10 percent = 0).
export const instinctTones = (inst) => Object.fromEntries(ROLE_ORDER.map((r) => [r, Math.max(0, Math.min(6, 3 + ((inst?.[r] ?? 0) - 20) * 0.3))]));

// Tuning words for each tone and for the whole signature. Behavioral, not mystical.
export function tuning(levels, instinct = null) {
  const vals = ROLE_ORDER.map((r) => levels[r] ?? 0), mean = vals.reduce((a, b) => a + b, 0) / 5;
  const top = instinct ? [...ROLE_ORDER].sort((a, b) => (instinct[b] ?? 0) - (instinct[a] ?? 0)).slice(0, 2) : [];
  const state = {};
  for (const r of ROLE_ORDER) {
    const v = levels[r] ?? 0;
    state[r] = v >= 5 && v - mean >= 1.8 ? 'overdriven' : top.includes(r) && v <= 2.5 ? 'blocked' : v < 1.5 ? 'quiet' : v >= 4.5 ? 'flowing' : 'steady';
  }
  const over = ROLE_ORDER.filter((r) => state[r] === 'overdriven'), blk = ROLE_ORDER.filter((r) => state[r] === 'blocked');
  const overall = over.length ? `Overdriven in ${label(over[0])}` : blk.length ? `Blocked at ${label(blk[0])}` : vals.every((v) => v >= 3) ? 'Flowing' : 'Steady';
  return { state, overall };
}

// Team light: the additive mix of everyone's signatures, dimmed by friction. Toward white when every tone is present and handoffs land.
export function teamLight(memberLevels, handoffs = {}) {
  const w = Object.fromEntries(ROLE_ORDER.map((r) => [r, memberLevels.reduce((s, m) => s + (m[r] ?? 0) / 6, 0) / Math.max(1, memberLevels.length)]));
  const mix = mixLight(w);
  const rated = Object.values(handoffs || {}).filter((h) => h && !h.hidden).map((h) => h.mean);
  const flow = rated.length ? rated.reduce((a, b) => a + b, 0) / rated.length / 6 : null;
  const presence = Math.min(1, ROLE_ORDER.reduce((s, r) => s + Math.min(1, w[r] / 0.66), 0) / 5);
  const clarity = Math.round(100 * mix.whiteness * presence * (flow == null ? 0.85 : 0.55 + 0.45 * flow));
  const missing = ROLE_ORDER.filter((r) => w[r] < 0.45);
  const word = clarity >= 80 ? 'Near white' : clarity >= 62 ? 'Warm light' : clarity >= 45 ? 'Tinted light' : 'Murky light';
  return { ...mix, weights: w, flow, clarity, missing, word };
}

/** The team's light: tones shine in from around the edge and add up in the middle. Haze for friction, flicker for swings. */
export function lightField({ memberLevels, handoffs = {}, flicker = null, title = 'The team as light', size = 420 }) {
  const id = `l${++uid}`, c = size / 2, R = size * 0.36;
  const L = teamLight(memberLevels, handoffs);
  const haze = L.flow == null ? 4 : Math.round((1 - L.flow) * 36);
  const beams = ROLE_ORDER.map((r) => {
    const a = ANG[r], k = Math.min(1, L.weights[r] / 0.75), x = c + R * 0.34 * Math.cos(a), y = c + R * 0.34 * Math.sin(a);
    const rad = R * (0.5 + 0.62 * k);
    return `<radialGradient id="${id}-${r}"><stop offset="0" stop-color="rgb(${EMIT[r].join(' ')})" stop-opacity="${(0.55 + 0.4 * k).toFixed(2)}"/><stop offset=".55" stop-color="rgb(${EMIT[r].join(' ')})" stop-opacity="${(0.3 + 0.3 * k).toFixed(2)}"/><stop offset="1" stop-color="rgb(${EMIT[r].join(' ')})" stop-opacity="0"/></radialGradient>
      <circle class="beam" cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${rad.toFixed(1)}" fill="url(#${id}-${r})"/>`;
  }).join('');
  const tips = ROLE_ORDER.map((r) => { const rr = R + 26, x = c + rr * Math.cos(ANG[r]), y = c + rr * Math.sin(ANG[r]);
    const anchor = Math.abs(x - c) < 30 ? 'middle' : x < c ? 'start' : 'end', tx = anchor === 'start' ? 18 : anchor === 'end' ? size - 18 : x;
    return `<text class="ltip${L.missing.includes(r) ? ' miss' : ''}" text-anchor="${anchor}" x="${tx.toFixed(1)}" y="${(y + 5).toFixed(1)}">${esc(label(r))}${L.missing.includes(r) ? ', missing' : ''}</text>`; }).join('');
  const flick = flicker && !flicker.hidden && flicker.swing >= 1.5;
  return `<svg class="art lightfield${flick ? ' flicker' : ''}" viewBox="0 0 ${size} ${size}" role="img" aria-label="${esc(`${title}. ${L.word}.`)}">
    <title>${esc(title)}</title>
    <defs><filter id="${id}-haze" x="-20%" y="-20%" width="140%" height="140%"><feTurbulence type="fractalNoise" baseFrequency="0.012" numOctaves="2" seed="7"/><feDisplacementMap in="SourceGraphic" scale="${haze}"/><feGaussianBlur stdDeviation="${(2 + haze / 6).toFixed(1)}"/></filter>
      <radialGradient id="${id}-core"><stop offset="0" stop-color="${L.css}" stop-opacity="1"/><stop offset=".55" stop-color="${L.css}" stop-opacity=".55"/><stop offset="1" stop-color="${L.css}" stop-opacity="0"/></radialGradient></defs>
    <rect class="night" width="${size}" height="${size}" rx="28"/>
    <g class="beams" filter="url(#${id}-haze)">${beams}<circle class="core" cx="${c}" cy="${c}" r="${(R * 0.55).toFixed(1)}" fill="url(#${id}-core)"/></g>
    ${tips}</svg>`;
}

/** A person's signature color as a small glowing orb. */
export function orb(levels, size = 64, title = 'Signature color') {
  const id = `o${++uid}`, s = signature(levels);
  return `<svg class="art orb" viewBox="0 0 64 64" width="${size}" height="${size}" role="img" aria-label="${esc(title)}"><defs><radialGradient id="${id}" cx=".4" cy=".35"><stop offset="0" stop-color="#ffffff"/><stop offset=".45" stop-color="${s.css}"/><stop offset="1" stop-color="${s.css}" stop-opacity=".2"/></radialGradient></defs><circle cx="32" cy="32" r="30" fill="url(#${id})"/></svg>`;
}

// A plain name for a mixed color, so people can say it out loud.
export function colorName({ rgb, whiteness }) {
  if (whiteness >= 0.82) return 'near white';
  const [r, g, b] = rgb.map((v) => v / 255), mx = Math.max(r, g, b), mn = Math.min(r, g, b), d = mx - mn;
  let h = d === 0 ? 0 : mx === r ? ((g - b) / d) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4;
  h = (h * 60 + 360) % 360;
  const names = [[15, 'ember'], [40, 'amber'], [62, 'gold'], [90, 'citrine'], [150, 'green'], [190, 'teal'], [215, 'sky'], [245, 'blue'], [275, 'indigo'], [310, 'violet'], [340, 'rose'], [360, 'ember']];
  const base = names.find(([lim]) => h < lim)[1];
  return whiteness >= 0.6 ? `pale ${base}` : base;
}

/** Light meter: from murky to white, with a marker. */
export function lightMeter(clarity) {
  const x = 12 + Math.max(0, Math.min(100, clarity)) * 2.76;
  const id = `lm${++uid}`;
  return `<svg class="art meterlight" viewBox="0 0 300 34" role="img" aria-label="Light: ${clarity} of 100"><defs><linearGradient id="${id}"><stop offset="0" stop-color="#2b2420"/><stop offset=".45" stop-color="#8a7a5a"/><stop offset=".8" stop-color="#e8e2cf"/><stop offset="1" stop-color="#ffffff"/></linearGradient></defs>
    <rect x="12" y="12" width="276" height="10" rx="5" fill="url(#${id})" class="lm-track"/><circle cx="${x.toFixed(1)}" cy="17" r="9" class="lm-dot"/>
    <text class="lm-end" x="12" y="34">Murky</text><text class="lm-end end" x="288" y="34">White</text></svg>`;
}
