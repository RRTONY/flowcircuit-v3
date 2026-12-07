// @ts-nocheck -- carried over unchanged from build 8 JavaScript; behaviour is pinned by the tests and robots.
// FlowCircuit v3 scoring. Pure functions, no I/O. Every threshold marked PROVISIONAL is a design
// choice from the v3 spec, not a research finding.
import { ROLES, GRADED, MATCHED_IDS } from './items';

// Two sided 95 percent t critical values. For df between listed values use the next lower df (wider).
const T95 = [[1, 12.706], [2, 4.303], [3, 3.182], [4, 2.776], [5, 2.571], [6, 2.447], [7, 2.365],
  [8, 2.306], [9, 2.262], [10, 2.228], [11, 2.201], [12, 2.179], [13, 2.16], [14, 2.145], [15, 2.131],
  [20, 2.086], [25, 2.06], [30, 2.042]];
export function tCrit(df) {
  if (df < 1) return null;
  if (df > 30) return 1.96;
  let t = T95[0][1];
  for (const [d, v] of T95) if (d <= df) t = v;
  return t;
}

export const mean = (a) => (a.length ? a.reduce((x, y) => x + y, 0) / a.length : null);
export function sd(a) {
  if (a.length < 2) return null;
  const m = mean(a);
  return Math.sqrt(a.reduce((s, x) => s + (x - m) ** 2, 0) / (a.length - 1));
}
const clamp = (x, lo, hi) => Math.min(hi, Math.max(lo, x));
export const round1 = (x) => Math.round(x * 10) / 10;
export const round0 = (x) => Math.round(x);

export const BANDS = [
  { name: 'Dormant', min: 0, max: 1.4 }, { name: 'Available', min: 1.5, max: 2.9 },
  { name: 'Reliable', min: 3.0, max: 3.9 }, { name: 'Strong', min: 4.0, max: 4.9 },
  { name: 'Signature', min: 5.0, max: 6.0 },
];
// Bands use the level rounded to one decimal so 1.45 reads as 1.5 (Available).
export function band(level) {
  if (level == null) return null;
  const r = round1(level);
  for (let i = BANDS.length - 1; i >= 0; i--) if (r >= BANDS[i].min) return BANDS[i].name;
  return BANDS[0].name;
}

// ---- Instinct (forced choice) ----
// Each of 12 scenarios: first choice 2 points, second choice 1 point. 3 points per scenario.
export function scoreQuick(picks) {
  const perQ = ROLES.reduce((o, r) => ({ ...o, [r]: [] }), {});
  for (const p of picks) for (const r of ROLES) perQ[r].push(p.first === r ? 2 : p.second === r ? 1 : 0);
  const n = picks.length;
  const out = {};
  for (const r of ROLES) {
    const m = mean(perQ[r]);
    const share = (m / 3) * 100;
    const s = sd(perQ[r]);
    const half = s == null ? null : ((tCrit(n - 1) * s) / Math.sqrt(n) / 3) * 100;
    out[r] = { share, range: half == null ? null : [clamp(share - half, 0, 100), clamp(share + half, 0, 100)] };
  }
  return out;
}
export const sharesFromImported = (shares) => {
  const total = ROLES.reduce((s, r) => s + shares[r], 0);
  return ROLES.reduce((o, r) => ({ ...o, [r]: { share: (shares[r] / total) * 100, range: null } }), {});
};
export function rankRoles(valueByRole) {
  return [...ROLES].sort((a, b) => valueByRole[b] - valueByRole[a] || ROLES.indexOf(a) - ROLES.indexOf(b));
}

// ---- Practice (graded) ----
// EVIDENCE (validation/study.py): about 1 in 50 people answer all six items the same way, which gives a zero-width
// range that falsely signals certainty. The range never gets narrower than the scale's own measurement error.
export const RANGE_FLOOR = 0.9; // half-width on 0..6; 6-item SEM interval in the open-data study was 0.9 to 1.0
export function levelWithRange(values) {
  const v = values.filter((x) => x != null);
  const n = v.length;
  if (!n) return { level: null, n: 0, range: null };
  const level = mean(v);
  const s = sd(v);
  const half = s == null ? null : Math.max(RANGE_FLOOR, (tCrit(n - 1) * s) / Math.sqrt(n));
  return { level, n, range: half == null ? null : [clamp(level - half, 0, 6), clamp(level + half, 0, 6)] };
}
export function scorePractice(resp /* {itemId: value|null} */) {
  const levels = {};
  for (const r of ROLES) {
    const vals = GRADED.filter((g) => g.role === r).map((g) => resp[g.id]);
    const l = levelWithRange(vals);
    levels[r] = { ...l, band: band(l.level) };
  }
  const total = ROLES.reduce((s, r) => s + (levels[r].level ?? 0), 0);
  for (const r of ROLES) levels[r].share = total > 0 && levels[r].level != null ? (levels[r].level / total) * 100 : null;
  return levels;
}
// Mean over the matched items only (the items reviewers also rate): this is what the gap compares.
export function practiceMatched(resp) {
  const out = {};
  for (const r of ROLES) {
    const ids = MATCHED_IDS.filter((id) => id.startsWith(r));
    out[r] = mean(ids.map((id) => resp[id]).filter((x) => x != null));
  }
  return out;
}

