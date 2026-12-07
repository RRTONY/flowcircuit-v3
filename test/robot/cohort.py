"""Robot cohort: runs a RampRate-sized study end to end against the real server before any real person is invited.

  python3 test/robot/cohort.py                       # local server on a throwaway database
  BASE_URL=https://host/flow-circuit ADMIN_KEY=... python3 test/robot/cohort.py --live   # against a deployed server

Live mode creates a study named "Robot check (delete)", runs 3 participants through it, checks every step, then
withdraws them and closes the study, so nothing the robot made remains in any export.
"""
import json, os, random, sqlite3, subprocess, sys, time, urllib.request, urllib.error, concurrent.futures as cf
HERE = os.path.dirname(os.path.abspath(__file__)); APP = os.path.abspath(os.path.join(HERE, '..', '..'))
LIVE = '--live' in sys.argv
if LIVE:
    B = os.environ['BASE_URL'].rstrip('/'); KEY = os.environ['ADMIN_KEY']; srv = None; DB = None
else:
    DB = '/tmp/fc-cohort.db'
    for f in (DB, DB + '-wal', DB + '-shm'):
        if os.path.exists(f): os.remove(f)
    KEY = 'cohort'; PORT = 4031; B = f'http://127.0.0.1:{PORT}/flow-circuit'
    srv = subprocess.Popen(['node', 'server/index.js'], cwd=APP, env={**os.environ, 'PORT': str(PORT), 'DB_PATH': DB, 'ADMIN_KEY': KEY}, stdout=subprocess.DEVNULL, stderr=subprocess.STDOUT)
    time.sleep(1.2)

R = {'checks': 0, 'fail': []}
def check(c, m):
    R['checks'] += 1
    if not c: R['fail'].append(m); print('  !! FAIL', m, flush=True)
def api(method, path, body=None, tok=None, admin=False, raw=False):
    h = {'content-type': 'application/json'}
    if tok: h['x-owner-token'] = tok
    if admin: h['x-admin-key'] = KEY
    req = urllib.request.Request(f'{B}/api{path}', method=method, data=None if body is None else json.dumps(body).encode(), headers=h)
    try:
        with urllib.request.urlopen(req, timeout=30) as r:
            data = r.read(); return r.status, (data.decode() if raw else json.loads(data or b'{}'))
    except urllib.error.HTTPError as e:
        d = e.read(); return e.code, (d.decode() if raw else json.loads(d or b'{}'))

