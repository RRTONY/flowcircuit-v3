// @ts-nocheck -- carried over unchanged from build 8 JavaScript; behaviour is pinned by the tests and robots.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { startServer } from './server';
import { Db, pgliteBackend } from '../lib/fc/db';
import * as I from '../lib/fc/items';
import * as S from '../lib/fc/scoring';

const here = path.dirname(fileURLToPath(import.meta.url));
let srv: any, base: string;
const B = '/flow-circuit';

before(async () => { srv = await startServer({ basePath: B, adminKey: 'k' }); base = srv.base; });
after(() => srv.close());

async function call(method, url, body, tokenOrHeaders) {
  const headers = { 'content-type': 'application/json' };
  if (typeof tokenOrHeaders === 'string') headers['x-owner-token'] = tokenOrHeaders;
  else Object.assign(headers, tokenOrHeaders);
  const r = await fetch(base + url, { method, headers, body: body ? JSON.stringify(body) : undefined });
  const ct = r.headers.get('content-type') || '';
  return { status: r.status, body: ct.includes('json') ? await r.json() : await r.text(), headers: r.headers };
}
const person = async (name) => (await call('POST', '/api/people', { name, accept_terms: true })).body.owner_token;
const quick = () => I.QUICK.map((_, i) => ({ first: I.ROLES[i % 5], second: I.ROLES[(i + 1) % 5] }));
const graded = (f) => Object.fromEntries(I.GRADED.map((g) => [g.id, f(g)]));
const lvl = { spark: 6, amplifier: 5, filter: 4, ground: 2, conductor: 1 };

test('front door serves index with base path replaced, and security headers', async () => {
  const r = await call('GET', '/');
  assert.equal(r.status, 200);
  assert.ok(!r.body.includes('__BASE__'));
  assert.ok(r.body.includes(B + '/'));
  assert.ok(r.headers.get('content-security-policy').includes("script-src 'self'"));
  const deep = await call('GET', '/360/abc');
  assert.equal(deep.status, 200);
  const js = await fetch(base + '/js/main.js');
  assert.equal(js.status, 200);
  assert.ok(js.headers.get('content-type').includes('javascript'));
});

test('people need the development use confirmation', async () => {
  assert.equal((await call('POST', '/api/people', { name: 'A' })).status, 400);
  assert.equal((await call('POST', '/api/people', { name: 'A', accept_terms: true })).status, 201);
});

test('quick read alone gives instinct and no practice', async () => {
  const t = await person('Q');
  assert.equal((await call('POST', '/api/assessments', { depth: 'quick', quick: quick() }, t)).status, 201);
  const me = (await call('GET', '/api/me', null, t)).body;
  const sum = I.ROLES.reduce((s, r) => s + me.instinct[r].share, 0);
  assert.ok(Math.abs(sum - 100) < 1e-9);
  assert.equal(me.practice, undefined);
  assert.equal(me.locked, 'no_trial');
});

