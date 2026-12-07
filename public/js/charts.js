// Drawing: the circuit diagram, role rows, quadrant, pulse lines, answer scales.
// Everything is SVG with presentation attributes and classes: the CSP forbids inline style.
import { esc, fmt1, pct, label, ROLE_ORDER, state, toast } from './core.js';

const POS = { spark: [90, 95], amplifier: [310, 95], filter: [310, 305], ground: [90, 305], conductor: [200, 200] };
const R = 40, GAP = 10;
const RING = [['spark', 'amplifier', 'spark_amplifier'], ['amplifier', 'filter', 'amplifier_filter'], ['filter', 'ground', 'filter_ground']];

function arc(cx, cy, r, f) {
  const frac = Math.max(0, Math.min(0.9999, f));
  if (frac <= 0) return '';
  const a = frac * 2 * Math.PI;
  const x = cx + r * Math.sin(a), y = cy - r * Math.cos(a);
  return `M${cx} ${cy - r}A${r} ${r} 0 ${a > Math.PI ? 1 : 0} 1 ${x.toFixed(2)} ${y.toFixed(2)}`;
}
function trimmed(a, b) {
  const [x1, y1] = POS[a], [x2, y2] = POS[b];
  const dx = x2 - x1, dy = y2 - y1, d = Math.hypot(dx, dy), k = (R + GAP) / d;
  return [x1 + dx * k, y1 + dy * k, x2 - dx * k, y2 - dy * k].map((v) => v.toFixed(1));
}
// Top corners carry their names above the node, everything else below, so no spoke crosses a label.
function nameAt(r, cx, cy, subText, ringed) {
  const above = cy < 200, pad = ringed ? 8 : 0;
  const ny = above ? cy - R - 30 - pad : cy + R + 26 + pad, sy = above ? cy - R - 13 - pad : cy + R + 43 + pad;
  return `<text class="name" x="${cx}" y="${ny}">${esc(label(r))}</text>${subText ? `<text class="sub" x="${cx}" y="${sy}">${esc(subText)}</text>` : ''}`;
}
const wireWidth = (m) => (m == null ? 3 : (2 + m * 1.15).toFixed(1));
const wireClass = (m) => (m == null ? 'dead' : m >= 4 ? 'good' : m < 3 ? 'weak' : '');

/**
 * Circuit diagram.
 * opts.mode: 'person' | 'team'
 * person: opts.values {role: number|null}, opts.max (6 or 100), opts.outer {role: number|null} (second series), opts.sub {role: text}
 * team:   opts.team {role: {reading, strong}}, opts.members {role: [initials]}
 * both:   opts.handoffs {spark_amplifier|amplifier_filter|filter_ground|conductor: {mean}|{hidden, raters}}
 */
