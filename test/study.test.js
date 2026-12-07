import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createApp } from '../server/app.js';
import * as I from '../server/items.js';
import { MINI_IPIP, CONSENT_VERSION, OUTCOME_ITEMS } from '../server/study.js';

let server, base, app;
const B = '/flow-circuit', ADMIN = { 'x-admin-key': 'k' };
before(async () => { app = createApp({ dbPath: ':memory:', basePath: B, adminKey: 'k' }); await new Promise((r) => { server = app.listen(0, r); }); base = `http://127.0.0.1:${server.address().port}${B}`; });
after(() => server.close());
async function call(method, url, body, h) {
  const headers = { 'content-type': 'application/json', ...(typeof h === 'string' ? { 'x-owner-token': h } : h) };
  const r = await fetch(base + url, { method, headers, body: body ? JSON.stringify(body) : undefined });
  const ct = r.headers.get('content-type') || '';
  return { status: r.status, body: ct.includes('json') ? await r.json() : await r.text() };
}
const person = async (n) => (await call('POST', '/api/people', { name: n, accept_terms: true })).body.owner_token;
const quick = () => I.QUICK.map((_, i) => ({ first: I.ROLES[i % 5], second: I.ROLES[(i + 1) % 5] }));
const graded = () => Object.fromEntries(I.GRADED.map((g) => [g.id, 4]));
const ipip = () => Object.fromEntries(MINI_IPIP.map((it) => [it.id, 4]));

test('study: enroll with consent, measures, team link, progress, export, withdrawal', async () => {
  assert.equal((await call('POST', '/api/admin/studies', { name: 'Pilot' }, { 'x-admin-key': 'no' })).status, 403);
  const { code } = (await call('POST', '/api/admin/studies', { name: 'FlowCircuit pilot', org: 'Acme' }, ADMIN)).body;
  const info = (await call('GET', `/api/study/${code}`)).body;
  assert.equal(info.ipip.length, 20);

  const t = await person('Ana');
  assert.equal((await call('POST', `/api/study/${code}/enroll`, { consent: false }, t)).status, 400, 'consent required');
  assert.equal((await call('POST', `/api/study/${code}/enroll`, { consent: true, consentVersion: CONSENT_VERSION, demographics: { age_band: '25 to 34', gender: 'not a choice' } }, t)).status, 201);
  let me = (await call('GET', '/api/me', null, t)).body;
  assert.equal(me.study[0].next, 'standard');
  assert.equal(me.person.access.plan, 'study', 'participants keep access for the whole study, past the 30-day trial');

  await call('POST', '/api/assessments', { depth: 'standard', quick: quick(), graded: graded() }, t);
  assert.equal((await call('POST', `/api/study/${code}/ipip`, { answers: { e1: 9 } }, t)).status, 400);
  assert.equal((await call('POST', `/api/study/${code}/ipip`, { answers: ipip() }, t)).status, 200);
  await call('POST', '/api/trial/start', {}, t);
  const circ = (await call('POST', '/api/circles', { name: 'Team A', type: 'Work team' }, t)).body;
  assert.equal((await call('POST', `/api/study/${code}/team`, { slug: circ.slug }, t)).status, 200);
  me = (await call('GET', '/api/me', null, t)).body;
  assert.equal(me.study[0].next, 'reviewers');

  const link = (await call('POST', `/api/admin/studies/${code}/outcome-link`, { slug: circ.slug, wave: 't0' }, ADMIN)).body;
  const form = (await call('GET', `/api/study/outcome/${link.token}`)).body;
  assert.equal(form.items.length, 6);
  const ratings = Object.fromEntries(OUTCOME_ITEMS.map((it) => [it.id, 6]));
  assert.equal((await call('POST', `/api/study/outcome/${link.token}`, { ratings, objective: { pct_on_plan: 140 } })).status, 400);
  assert.equal((await call('POST', `/api/study/outcome/${link.token}`, { ratings, objective: { pct_on_plan: 85 } })).status, 200);
  assert.equal((await call('POST', `/api/study/outcome/${link.token}`, { ratings })).status, 400, 'one rating per link');

  const prog = (await call('GET', `/api/admin/studies/${code}/progress`, null, ADMIN)).body;
  assert.equal(prog.enrolled, 1); assert.equal(prog.standardDone, 1); assert.equal(prog.ipipDone, 1); assert.equal(prog.outcomesT0, 1);
  const ex = (await call('GET', `/api/admin/studies/${code}/export`, null, ADMIN)).body;
  const row = ex.people[0];
  assert.match(row.pid, /^P[0-9a-f]{10}$/); assert.match(row.team, /^T[0-9a-f]{10}$/);
  assert.equal(row.age_band, undefined, 'demographics held back in a cohort under 30'); assert.equal(ex.demographicsHeld, true);
  const stored = JSON.parse(app.locals.db.prepare('SELECT demographics_json d FROM study_participants').get().d);
  assert.equal(stored.age_band, '25 to 34'); assert.equal(stored.gender, undefined, 'invalid demographic dropped');
  assert.equal(row.ipip_e1, 4); assert.equal(row[`t1_${I.GRADED[0].id}`], 4);
  assert.ok(!JSON.stringify(ex).includes('Ana'), 'no names in export');
  assert.equal(ex.teams[0].t0_pct_on_plan, 85);
  const csv = (await call('GET', `/api/admin/studies/${code}/export?format=csv`, null, ADMIN)).body;
  assert.ok(csv.startsWith('pid,'));

  assert.equal((await call('POST', `/api/study/${code}/withdraw`, {}, t)).status, 200);
  const ex2 = (await call('GET', `/api/admin/studies/${code}/export`, null, ADMIN)).body;
  assert.equal(ex2.people.length, 0, 'withdrawn people leave every export');
  assert.equal(app.locals.db.prepare('SELECT COUNT(*) n FROM study_measures').get().n, 0, 'withdrawal deletes study data');
});

test('study: deleting an account withdraws from studies', async () => {
  const { code } = (await call('POST', '/api/admin/studies', { name: 'S2' }, ADMIN)).body;
  const t = await person('Bo');
  await call('POST', `/api/study/${code}/enroll`, { consent: true, consentVersion: CONSENT_VERSION }, t);
  await call('POST', `/api/study/${code}/ipip`, { answers: ipip() }, t);
  assert.equal((await call('DELETE', '/api/me', null, t)).status, 200);
  assert.equal((await call('GET', `/api/admin/studies/${code}/export`, null, ADMIN)).body.people.length, 0);
  await call('PUT', `/api/admin/studies/${code}/status`, { status: 'closed' }, ADMIN);
  const t2 = await person('Cy');
  assert.equal((await call('POST', `/api/study/${code}/enroll`, { consent: true, consentVersion: CONSENT_VERSION }, t2)).status, 400, 'closed studies do not enroll');
});