test('full individual 360 flow: trial, link, three reviewers, gap report, anonymity rules', async () => {
  const t = await person('Riya');
  assert.equal((await call('POST', '/api/me/link', null, t)).status, 402, 'link needs trial');
  await call('POST', '/api/assessments', { depth: 'standard', quick: quick(), graded: graded((g) => lvl[g.role]) }, t);
  await call('POST', '/api/trial/start', null, t);
  const { token } = (await call('POST', '/api/me/link', null, t)).body;
  const page = (await call('GET', `/api/360/${token}`)).body;
  assert.equal(page.name, 'Riya');
  assert.equal(page.items.length, 15);
  assert.ok(page.items[0].text.includes('Riya'));

  const answers = (f) => Object.fromEntries(I.MATCHED_IDS.map((id) => [id, f(id)]));
  // Reviewer 1 leaves an unsigned note.
  let r = await call('POST', `/api/360/${token}`, { tag: 'peer', answers: answers((id) => (id.startsWith('ground') ? 6 : 2)), note: 'Kind and fast', nonce: 'n'.repeat(20) });
  assert.equal(r.status, 201);
  r = await call('POST', `/api/360/${token}`, { tag: 'peer', answers: answers(() => 2), nonce: 'n'.repeat(20) });
  assert.equal(r.status, 409, 'same browser twice');
  let me = (await call('GET', '/api/me', null, t)).body;
  assert.equal(me.seen.ready, false);
  assert.equal(me.counter.answered, 1);

  await call('POST', `/api/360/${token}`, { tag: 'peer', answers: answers((id) => (id.startsWith('ground') ? 6 : 2)), nonce: 'm'.repeat(20) });
  await call('POST', `/api/360/${token}`, { tag: 'manager', answers: answers((id) => (id.startsWith('ground') ? 6 : id.startsWith('spark') ? null : 2)), nonce: 'o'.repeat(20) });
  me = (await call('GET', '/api/me', null, t)).body;
  assert.equal(me.seen.ready, true);
  assert.deepEqual(me.notes, [], 'a lone unsigned note stays hidden');
  assert.ok(!('peer' in me.seen.groups), 'groups below 3 merge into others');
  assert.ok(me.seen.groups.others);
  assert.ok(me.gaps.practiceVsSeen.some((g) => g.role === 'ground' && g.label === 'hidden' && g.confident), 'consistent reviewers make a confident flag');
  assert.equal(me.seen.overall.ground.dependable, false, '3 reviewers is an early read');
  assert.ok(Math.abs(me.seen.overall.ground.reliability - 0.638) < 0.01);
  assert.ok(me.gaps.practiceVsSeen.some((g) => g.role === 'amplifier' && g.label === 'unlanded'));
  assert.equal(me.seen.overall.spark.hidden, true, '"not seen" drops the reviewer, so spark has only 2 raters');

  // Export carries no reviewer identity fields.
  const ex = (await call('GET', '/api/me/export', null, t)).body;
  assert.ok(Array.isArray(ex.reviews_received));
  assert.ok(!JSON.stringify(ex).includes('nonce'));
});

test('circle: locked under 3 named, named map at 3, aggregate at 5, handoffs hidden under 3 raters', async () => {
  const owner = await person('Owner');
  await call('POST', '/api/assessments', { depth: 'standard', quick: quick(), graded: graded((g) => lvl[g.role]) }, owner);
  assert.equal((await call('POST', '/api/circles', { name: 'Core', type: 'Work team' }, owner)).status, 402);
  await call('POST', '/api/trial/start', null, owner);
  const { slug } = (await call('POST', '/api/circles', { name: 'Core', type: 'Work team' }, owner)).body;
  const view0 = (await call('GET', `/api/circles/${slug}`, null, owner)).body;
  assert.equal(view0.mapMode, 'locked');
  const codeStr = view0.join_code;

  const members = [];
  const add = async (n, visibility, f = (g) => (g.role === 'ground' ? 5 : 3)) => {
    const t = await person(n);
    await call('POST', '/api/assessments', { depth: 'standard', quick: quick(), graded: graded(f) }, t);
    assert.equal((await call('POST', '/api/circles/join', { code: codeStr.toLowerCase(), visibility }, t)).status, 201);
    members.push(t);
  };
  await add('B', 'named');
  await add('C', 'aggregate');
  let v = (await call('GET', `/api/circles/${slug}`, null, owner)).body;
  assert.equal(v.mapMode, 'locked', '2 named, 3 counted: not enough');
  assert.equal(v.join_code, codeStr);
  assert.equal((await call('GET', `/api/circles/${slug}`, null, members[0])).body.join_code, undefined, 'only owner sees code');
  await add('D', 'named');
  v = (await call('GET', `/api/circles/${slug}`, null, owner)).body;
  assert.equal(v.mapMode, 'named');
  assert.equal(v.people.length, 3);
  await add('H', 'hidden');
  await add('E', 'aggregate', () => 4);
  v = (await call('GET', `/api/circles/${slug}`, null, owner)).body;
  assert.equal(v.mapMode, 'aggregate');
  assert.equal(v.counted, 5, 'hidden member not counted');
  assert.equal(v.people, undefined, 'no names in aggregate mode');
  assert.equal(v.map.ground.reading, 'Covered');

  for (const t of [owner, members[0]]) await call('POST', `/api/circles/${slug}/handoff`, { ratings: { spark_amplifier: { 1: 5, 2: 4, 3: 3, 4: 2 } } }, t);
  v = (await call('GET', `/api/circles/${slug}`, null, owner)).body;
  assert.equal(v.handoffs.spark_amplifier.hidden, true);
  await call('POST', `/api/circles/${slug}/handoff`, { ratings: { spark_amplifier: { 1: 5, 2: 4, 3: 3, 4: 2 } } }, members[1]);
  v = (await call('GET', `/api/circles/${slug}`, null, owner)).body;
  assert.equal(v.handoffs.spark_amplifier.weakest, 4);

  const col = Object.fromEntries(I.COLLECTIVE_ITEMS.map((i) => [i.id, 5]));
  for (const t of [owner, ...members.slice(0, 2)]) assert.equal((await call('POST', `/api/circles/${slug}/collective`, { answers: col }, t)).status, 201);
  v = (await call('GET', `/api/circles/${slug}`, null, owner)).body;
  assert.ok(v.capacityVsPerformed);

  const org = (await call('GET', `/api/circles/${slug}/org`, null, owner)).body;
  assert.equal(org.circles[0].displayed, true);
});