// ---- Context grid (Deep) ----
export function scoreContext(resp, contexts = ['calm', 'pressure', 'early', 'late']) {
  const grid = {};
  for (const r of ROLES) {
    grid[r] = {};
    for (const c of contexts) grid[r][c] = resp[`ctx_${c}_${r}`] ?? null;
  }
  const shifts = ROLES.map((r) => ({ role: r, shift: grid[r].pressure != null && grid[r].calm != null ? grid[r].pressure - grid[r].calm : null }))
    .filter((s) => s.shift != null);
  const rises = [...shifts].sort((a, b) => b.shift - a.shift);
  return { grid, shifts, rises: rises.filter((s) => s.shift > 0).slice(0, 1), falls: [...rises].reverse().filter((s) => s.shift < 0).slice(0, 1) };
}

// ---- Seen (360) ----
export const MIN_REVIEWERS = 3;
export const PEER_R1 = 0.37;    // single peer rater reliability, Conway & Huffcutt (1997)
export const DEPENDABLE_K = 5;  // 5 peers reach about .75; 3 reach about .64 (validation/study.py)
const SPREAD_MIXED = 1.5; // PROVISIONAL: standard deviation of reviewer role means that counts as a mixed view
export function reviewerRoleMeans(answers) {
  const out = {};
  for (const r of ROLES) {
    const ids = MATCHED_IDS.filter((id) => id.startsWith(r));
    out[r] = mean(ids.map((id) => answers[id]).filter((x) => x != null)); // null when "not seen" throughout
  }
  return out;
}
function aggregateReviewers(list) {
  const out = {};
  for (const r of ROLES) {
    const vals = list.map((x) => x.means[r]).filter((x) => x != null);
    const k = vals.length;
    if (k < MIN_REVIEWERS) { out[r] = { k, hidden: true }; continue; }
    const level = mean(vals);
    const s = sd(vals);
    const half = (tCrit(k - 1) * s) / Math.sqrt(k);
    // Reliability of an average of k reviewers (Spearman-Brown, one peer rater = .37, Conway & Huffcutt 1997).
    const reliability = (k * PEER_R1) / (1 + (k - 1) * PEER_R1);
    out[r] = { k, level, band: band(level), range: [clamp(level - half, 0, 6), clamp(level + half, 0, 6)], spread: s, mixed: s >= SPREAD_MIXED, reliability, dependable: k >= DEPENDABLE_K };
  }
  return out;
}
export function scoreSeen(reviews /* [{tag, answers}] */) {
  const list = reviews.map((x) => ({ tag: x.tag, means: reviewerRoleMeans(x.answers) }));
  const total = list.length;
  if (total < MIN_REVIEWERS) return { total, ready: false, needed: MIN_REVIEWERS - total };
  const overall = aggregateReviewers(list);
  const groups = {};
  const byTag = {};
  for (const x of list) (byTag[x.tag] ||= []).push(x);
  const small = [];
  for (const [tag, arr] of Object.entries(byTag)) {
    if (arr.length >= MIN_REVIEWERS) groups[tag] = { n: arr.length, roles: aggregateReviewers(arr) };
    else small.push(...arr);
  }
  if (small.length >= MIN_REVIEWERS) groups.others = { n: small.length, roles: aggregateReviewers(small) };
  return { total, ready: true, overall, groups };
}

// ---- Gaps ----
// Standard error of a person's own mean on the 3 matched items (0..6), from the open-data study. Replace with the
// live estimate from `npm run psychometrics` once 100 or more Standard assessments exist.
export const SE_SELF_MATCHED = 0.75;
export function gapReport({ instinct, practice, matched, seen }) {
  const out = { instinctVsPractice: [], practiceVsSeen: [] };
  if (instinct && practice) {
    const ri = rankRoles(Object.fromEntries(ROLES.map((r) => [r, instinct[r].share])));
    const rp = rankRoles(Object.fromEntries(ROLES.map((r) => [r, practice[r].level ?? 0])));
    for (const r of ROLES) {
      const shift = rp.indexOf(r) - ri.indexOf(r); // positive: lower in practice than in instinct
      if (Math.abs(shift) >= 2) out.instinctVsPractice.push({ role: r, instinctRank: ri.indexOf(r) + 1, practiceRank: rp.indexOf(r) + 1, direction: shift > 0 ? 'less_in_practice' : 'more_in_practice' });
    }
  }
  if (matched && seen?.ready) {
    for (const r of ROLES) {
      const s = seen.overall[r];
      if (s.hidden || matched[r] == null) continue;
      const diff = s.level - matched[r];
      const size = Math.abs(diff) >= 1.5 ? 'large' : Math.abs(diff) >= 1.0 ? 'noticeable' : null;
      // EVIDENCE (validation/study.py): flagging every gap of 1.0 or more fires on noise alone about 30% of the time
      // with 3 reviewers. A gap is flagged only when it also exceeds 1.96 standard errors of the difference
      // (self error plus the spread among reviewers); noise-driven flags fall to about 8% with 3 reviewers.
      const seOthers = (s.spread ?? 0) / Math.sqrt(s.k);
      const seDiff = Math.sqrt(SE_SELF_MATCHED ** 2 + seOthers ** 2);
      const confident = Math.abs(diff) >= 1.0 && Math.abs(diff) >= 1.96 * seDiff;
      let label = null;
      if (confident) label = diff > 0 ? 'hidden' : 'unlanded';
      else if (Math.abs(diff) >= 1.0) label = 'tentative';
      if (s.mixed && (!label || label === 'tentative')) label = 'mixed';
      if (label || s.mixed) out.practiceVsSeen.push({ role: r, label, mixedToo: !!s.mixed && label !== 'mixed', size, practice: matched[r], seen: s.level, diff, seDiff, confident });
    }
  }
  return out;
}