try:
    cfg = api('GET', '/config')[1]
    GRADED = [g['id'] if isinstance(g, dict) else g for g in cfg.get('graded', [])] or None
    st, info = api('GET', '/study/NOPE')
    check(st == 404, 'unknown study code gives a clear 404')
    random.seed(7)
    roles = ['spark', 'amplifier', 'filter', 'ground', 'conductor']
    items = [f'{r}{i}' for r in roles for i in range(1, 7)]
    matched = [f'{r}{i}' for r in roles for i in range(1, 4)]
    quick = [{'first': roles[i % 5], 'second': roles[(i + 1) % 5]} for i in range(12)]

    st, s = api('POST', '/admin/studies', {'name': 'Robot check (delete)' if LIVE else 'RampRate pilot (robot)', 'org': 'RampRate'}, admin=True)
    check(st == 201, 'coordinator creates a study'); code = s['code']
    st, info = api('GET', f'/study/{code}'); consent = info['consentVersion']
    check(len(info['ipip']) == 20, 'study serves the 20 Mini-IPIP items')

    N, TEAM = (3, 3) if LIVE else (12, 4)
    # Launch burst: everyone opens the invite at once from one office network.
    with cf.ThreadPoolExecutor(12) as ex:
        res = list(ex.map(lambda i: api('POST', '/people', {'name': f'Robot {i + 1}', 'accept_terms': True}), range(N)))
    check(all(r[0] == 201 for r in res), f'launch burst: {N} sign-ups at once, none refused ({[r[0] for r in res]})')
    people = [{'name': f'Robot {i + 1}', 'tok': r[1]['owner_token'], 'lat': {x: random.gauss(0, 1) for x in roles}} for i, r in enumerate(res)]

    for p in people:
        st, _ = api('POST', f'/study/{code}/enroll', {'consent': True, 'consentVersion': consent, 'demographics': {'level': random.choice(['Individual contributor', 'Manager'])}}, p['tok'])
        check(st == 201, f"{p['name']} enrolls with consent")
        me = api('GET', '/me', tok=p['tok'])[1]
        check(me['study'][0]['next'] == 'standard', 'first study step is Standard')
        check(me['person']['access']['ok'] and me['person']['access']['plan'] == 'study', 'study participants get access without a trial')
        graded = {it: max(0, min(6, round(3.6 + 1.2 * p['lat'][it[:-1]] + random.gauss(0, .8)))) for it in items}
        st, _ = api('POST', '/assessments', {'depth': 'standard', 'quick': quick, 'graded': graded}, p['tok'])
        check(st == 201, 'Standard saved')
        st, _ = api('POST', f'/study/{code}/ipip', {'answers': {f'{t}{i}': random.randint(1, 5) for t in 'eacno' for i in range(1, 5)}}, p['tok'])
        check(st == 200, 'Mini-IPIP saved')

    # Teams: the first member makes the circle, the rest join it, everyone links it to the study.
    teams = [people[i:i + TEAM] for i in range(0, N, TEAM)]
    for ti, team in enumerate(teams):
        st, c = api('POST', '/circles', {'name': f'Robot team {ti + 1}', 'type': 'Work team'}, team[0]['tok'])
        check(st == 201, f'team {ti + 1} circle created by a study participant (no trial needed)')
        view = api('GET', f"/circles/{c['slug']}", tok=team[0]['tok'])[1]
        jc = view.get('code') or view.get('join_code') or view.get('joinCode')
        for p in team[1:]:
            st, _ = api('POST', '/circles/join', {'code': jc, 'visibility': 'named'}, p['tok']); check(st == 201, 'member joins circle')
        api('PUT', f"/circles/{c['slug']}/visibility", {'visibility': 'named'}, team[0]['tok'])
        for p in team:
            st, _ = api('POST', f'/study/{code}/team', {'slug': c['slug']}, p['tok']); check(st == 200, 'team linked to study')
            api('POST', f"/circles/{c['slug']}/handoff", {'ratings': {h: {str(n): random.randint(2, 6) for n in range(1, 7)} for h in ['spark_amplifier', 'amplifier_filter', 'filter_ground', 'conductor']}}, p['tok'])
        team[0]['slug'] = c['slug']

    # Five reviewers each, all from the same office network, all at once.
    def review(args):
        tok_link, k = args
        return api('POST', f'/360/{tok_link}', {'tag': 'peer', 'answers': {m: random.randint(1, 6) for m in matched}, 'nonce': f'robot-{tok_link[:6]}-{k}-' + 'x' * 12})
    links = []
    for p in people:
        st, l = api('POST', '/me/link', tok=p['tok']); check(st in (200, 201), 'reviewer link made'); links.append(l['token'])
    with cf.ThreadPoolExecutor(16) as ex:
        rr = list(ex.map(review, [(t, k) for t in links for k in range(5)]))
    check(all(r[0] == 201 for r in rr), f'{len(rr)} reviews from one network, none refused ({sorted(set(r[0] for r in rr))})')
    for p in people:
        me = api('GET', '/me', tok=p['tok'])[1]
        check(me['seen']['ready'], 'Seen opens after reviews')
        check([x['id'] for x in me['study'][0]['steps'] if not x['done']] == ['retest'], f"only the retest is left for {p['name']}")

    # Managers rate each team, first round and 90 days. A reused link is refused.
    for ti, team in enumerate(teams):
        for wave in ('t0', 't90'):
            st, l = api('POST', f'/admin/studies/{code}/outcome-link', {'slug': team[0]['slug'], 'wave': wave}, admin=True)
            st, _ = api('POST', f"/study/outcome/{l['token']}", {'ratings': {o: random.randint(3, 7) for o in ['o_deliver', 'o_quality', 'o_adapt', 'o_ideas', 'o_people', 'o_overall']}, 'objective': {'pct_on_plan': random.randint(60, 98)}})
            check(st == 200, f'manager rating saved, team {ti + 1} {wave}')
        st, _ = api('POST', f"/study/outcome/{l['token']}", {'ratings': {o: 5 for o in ['o_deliver', 'o_quality', 'o_adapt', 'o_ideas', 'o_people', 'o_overall']}})
        check(st == 400, 'a manager link works once')

    # Retests: local only, by moving the first assessment back 35 days in the database.
    if not LIVE:
        db = sqlite3.connect(DB)
        db.execute("UPDATE assessments SET created=date(created,'-35 days')"); db.execute("UPDATE study_participants SET enrolled=date(enrolled,'-35 days')"); db.commit(); db.close()
        for p in people[::2]:
            graded = {it: max(0, min(6, round(3.6 + 1.2 * p['lat'][it[:-1]] + random.gauss(0, .8)))) for it in items}
            api('POST', '/assessments', {'depth': 'standard', 'quick': quick, 'graded': graded}, p['tok'])
            me = api('GET', '/me', tok=p['tok'])[1]
            check(me['study'][0]['next'] is None, f"{p['name']} completes every study step after the retest")

    st, prog = api('GET', f'/admin/studies/{code}/progress', admin=True)
    check(prog['enrolled'] == N and prog['standardDone'] == N and prog['ipipDone'] == N and prog['fivePlusReviewers'] == N, f'dashboard counts match ({prog})')
    check(prog['teamsWith3'] == len(teams) and prog['outcomesT0'] == len(teams) and prog['outcomesT90'] == len(teams), 'dashboard counts teams and outcomes')
    if not LIVE: check(prog['retestsDone'] == len(people[::2]), 'dashboard counts retests')

    st, csv_people = api('GET', f'/admin/studies/{code}/export?format=csv', admin=True, raw=True)
    st2, csv_teams = api('GET', f'/admin/studies/{code}/export?format=csv&table=teams', admin=True, raw=True)
    check(st == 200 and st2 == 200, 'both CSV exports download')
    check(not any(p['name'] in csv_people for p in people), 'no names in the people export')
    check('level' not in csv_people.split('\n')[0], 'small cohort: demographics held back until 30 people')
    check(api('GET', f'/admin/studies/{code}/export', admin=False)[0] in (403, 404), 'export refuses without the coordinator key')

    if not LIVE:
        out = '/tmp/fc-cohort'; os.makedirs(out, exist_ok=True)
        open(f'{out}/people.csv', 'w').write(csv_people); open(f'{out}/teams.csv', 'w').write(csv_teams)
        a = subprocess.run([sys.executable, os.path.join(APP, 'validation/pilot/analyze.py'), f'{out}/people.csv', f'{out}/teams.csv'], capture_output=True, text=True)
        check(a.returncode == 0, 'analysis runs on the real export without errors' + ('' if a.returncode == 0 else ': ' + a.stderr[-600:]))
        res = json.load(open(f'{out}/pilot_results.json')) if a.returncode == 0 else {}
        check(res.get('n_people') == N and len(res.get('decisions', [])) > 0, 'analysis reads every participant and applies the decision rules')

    # Pages: the screens real people will open load cleanly in a real browser, with no script errors.
    try:
        from playwright.sync_api import sync_playwright
        with sync_playwright() as pw:
            br = pw.chromium.launch(**({'executable_path': os.environ['CHROME']} if os.environ.get('CHROME') else {}), args=['--no-sandbox'])
            pg = br.new_page(viewport={'width': 390, 'height': 844}); errs = []
            pg.on('pageerror', lambda e: errs.append(str(e)))
            pg.on('console', lambda m: errs.append(m.text) if m.type == 'error' and 'status of 40' not in m.text else None)
            for path, sel in [('/', 'h1'), (f'/study/{code}', '#jf'), ('/study-admin', '#ak'), ('/how-scoring-works', '#evidence')]:
                pg.goto(B + path); pg.wait_for_selector(sel, timeout=15000)
                check(pg.evaluate('document.documentElement.scrollWidth') <= 390, f'{path} fits a phone screen')
            check(pg.evaluate("document.fonts.check('500 40px \"Cormorant Garamond\"')"), 'self-hosted fonts load')
            check(not errs, f'no browser errors ({errs[:3]})')
            br.close()
    except ImportError:
        print('  (playwright not installed: page checks skipped)')

    # Leaving: one person withdraws, then (live) everyone, so the robot leaves nothing behind.
    leavers = people if LIVE else people[:1]
    for p in leavers:
        st, _ = api('POST', f'/study/{code}/withdraw', {}, p['tok']); check(st == 200, 'withdrawal works')
    ex = api('GET', f'/admin/studies/{code}/export', admin=True)[1]
    check(len(ex['people']) == N - len(leavers), 'withdrawn people are gone from the export')
    if LIVE:
        api('PUT', f'/admin/studies/{code}/status', {'status': 'closed'}, admin=True)
        for p in people: api('DELETE', '/me', tok=p['tok'])
finally:
    if srv: srv.terminate()

print(f"\n==== COHORT ROBOT ({'live' if LIVE else 'local'}) ====\nchecks: {R['checks']}\nfailures: {json.dumps(R['fail'], indent=1)}")
sys.exit(1 if R['fail'] else 0)