test('history lets a person compare with their previous self', async () => {
  const t = await person('H');
  await call('POST', '/api/assessments', { depth: 'standard', quick: quick(), graded: graded(() => 2) }, t);
  await call('POST', '/api/assessments', { depth: 'standard', quick: quick(), graded: graded(() => 4) }, t);
  const me = (await call('GET', '/api/me', null, t)).body;
  assert.equal(me.history.length, 1);
  assert.equal(me.history[0].practice.spark, 2);
  assert.equal(me.practice.spark.level, 4);
});

test('settings, no-store, compression, circle readiness and team extras', async () => {
  const t = await person('S');
  assert.equal((await call('PUT', '/api/me/settings', { humor: 'yes' }, t)).status, 400);
  assert.equal((await call('PUT', '/api/me/settings', { humor: true }, t)).status, 200);
  assert.equal((await call('PUT', '/api/me/settings', { edition: 'chakra' }, t)).status, 400);
  assert.equal((await call('PUT', '/api/me/settings', { edition: 'spectrum' }, t)).body.edition, 'spectrum');
  const r = await call('GET', '/api/me', null, t);
  assert.equal(r.body.person.humor, true);
  assert.equal(r.body.person.edition, 'spectrum');
  assert.equal(r.headers.get('cache-control'), 'no-store');
  const big = await fetch(base + '/js/charts.js', { headers: { 'accept-encoding': 'gzip' } });
  assert.equal(big.headers.get('content-encoding'), 'gzip');

  // Owner plus four Deep members, all counted: map opens, pressure shift appears, divergence is a count.
  await call('POST', '/api/trial/start', null, t);
  const ctx = (f) => Object.fromEntries(I.CONTEXT_ITEMS.map((c) => [c.id, f(c)]));
  const deepBody = { depth: 'deep', quick: quick(), graded: graded((g) => lvl[g.role]), context: ctx((c) => (c.context === 'pressure' && c.role === 'ground' ? 6 : 2)) };
  await call('POST', '/api/assessments', deepBody, t);
  const { slug } = (await call('POST', '/api/circles', { name: 'Deep team', type: 'Family' }, t)).body;
  const codeStr = (await call('GET', `/api/circles/${slug}`, null, t)).body.join_code;
  for (const n of ['a', 'b', 'c', 'd']) {
    const m = await person(n);
    await call('POST', '/api/assessments', deepBody, m);
    await call('POST', '/api/circles/join', { code: codeStr, visibility: 'aggregate' }, m);
  }
  const v = (await call('GET', `/api/circles/${slug}`, null, t)).body;
  assert.equal(v.mapMode, 'aggregate');
  assert.equal(v.pressure.n, 5);
  assert.equal(v.pressure.shift.ground, 4);
  assert.equal(typeof v.divergent, 'number');
  assert.equal(v.flicker.hidden, true, 'flicker needs 3 members with 2 months of pulses');
  // Two months of swinging pulses for three members makes the flicker visible.
  const db = srv.db;
  const vals = (x) => JSON.stringify(Object.fromEntries(I.PULSE_ITEMS.map((i) => [i.id, x])));
  for (const n of ['a', 'b', 'c']) {
    const id = (await db.q('SELECT id FROM people WHERE name=? ORDER BY id DESC LIMIT 1', n)).id;
    await db.run('INSERT INTO pulses(person_id,month,values_json) VALUES(?,?,?)', id, '2026-01', vals(1));
    await db.run('INSERT INTO pulses(person_id,month,values_json) VALUES(?,?,?)', id, '2026-02', vals(5));
  }
  const v2 = (await call('GET', `/api/circles/${slug}`, null, t)).body;
  assert.equal(v2.flicker.n, 3);
  assert.equal(v2.flicker.swing, 4);
  const me = (await call('GET', '/api/me', null, t)).body;
  assert.equal(me.circles[0].ready, true);
  assert.equal(me.circles[0].members, 5);
});