// ---- Team map ----
export const TEAM_MIN_NAMED = 3;
export const TEAM_MIN_AGGREGATE = 5;
// EVIDENCE (validation/study.py): self-ratings run lenient, so with a fixed 4.0 cut random teams of six read
// "Covered" on most functions 84% to 99% of the time. Once live norms exist, the cut becomes each function's
// 70th percentile (normCuts below); until then 4.0 is used and the map is marked provisional.
export const NORM_STRONG_PCT = 0.70;
export function normCuts(norms) {
  if (!norms) return null;
  const out = {};
  for (const r of ROLES) { const n = norms[r]; if (!n || n.insufficient) return null; out[r] = n.sorted[Math.floor(n.sorted.length * NORM_STRONG_PCT)]; }
  return out;
}
export function teamReading(levels, performed = null, cut = 4.0) {
  const strong = levels.filter((l) => l >= cut).length;
  const signature = levels.filter((l) => l >= 5.0).length;
  const max = levels.length ? Math.max(...levels) : 0;
  let reading;
  if (strong >= 2) reading = 'Covered';
  else if (strong === 1) reading = 'Thin';
  else if (max >= 3.0) reading = 'Borrowed'; // nobody above Reliable, the work is being carried by Reliable members
  else reading = performed != null && performed >= 3.0 ? 'Borrowed' : 'Missing';
  return { reading, strong, signature, crowded: signature >= 3 };
}
export function teamMap(membersLevels /* [{role: level}] */, performedByRole = {}, cuts = null) {
  const out = {};
  for (const r of ROLES) out[r] = { ...teamReading(membersLevels.map((m) => m[r]).filter((x) => x != null), performedByRole[r] ?? null, cuts?.[r] ?? 4.0), normed: !!cuts };
  return out;
}

// ---- Collective 360: Capacity vs Performed ----
// Capacity is the mean of the two highest member levels (the spec says "sum", which cannot be
// compared with a 0 to 6 rating). HIGH is Strong or better. Both choices are PROVISIONAL.
export const HIGH = 4.0;
export function capacity(levels) {
  const top = [...levels].filter((x) => x != null).sort((a, b) => b - a).slice(0, 2);
  return mean(top);
}
export function capacityVsPerformed(cap, perf) {
  if (cap == null || perf == null) return null;
  const c = cap >= HIGH, p = perf >= HIGH;
  if (c && p) return 'Healthy';
  if (c && !p) return 'Suppressed';
  if (!c && p) return 'Borrowed';
  return 'Missing';
}

// ---- Handoff health ----
export function handoffHealth(rows /* [{rater, interface, item_no, value}] */) {
  const out = {};
  const ifaces = [...new Set(rows.map((r) => r.interface))];
  for (const f of ifaces) {
    const fr = rows.filter((r) => r.interface === f);
    const raters = new Set(fr.filter((r) => r.value != null).map((r) => r.rater));
    if (raters.size < MIN_REVIEWERS) { out[f] = { raters: raters.size, hidden: true }; continue; }
    const items = {};
    for (const n of [1, 2, 3, 4]) items[n] = mean(fr.filter((r) => r.item_no === n && r.value != null).map((r) => r.value));
    const present = Object.entries(items).filter(([, v]) => v != null);
    const weakest = present.sort((a, b) => a[1] - b[1])[0];
    out[f] = { raters: raters.size, mean: mean(present.map(([, v]) => v)), weakest: Number(weakest[0]), items };
  }
  return out;
}

// ---- Friction Dividend (estimate, not cash) ----
export function frictionDividend({ minutesPerPersonPerWeek, people, weeks, hourlyRate }) {
  const hours = (minutesPerPersonPerWeek * people * weeks) / 60;
  return { hours, value: hours * hourlyRate, note: 'Estimate of opportunity value, not cash.' };
}

export function pulseTrend(rows /* [{month, values}] sorted */) {
  return rows.map((r) => ({ month: r.month, values: r.values }));
}