export function circuit(opts) {
  const { mode = 'person', values = {}, max = 6, outer = null, sub = {}, team = null, members = {}, handoffs = null, title = 'Circuit', animate = true, fmt = fmt1 } = opts;
  const h = handoffs || {};
  const parts = [];
  // Wires (ring, return, spokes)
  for (const [a, b, id] of RING) {
    const [x1, y1, x2, y2] = trimmed(a, b);
    const m = h[id]?.mean ?? null;
    const cls = handoffs ? wireClass(m) : '';
    parts.push(`<line class="wire ${cls}" x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke-width="${handoffs ? wireWidth(m) : 3}"/>`);
  }
  {
    const [x1, y1, x2, y2] = trimmed('ground', 'spark');
    parts.push(`<line class="wire return" x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}"/>`);
  }
  const cm = h.conductor?.mean ?? null;
  for (const r of ['spark', 'amplifier', 'filter', 'ground']) {
    const [x1, y1, x2, y2] = trimmed('conductor', r);
    parts.push(`<line class="wire ${handoffs ? wireClass(cm) : ''}" x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke-width="${handoffs ? Math.max(2, wireWidth(cm) * 0.7).toFixed(1) : 2}"/>`);
  }
  if (animate) parts.push('<path class="current" d="M90 95H310V305H90Z"/>');

  // Handoff chips
  if (handoffs) {
    const chipAt = { spark_amplifier: [200, 95], amplifier_filter: [310, 205], filter_ground: [200, 305], conductor: [146, 142] };
    for (const [id, [x, y]] of Object.entries(chipAt)) {
      const x0 = h[id];
      const text = !x0 ? '0 rated' : x0.hidden ? `${x0.raters} of 3` : fmt1(x0.mean);
      const w = text.length * 7.4 + 16;
      parts.push(`<g><rect class="chip" x="${(x - w / 2).toFixed(1)}" y="${y - 12}" width="${w.toFixed(1)}" height="24" rx="12"/><text class="wlabel" x="${x}" y="${y + 4}">${esc(text)}</text></g>`);
    }
  }

  // Nodes
  for (const r of ROLE_ORDER) {
    const [cx, cy] = POS[r];
    let inner = '', center = '', subText = '', cls = 'node';
    if (mode === 'team') {
      const t = team?.[r];
      const f = !t ? 0 : t.reading === 'Covered' ? 1 : t.reading === 'Thin' ? 0.5 : t.reading === 'Borrowed' ? 0.25 : 0;
      inner = `<circle class="track" cx="${cx}" cy="${cy}" r="${R}"/>${f ? `<path class="arc s-${r}" d="${arc(cx, cy, R, f)}"/>` : ''}`;
      center = t ? String(t.strong) : '';
      subText = t ? t.reading + (t.crowded ? ', crowded' : '') : '';
      if (t?.reading === 'Missing') cls += ' reading-missing';
      const ms = members[r] || [];
      ms.slice(0, 6).forEach((ini, k) => {
        const ang = ((cx < 200 ? 270 : 90) + (k - (Math.min(ms.length, 6) - 1) / 2) * 26) * (Math.PI / 180);
        const mx = cx + (R + 17) * Math.sin(ang);
        const my = cy - (R + 17) * Math.cos(ang);
        inner += `<g><circle class="member-dot" cx="${mx.toFixed(1)}" cy="${my.toFixed(1)}" r="11"/><text class="member" x="${mx.toFixed(1)}" y="${my.toFixed(1)}">${esc(ini)}</text></g>`;
      });
    } else {
      const v = values[r];
      const o = outer ? outer[r] : undefined;
      inner = `<circle class="track" cx="${cx}" cy="${cy}" r="${R}"/>${v != null ? `<path class="arc s-${r}" d="${arc(cx, cy, R, v / max)}"/>` : ''}`;
      if (outer) inner += `<circle class="ring2" cx="${cx}" cy="${cy}" r="${R + 11}"/>${o != null ? `<path class="arc outer s-${r}" d="${arc(cx, cy, R + 11, o / max)}"/>` : ''}`;
      center = v == null ? '' : fmt(v);
      subText = sub[r] || '';
      if (v == null && (!outer || o == null)) cls += ' dim';
    }
    parts.push(`<g class="${cls}">${inner}<circle class="core" cx="${cx}" cy="${cy}" r="${R - 8}"/>
      <text class="val" x="${cx}" y="${cy}">${esc(center)}</text>
      ${nameAt(r, cx, cy, subText, !!outer)}</g>`);
  }
  return `<svg class="circuit" viewBox="0 -14 400 430" role="img" aria-label="${esc(title)}"><title>${esc(title)}</title>${parts.join('')}</svg>`;
}