test('live psychometrics: computes with enough data, refuses without it', async () => {
  const PM = await import('../lib/fc/psychometrics');
  const db = new Db(await pgliteBackend(), 'fc3');
  // 120 synthetic people: each function driven by one latent level plus item noise, so alpha should be high.
  let seed = 7; const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  const gauss = () => Math.sqrt(-2 * Math.log(rnd() + 1e-12)) * Math.cos(2 * Math.PI * rnd());
  for (let i = 0; i < 120; i++) {
    const pid = (await db.run("INSERT INTO people(name,owner_token,terms_accepted,created) VALUES(?,?,?,?) RETURNING id", 'p' + i, 't' + i, '2026-01-01', '2026-01-01')).lastInsertRowid;
    const aid = (await db.run("INSERT INTO assessments(person_id,depth,created) VALUES(?,?,?) RETURNING id", pid, 'standard', '2026-01-01')).lastInsertRowid;
    const lat = Object.fromEntries(I.ROLES.map((r) => [r, 3 + 1.2 * gauss()]));
    for (const g of I.GRADED) await db.run('INSERT INTO responses VALUES(?,?,?)', aid, g.id, Math.max(0, Math.min(6, Math.round(lat[g.role] + 0.7 * gauss()))));
  }
  const p = await PM.compute(db);
  await db.close();
  assert.equal(p.n_people_graded, 120);
  assert.ok(p.alpha.spark.value > 0.8, `alpha ${p.alpha.spark.value}`);
  assert.equal(p.selfOther.spark.insufficient, true);
  assert.equal(p.retest.spark.insufficient, true);
  assert.equal(p.norms.spark.insufficient, true);
  assert.ok(PM.summarize(p).includes('Internal consistency'));
  assert.ok(Math.abs(PM.icc1([[1, 1, 1], [5, 5, 5], [3, 3, 3]]) - 1) < 1e-9, 'perfect agreement gives ICC 1');
  assert.equal(PM.percentile({ sorted: [1, 2, 3, 4], n: 4 }, 3), 50);
  const r = await call('GET', '/api/admin/psychometrics', null, { 'x-admin-key': 'k' });
  assert.equal(r.status, 200);
  assert.ok(r.body.summary.includes('Norms'));
  assert.equal((await call('GET', '/api/admin/psychometrics', null, { 'x-admin-key': 'wrong' })).status, 403);
});

test('pulse, friction, delete', async () => {
  const t = await person('P');
  const vals = Object.fromEntries(I.PULSE_ITEMS.map((i) => [i.id, 3]));
  assert.equal((await call('POST', '/api/pulse', { values: vals }, t)).status, 201);
  assert.equal((await call('GET', '/api/me', null, t)).body.pulses.length, 1);
  const f = (await call('GET', '/api/tools/friction?minutes=30&people=10&weeks=4&rate=100')).body;
  assert.equal(f.hours, 20);
  assert.equal((await call('DELETE', '/api/me', null, t)).status, 200);
  assert.equal((await call('GET', '/api/me', null, t)).status, 401);
});