// Download any on-page SVG as a PNG. Computed styles are copied onto the clone so the image matches the screen.
export async function downloadSvgAsPng(svg, filename) {
  const clone = svg.cloneNode(true);
  const src = svg.querySelectorAll('*'), dst = clone.querySelectorAll('*');
  src.forEach((el, i) => {
    const cs = getComputedStyle(el), d = dst[i];
    for (const p of ['fill', 'stroke', 'stroke-width', 'stroke-dasharray', 'opacity', 'font-family', 'font-size', 'font-weight', 'text-anchor', 'dominant-baseline']) d.setAttribute(p, cs.getPropertyValue(p));
  });
  clone.querySelectorAll('.current').forEach((n) => n.remove());
  const vb = svg.viewBox.baseVal, scale = 3;
  clone.setAttribute('width', vb.width); clone.setAttribute('height', vb.height);
  clone.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
  const bg = getComputedStyle(document.body).backgroundColor;
  const img = new Image();
  img.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(new XMLSerializer().serializeToString(clone))}`;
  await img.decode();
  const c = document.createElement('canvas');
  c.width = (vb.width + 40) * scale; c.height = (vb.height + 40) * scale;
  const g = c.getContext('2d');
  g.fillStyle = bg; g.fillRect(0, 0, c.width, c.height);
  g.drawImage(img, 20 * scale, 20 * scale, vb.width * scale, vb.height * scale);
  const a = document.createElement('a');
  a.href = c.toDataURL('image/png'); a.download = filename;
  document.body.append(a); a.click(); a.remove();
  toast('Image saved');
}

// One row per role: value, band, bar with range, previous value marker and change.
export function roleRows(rows, { max = 6, unit = '' } = {}) {
  return `<div class="roles-list">${rows.map((x) => {
    const w = (v) => Math.max(0, Math.min(100, (v / max) * 100)).toFixed(2);
    const valText = x.value == null ? x.emptyText || 'Not enough answers yet' : unit === '%' ? pct(x.value) : fmt1(x.value);
    const delta = !x.noDelta && x.prev != null && x.value != null ? x.value - x.prev : null;
    const deltaText = delta == null || Math.abs(delta) < (unit === '%' ? 1 : 0.1) ? '' : `<span class="delta ${delta > 0 ? 'up' : 'down'}">${delta > 0 ? 'up' : 'down'} ${unit === '%' ? Math.round(Math.abs(delta)) + ' pts' : fmt1(Math.abs(delta))}</span>`;
    return `<div class="rrow">
      <div class="rname"><span class="rdot ${x.role}"></span>${esc(label(x.role))}</div>
      <div class="rval"><span class="num">${esc(valText)}</span>${x.band ? ` <span class="pill">${esc(x.band)}</span>` : ''} ${deltaText}</div>
      <div class="rbar"><svg viewBox="0 0 100 18" preserveAspectRatio="none" aria-hidden="true"><rect class="tr" x="0" y="5" width="100" height="8" rx="0"/>
        ${x.range ? `<rect class="rg f-${x.role}" x="${w(x.range[0])}" y="1" width="${(w(x.range[1]) - w(x.range[0])).toFixed(2)}" height="16"/>` : ''}
        ${x.value != null ? `<rect class="f-${x.role}" x="0" y="5" width="${w(x.value)}" height="8"/>` : ''}
        ${x.prev != null ? `<line class="pv" x1="${w(x.prev)}" x2="${w(x.prev)}" y1="0" y2="18" vector-effect="non-scaling-stroke"/>` : ''}
      </svg></div>
      ${x.note ? `<div class="rnote">${esc(x.note)}</div>` : ''}
    </div>`;
  }).join('')}</div>`;
}

// Capacity (x) against Performed (y), 0 to 6, split at 4.0 (Strong).
export function quadrant(cap, perf) {
  const S = 300, P = 44, sx = (v) => P + (v / 6) * S, sy = (v) => P + S - (v / 6) * S;
  // Dots sit at their true values; labels move to the first free spot so they never collide.
  const boxes = [];
  const free = (x, y, w) => !boxes.some(([bx, by, bw]) => x < bx + bw && bx < x + w && Math.abs(by - y) < 15);
  const dots = ROLE_ORDER.filter((r) => cap[r] != null && perf[r] != null).map((r) => {
    const x = sx(cap[r]), y = sy(perf[r]), t = label(r), w = t.length * 7.4;
    const spots = [[x + 12, y + 4], [x - 12 - w, y + 4], [x - w / 2, y - 12], [x - w / 2, y + 20], [x + 12, y + 20], [x + 12, y - 12], [x - 12 - w, y - 12], [x - 12 - w, y + 20]];
    const [lx, ly] = spots.find(([px, py]) => free(px, py, w)) || spots[0];
    boxes.push([lx, ly, w]);
    return `<circle class="f-${r}" cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="7"/><text class="dl" x="${lx.toFixed(1)}" y="${ly.toFixed(1)}">${esc(t)}</text>`;
  }).join('');
  return `<svg class="quad" viewBox="0 0 ${S + P * 2 + 40} ${S + P * 2}" role="img" aria-label="Capacity against performed, by function">
    <line class="ax" x1="${P}" y1="${P}" x2="${P}" y2="${P + S}"/><line class="ax" x1="${P}" y1="${P + S}" x2="${P + S}" y2="${P + S}"/>
    <line class="mid" x1="${sx(4)}" y1="${P}" x2="${sx(4)}" y2="${P + S}"/><line class="mid" x1="${P}" y1="${sy(4)}" x2="${P + S}" y2="${sy(4)}"/>
    <text class="ql" x="${P + S - 4}" y="${P + 16}" text-anchor="end">Healthy</text>
    <text class="ql" x="${P + 6}" y="${P + 16}">Borrowed</text>
    <text class="ql" x="${P + S - 4}" y="${P + S - 8}" text-anchor="end">Suppressed</text>
    <text class="ql" x="${P + 6}" y="${P + S - 8}">Missing</text>
    <text class="al" x="${P + S / 2}" y="${P + S + 30}" text-anchor="middle">Capacity: what members bring</text>
    <text class="al" transform="translate(16 ${P + S / 2}) rotate(-90)" text-anchor="middle">Performed: what the circle does</text>
    ${dots}</svg>`;
}

// Pulse lines over months. kind 'role' draws the five functions, 'handoff' the three handoff items. Each comes with a legend.
export function pulseLines(pulses, items, kind = 'role') {
  const n = pulses.length;
  if (n < 2) return '';
  const sel = items.filter((i) => (kind === 'role' ? i.role : i.handoff));
  const key = (it) => (kind === 'role' ? it.role : `h${sel.indexOf(it) + 1}`);
  const names = { in: 'Work reaches me complete', out: 'My handoffs land', stuck: 'Nothing sits stuck' };
  const x = (i) => 8 + (i / (n - 1)) * 284, y = (v) => 112 - (v / 6) * 100;
  const lines = sel.map((it) => `<polyline fill="none" stroke-width="2.5" class="s-${key(it)}" points="${pulses.map((p, i) => `${x(i).toFixed(1)},${y(p.values[it.id]).toFixed(1)}`).join(' ')}"/>`).join('');
  const legend = `<ul class="legend">${sel.map((it) => `<li><span class="sw ${key(it)}"></span>${esc(kind === 'role' ? label(it.role) : names[it.handoff])}</li>`).join('')}</ul>`;
  return `<svg viewBox="0 0 300 120" class="circuit" role="img" aria-label="${kind === 'role' ? 'Functions' : 'Handoffs'} over ${n} months">${lines}</svg>${legend}`;
}

// Answer scale (0 to 6), optional "I have not seen this".
export function scaleHTML(name, value, notSeen) {
  const cfg = state.cfg;
  const picked = value === null ? 'I have not seen this' : value === undefined ? '' : `${value}, ${cfg.scale[value].label}`;
  return `<div class="scale" role="group" aria-label="How often, 0 Never to 6 Almost always">${cfg.scale.map((s) => `<button type="button" data-scale="${esc(name)}" data-v="${s.v}" aria-pressed="${value === s.v}" aria-label="${s.v}, ${esc(s.label)}">${s.v}</button>`).join('')}</div>
    <div class="scale-ends" aria-hidden="true"><span>Never</span><span>Almost always</span></div>
    <div class="item-foot">${notSeen ? `<button type="button" class="notseen" data-scale="${esc(name)}" data-v="null" aria-pressed="${value === null}">I have not seen this</button>` : '<span></span>'}<p class="picked" data-picked="${esc(name)}" aria-live="polite">${esc(picked)}</p></div>`;
}
export function setScale(root, name, v) {
  root.querySelectorAll(`[data-scale="${CSS.escape(name)}"]`).forEach((x) => x.setAttribute('aria-pressed', String(x.dataset.v === String(v))));
  const p = root.querySelector(`[data-picked="${CSS.escape(name)}"]`);
  if (p) p.textContent = v === null ? 'I have not seen this' : `${v}, ${state.cfg.scale[v].label}`;
}
// Click handling, plus number keys while a scale has focus. onPick(name, v, itemEl).
export function wireScales(root, answers, onPick) {
  root.addEventListener('click', (e) => {
    const b = e.target.closest('[data-scale]');
    if (!b || !root.contains(b)) return;
    const name = b.dataset.scale, v = b.dataset.v === 'null' ? null : Number(b.dataset.v);
    answers[name] = v; setScale(root, name, v);
    onPick?.(name, v, b.closest('.item'));
  });
  root.addEventListener('keydown', (e) => {
    const b = e.target.closest?.('[data-scale]');
    if (!b || !/^[0-6]$/.test(e.key)) return;
    e.preventDefault();
    root.querySelector(`[data-scale="${CSS.escape(b.dataset.scale)}"][data-v="${e.key}"]`)?.click();
  });
}
// Moves focus and view to the next unanswered item after an answer.
export function advance(root, answers, fromItem, notSeen = false) {
  const items = [...root.querySelectorAll('.item')];
  const next = items.slice(items.indexOf(fromItem) + 1).find((it) => !(it.dataset.id in answers));
  items.forEach((it) => it.classList.toggle('current', it === next));
  if (!next) return null;
  const smooth = !window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  setTimeout(() => {
    if (!next.classList.contains('current')) return; // the person already moved on
    next.scrollIntoView({ block: 'center', behavior: smooth ? 'smooth' : 'auto' });
    next.querySelector(`[data-scale][data-v="${notSeen ? 'null' : '3'}"]`)?.focus({ preventScroll: true });
  }, smooth ? 160 : 0);
  return next;
}

export function meter(done, total) {
  const w = total ? ((done / total) * 100).toFixed(1) : 0;
  return `<div class="meter" role="progressbar" aria-label="Progress" aria-valuemin="0" aria-valuemax="${total}" aria-valuenow="${done}"><svg viewBox="0 0 100 6" preserveAspectRatio="none"><rect x="0" y="0" height="6" width="${w}"/></svg></div>`;
}