test('evidence rules: range floor and confidence-tested gaps', () => {
  assert.ok(Math.abs(S.levelWithRange([4, 4, 4, 4, 4, 4]).range[1] - 4 - S.RANGE_FLOOR) < 1e-9, 'identical answers still get an honest range');
  const seen = { ready: true, overall: Object.fromEntries(I.ROLES.map((r) => [r, { k: 3, level: 3, spread: 2.4, mixed: true }])) };
  const matched = Object.fromEntries(I.ROLES.map((r) => [r, 4.2]));
  const g = S.gapReport({ matched, seen });
  assert.ok(g.practiceVsSeen.every((x) => x.label !== 'unlanded'), 'a 1.2 gap with scattered reviewers is not a confident flag');
  const seen2 = { ready: true, overall: Object.fromEntries(I.ROLES.map((r) => [r, { k: 5, level: 2.0, spread: 0.3, mixed: false }])) };
  assert.ok(S.gapReport({ matched, seen: seen2 }).practiceVsSeen.every((x) => x.label === 'unlanded' && x.confident));
});

test('team map switches to norm cuts when norms exist', () => {
  const sorted = Array.from({ length: 300 }, (_, i) => (i / 300) * 6);
  const norms = Object.fromEntries(I.ROLES.map((r) => [r, { n: 300, sorted }]));
  const cuts = S.normCuts(norms);
  assert.ok(Math.abs(cuts.spark - 4.2) < 0.01);
  const team = [{ spark: 4.1 }, { spark: 4.1 }, { spark: 2 }];
  assert.equal(S.teamMap(team).spark.reading, 'Covered');
  assert.equal(S.teamMap(team, {}, cuts).spark.reading, 'Borrowed', 'lenient 4.1s are not strong against norms');
  assert.equal(S.normCuts({ spark: { insufficient: true } }), null);
});

test('scoring: bands and team readings follow the spec', () => {
  assert.equal(S.band(1.45), 'Available');
  assert.equal(S.band(5), 'Signature');
  assert.equal(S.teamReading([4.2, 4.5]).reading, 'Covered');
  assert.equal(S.teamReading([4.2, 2]).reading, 'Thin');
  assert.equal(S.teamReading([3.5, 2]).reading, 'Borrowed');
  assert.equal(S.teamReading([2.5, 1]).reading, 'Missing');
  assert.ok(S.teamReading([5, 5.5, 6]).crowded);
});

test('copy rules: no em dashes or italics in shipped front end and items', () => {
  const root = path.join(here, '..');
  const js = fs.readdirSync(path.join(root, 'public/js'), { recursive: true }).filter((f) => f.endsWith('.js')).map((f) => `public/js/${f}`);
  assert.ok(js.length >= 8, 'front end modules present');
  const files = ['lib/fc/index-html.ts', 'public/styles.css', 'lib/fc/items.ts', ...js].map((f) => path.join(root, f));
  for (const f of files) {
    const s = fs.readFileSync(f, 'utf8');
    assert.ok(!s.includes('—'), `${f} has an em dash`);
    assert.ok(!/font-style:\s*italic|<em>|<i>/.test(s), `${f} has italics`);
    assert.ok(!s.includes('manus.space'), `${f} links to manus.space`);
  }
});

test('assessment front end: setting labels, scroll to top, longer build wait', () => {
  const s = fs.readFileSync(path.join(here, '..', 'public/js/views/assessment.js'), 'utf8');
  assert.ok(s.includes('`Setting ${A.page + 1} of ${pages.length}`'), 'Setting n of N label');
  assert.ok(s.includes('Same five statements, in a different setting. Answer each for that situation.'));
  assert.equal(s.split("window.scrollTo({ top: 0, behavior: 'auto' })").length - 1, 2, 'scroll in quick and paged steps');
  assert.ok(s.includes('reduceMotion() ? 0 : 4000'), 'build wait 4000ms, 0 with reduced motion');
});
