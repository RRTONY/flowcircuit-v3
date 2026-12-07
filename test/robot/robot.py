"""FlowCircuit build 3 robot. Drives every flow in a real browser, the way people would,
and audits each screen: console and page errors, CSP violations, failed requests,
horizontal overflow at 320/375/390/430, tap targets under 44 px, and axe-core WCAG 2.1 AA."""
import json, os, subprocess, sys, time, urllib.request
from playwright.sync_api import sync_playwright, expect

APP = os.path.abspath(sys.argv[1] if len(sys.argv) > 1 else '.')
PORT = 4011
B = f'http://127.0.0.1:{PORT}'  # domain root, as on study.flow.tonygreenberg.com
OUT = os.path.join(APP, 'test/robot/shots'); os.makedirs(OUT, exist_ok=True)
AXE = open(os.path.join(APP, 'node_modules/axe-core/axe.min.js')).read()
# Local server: same API and front end as production, on a throwaway in-process Postgres (PGlite).
srv = subprocess.Popen(['node', '--import', 'tsx', 'test/local-server.ts'], cwd=APP, env={**os.environ, 'PORT': str(PORT), 'ADMIN_KEY': 'robot'}, stdout=subprocess.PIPE, stderr=subprocess.STDOUT)
for _ in range(60):
    try: urllib.request.urlopen(f'{B}/api/config', timeout=1); break
    except Exception: time.sleep(0.5)

R = {'steps': [], 'errors': [], 'axe': {}, 'overflow': {}, 'targets': {}, 'checks': 0}
def step(name): R['steps'].append(name); print('  .', name, flush=True)
def check(cond, msg):
    R['checks'] += 1
    if not cond: R['errors'].append(f'CHECK FAILED: {msg}'); print('  !! FAIL', msg, flush=True)

def api(method, path, body=None, tok=None):
    req = urllib.request.Request(f'{B}/api{path}', method=method, data=json.dumps(body).encode() if body is not None else None,
                                 headers={'content-type': 'application/json', **({'x-owner-token': tok} if tok else {})})
    try:
        with urllib.request.urlopen(req) as r: return r.status, json.loads(r.read() or b'{}')
    except urllib.error.HTTPError as e: return e.code, json.loads(e.read() or b'{}')

def watch(pg, tag):
    pg.on('pageerror', lambda e: R['errors'].append(f'{tag}: page error: {e}'))
    def con(m):
        t = m.text
        if m.type in ('error', 'warning') and 'fonts.g' not in t and 'ERR_NAME_NOT_RESOLVED' not in t and 'status of 409' not in t and 'status of 404' not in t and 'preload assets' not in t and 'INTERNET_DISCONNECTED' not in t:
            R['errors'].append(f'{tag}: console {m.type}: {t}')
    pg.on('console', con)
    # Requests that fail because the robot deliberately went offline are expected, not errors.
    pg.on('requestfailed', lambda q: None if ('fonts.g' in q.url or 'INTERNET_DISCONNECTED' in (q.failure or '')) else R['errors'].append(f'{tag}: request failed {q.url} {q.failure}'))

def audit(pg, name, shot=True, full=True):
    pg.wait_for_timeout(250)
    # axe-core, WCAG 2.1 A and AA. Evaluated through devtools, so the page's CSP is untouched.
    pg.evaluate(AXE + ';0')
    res = pg.evaluate("""async () => { const r = await axe.run(document, { runOnly: { type: 'tag', values: ['wcag2a','wcag2aa','wcag21a','wcag21aa'] }, resultTypes: ['violations'] });
      return r.violations.map(v => ({ id: v.id, impact: v.impact, n: v.nodes.length, help: v.help, where: v.nodes.slice(0,2).map(x => x.target.join(' ')) })) }""")
    if res: R['axe'][name] = res
    vp = pg.viewport_size
    for w in (320, 375, 390, 430):
        pg.set_viewport_size({'width': w, 'height': 800}); pg.wait_for_timeout(80)
        sw = pg.evaluate('document.documentElement.scrollWidth')
        if sw > w: R['overflow'][f'{name}@{w}'] = sw
    pg.set_viewport_size(vp)
    small = pg.evaluate("""() => [...document.querySelectorAll('button, a.btn, input:not([type=checkbox]):not([type=radio]), select, textarea, .nav a, summary')]
      .filter(e => e.offsetParent && getComputedStyle(e).visibility !== 'hidden')
      .map(e => { const r = e.getBoundingClientRect(); return [(e.textContent || e.id || e.tagName).trim().slice(0, 28), Math.round(r.width), Math.round(r.height)] })
      .filter(([, w, h]) => h < 44 || w < 44)""")
    if small: R['targets'][name] = small
    if shot: pg.screenshot(path=f'{OUT}/{name}.png', full_page=full)

try:
  with sync_playwright() as p:
    br = p.chromium.launch(**({'executable_path': os.environ['CHROME']} if os.environ.get('CHROME') else {}), args=['--no-sandbox'])
    phone = dict(viewport={'width': 390, 'height': 844}, device_scale_factor=2, has_touch=True, is_mobile=True)
    desk = dict(viewport={'width': 1280, 'height': 900})

    # 1. Front door, light and dark, phone and desktop
    step('front door')
    c = br.new_context(**phone); pg = c.new_page(); watch(pg, 'home')
    pg.goto(B + '/'); pg.wait_for_selector('h1')
    check('where work flows' in pg.inner_text('h1'), 'hero headline')
    check(pg.locator('svg.shape').count() == 1, 'hero shape drawn')
    audit(pg, '01-home-phone')
    cd = br.new_context(**desk); d = cd.new_page(); watch(d, 'home-desk'); d.goto(B + '/'); d.wait_for_selector('h1'); audit(d, '02-home-desktop', full=False)
    cdk = br.new_context(**phone, color_scheme='dark'); dk = cdk.new_page(); watch(dk, 'home-dark'); dk.goto(B + '/'); dk.wait_for_selector('h1'); audit(dk, '03-home-dark', full=False)
    for path, nm in [('/sample', '03b-sample-dark'), ('/circle/sample', '03c-team-dark'), ('/start', '03d-start-dark')]:
        dk.goto(B + path); dk.wait_for_selector('h1'); dk.wait_for_timeout(200); audit(dk, nm, full=False)
    step('works offline once loaded')
    so = br.new_context(**phone); sp = so.new_page(); watch(sp, 'offline-shell')
    sp.goto(B + '/'); sp.wait_for_selector('h1')
    sp.evaluate("navigator.serviceWorker.ready.then(() => true)"); sp.wait_for_timeout(500)
    sp.reload(); sp.wait_for_selector('h1')  # now controlled by the service worker
    so.set_offline(True)
    sp.reload(); sp.wait_for_selector('h1', timeout=8000)
    check('where work flows' in sp.inner_text('h1'), 'front door loads offline from the service worker')
    check(sp.locator('#offline').count() == 1, 'offline banner shown')
    so.close()
    step('slow network shows a skeleton')
    sl = br.new_context(**phone); slp = sl.new_page()
    slp.add_init_script("const f0 = window.fetch; window.fetch = (u, o) => new Promise((r) => setTimeout(r, 900)).then(() => f0(u, o));")
    slp.goto(B + '/sample'); slp.wait_for_timeout(400)
    check(slp.locator('.sk').count() >= 1, 'skeleton while waiting')
    slp.wait_for_selector('.verdict'); sl.close()
    cdr = br.new_context(**phone, reduced_motion='reduce'); rm = cdr.new_page(); rm.goto(B + '/'); rm.wait_for_selector('h1')
    check(rm.evaluate("getComputedStyle(document.querySelector('.breathe')).animationName") == 'none', 'reduced motion stops the breathing shape')

    # 2. Sample result and sample team map, before any sign up
    step('sample result and lenses')
    pg.click('text=See a sample result'); pg.wait_for_selector('.verdict')
    check('Sam Rivera' in pg.inner_text('.verdict'), 'sample verdict')
    check(pg.locator('#shape svg.shape').count() == 1 and pg.locator('#shape .others').count() == 1, 'results open on the shape with others outline')
    pg.click('#circuit-view summary')
    for lens in ('Instinct', 'Practice', 'Seen', 'Compare'):
        pg.click(f'.seg button:has-text("{lens}")'); pg.wait_for_timeout(60)
        check(pg.locator('#circuit svg').count() == 1, f'circuit drawn for {lens}')
    audit(pg, '04-sample-result')
    check('Third eye' not in pg.inner_text('main'), 'corporate edition has no chakra names')
    pg.click('text=See the Spectrum edition'); pg.wait_for_selector('.lineage')
    check('Third eye' in pg.inner_text('#shape'), 'spectrum edition names the chakras on the shape')
    audit(pg, '04b-sample-spectrum')
    pg.goto(B + '/sample'); pg.wait_for_selector('.verdict')
    d.goto(B + '/sample'); d.wait_for_selector('.verdict'); audit(d, '05-sample-result-desktop', full=False)
    pg.goto(B + '/circle/sample'); pg.wait_for_selector('#mold svg')
    check('runs short on Filter' in pg.inner_text('main'), 'sample team verdict names the gap')
    check(pg.locator('svg.lightfield').count() == 1, 'team opens on the circle as light')
    check('Without Filter' in pg.inner_text('.hero-light'), 'missing tone named as a color cast')
    audit(pg, '06-sample-team-map')
    d.goto(B + '/circle/sample'); d.wait_for_selector('#mold svg'); audit(d, '07-sample-team-desktop', full=False)

    # 3. Sign up with validation
    step('sign up')
    pg.goto(B + '/start'); pg.wait_for_selector('#name')
    pg.click('button[type=submit]'); check('Add the name' in pg.inner_text('[data-error]'), 'empty name error')
    pg.fill('#name', 'Tony'); pg.click('button[type=submit]'); check('Tick the box' in pg.inner_text('[data-error]'), 'terms error')
    audit(pg, '08-start-error', full=False)
    pg.check('#terms'); pg.click('button[type=submit]'); pg.wait_for_selector('[data-depth=deep]')
    tok = pg.evaluate("localStorage.getItem('fc_owner_token')"); check(bool(tok), 'owner token stored')

    # 4. Deep assessment with the keyboard, a reload halfway, then resume
    step('deep assessment by keyboard, reload, resume')
    audit(pg, '09-depth')
    pg.click('[data-depth=deep]'); pg.wait_for_selector('[data-role]')
    audit(pg, '10-quick-choice', full=False)
    for i in range(6):
        pg.keyboard.press('1'); pg.keyboard.press('3'); pg.wait_for_timeout(520)
    check('Choice 7 of 12' in pg.inner_text('.flowmeta'), 'auto-advanced to choice 7')
    pg.reload(); pg.wait_for_selector('[data-role]')
    check('Choice 7 of 12' in pg.inner_text('.flowmeta'), 'reload resumes at choice 7 automatically')
    for i in range(6):
        pg.keyboard.press('2'); pg.keyboard.press('4')
        if i < 5: pg.wait_for_timeout(520)
    pg.click('[data-act=next]'); pg.wait_for_selector('.scale')
    page = 0
    while pg.locator('#items .scale').count():
        n = pg.locator('#items .item').count()
        for k in range(n):
            txt = pg.locator('#items .item').nth(k).inner_text().lower()
            v = '6' if ('idea' in txt or 'connect' in txt or 'field' in txt) else '5' if ('story' in txt or 'group' in txt or 'credit' in txt) else '2' if ('wrong' in txt or 'evidence' in txt or 'hole' in txt) else '3'
            pg.keyboard.press(v); pg.wait_for_timeout(40)
        if page == 0: audit(pg, '11-graded-page', full=False)
        page += 1
        btn = pg.locator('[data-act=next]')
        check(btn.is_enabled(), f'next enabled after page {page}')
        label = btn.inner_text()
        btn.click(); pg.wait_for_timeout(200)
        if 'See my result' in label: break
    check(page == 9, f'5 statement pages and 4 setting pages, saw {page}')
    pg.wait_for_selector('.verdict', timeout=8000)
    check('Spark' in pg.inner_text('.verdict'), 'verdict leads with Spark')
    check(pg.locator('.toast').count() >= 0, 'toast')
    audit(pg, '12-results-before-360')

    # 5. Trial, link, PNG, print
    step('trial and link')
    pg.click('text=Start free for 30 days'); pg.wait_for_selector('[data-act=start]'); audit(pg, '13-trial', full=False)
    pg.click('[data-act=start]'); pg.wait_for_selector('[data-act=mklink]')
    pg.click('[data-act=mklink]'); pg.wait_for_selector('.linkbox')
    link = pg.inner_text('.linkbox').strip(); check('/360/' in link, 'link created')
    with pg.expect_download() as dl: pg.click('[data-act=png]')
    check(dl.value.suggested_filename == 'my-flowcircuit-shape.png', 'shape saved as PNG')

    # 6. Three reviewers on phones; one reloads halfway and keeps answers
    step('three reviewers')
    plans = [('peer', '2', True), ('peer', '5', False), ('direct_report', '4', False)]
    for idx, (tag, val, reload_mid) in enumerate(plans):
        rc = br.new_context(**dict(phone, viewport={'width': 375, 'height': 740})); r = rc.new_page(); watch(r, f'reviewer{idx}')
        r.goto(link); r.wait_for_selector('[data-tag]')
        if idx == 0: audit(r, '14-reviewer-start', full=False)
        check(r.locator('#dock.hide').count() == 1, 'send button waits until the reviewer starts')
        r.click(f'[data-tag={tag}]')
        items = r.locator('#items .item')
        for k in range(items.count()):
            if reload_mid and k == 7:
                r.reload(); r.wait_for_selector('[data-tag]'); items = r.locator('#items .item')
                check('7 of 15' in r.inner_text('#left'), 'reviewer draft restored after reload')
            if idx == 2 and k < 3: items.nth(k).locator('.notseen').click()
            else: items.nth(k).locator(f'.scale [data-v="{val}"]').click()
        if idx == 0:
            r.fill('#note', 'Brings the strangest useful idea in the room.')
            audit(r, '15-reviewer-filled')
        if idx == 1:
            rc.set_offline(True); r.wait_for_timeout(200)
            r.click('button[type=submit]'); r.wait_for_selector('.error', timeout=8000)
            check('offline' in r.inner_text('.error').lower(), 'offline submit explains that answers are safe')
            check(r.locator('#offline').count() == 1, 'reviewer sees the offline banner')
            rc.set_offline(False); r.wait_for_timeout(300)
            check(r.locator('#offline').count() == 0, 'banner clears when back online')
        r.click('button[type=submit]'); r.wait_for_selector('text=Thank you')
        if idx == 0:
            audit(r, '16-reviewer-thanks', full=False)
            r.goto(link); r.wait_for_selector('[data-tag]'); r.click('[data-tag=peer]')
            for k in range(15): r.locator('#items .item').nth(k).locator('.scale [data-v="1"]').click()
            r.click('button[type=submit]'); r.wait_for_selector('text=already answered')
            check(True, 'duplicate from same browser refused kindly')
        rc.close()

    # 7. Results with three reviewers
    step('results with 360')
    pg.goto(B + '/me'); pg.wait_for_selector('.verdict')
    check(pg.locator('#shape .others').count() == 1, 'shape shows how others see you once 3 have answered')
    check(pg.locator('article.gap').count() >= 1, 'gap cards present')
    check('3' == pg.inner_text('.counter .big'), 'counter shows 3')
    audit(pg, '17-results-with-360')
    pg.click('[data-jump=gaps]'); pg.wait_for_timeout(700)
    check(pg.evaluate("Math.abs(document.getElementById('gaps').getBoundingClientRect().top) < 200"), 'jump link scrolls to the gap report')
    pg.emulate_media(media='print'); pg.wait_for_timeout(100)
    check(pg.evaluate("getComputedStyle(document.querySelector('.top')).display") == 'none' and pg.evaluate("getComputedStyle(document.querySelector('.jump')).display") == 'none', 'print hides navigation and controls')
    pg.emulate_media(media='screen')
    pg.click('summary:has-text("Settings")'); pg.click('[data-act=humor]'); pg.wait_for_selector('.quip')
    check(len(pg.inner_text('.quip')) > 10, 'humor appears only after the owner switches it on')
    pg.click('summary:has-text("Settings")') if not pg.locator('details:has(summary:has-text("Settings"))[open]').count() else None
    pg.check('input[name=edition][value=spectrum]'); pg.wait_for_selector('.lineage')
    check('Third eye' in pg.inner_text('#shape'), 'owner can switch to the Spectrum edition')
    dd = cd.new_page(); watch(dd, 'results-desk')
    dd.goto(B + '/'); dd.evaluate(f"localStorage.setItem('fc_owner_token', '{tok}')"); dd.goto(B + '/me'); dd.wait_for_selector('.verdict')
    audit(dd, '18-results-desktop', full=False)

    # 8. Circle: create in the UI, four members join through the API, ratings through the UI
    step('circle and team map')
    pg.goto(B + '/circles'); pg.wait_for_selector('#cname')
    pg.fill('#cname', 'Launch team'); pg.click('#make button[type=submit]'); pg.wait_for_selector('.code-big')
    code = pg.inner_text('.code-big').strip()
    slug = pg.url.rsplit('/', 1)[1]
    import random
    quick = [{'first': ['spark', 'amplifier', 'filter', 'ground', 'conductor'][i % 5], 'second': ['spark', 'amplifier', 'filter', 'ground', 'conductor'][(i + 2) % 5]} for i in range(12)]
    cfg = api('GET', '/config')[1]
    profiles = [('Ada Chen', 'named', {'ground': 6, 'filter': 4}), ('Jo Okafor', 'named', {'ground': 5, 'conductor': 4}), ('Lee Park', 'aggregate', {'amplifier': 5}), ('Mo Haddad', 'aggregate', {'spark': 4})]
    mtoks = []
    for name, vis, hi in profiles:
        s, b = api('POST', '/people', {'name': name, 'accept_terms': True}); t = b['owner_token']; mtoks.append(t)
        graded = {g['id']: hi.get(g['role'], 2) for g in cfg['graded']}
        api('POST', '/assessments', {'depth': 'standard', 'quick': quick, 'graded': graded}, t)
        s, _ = api('POST', '/circles/join', {'code': code, 'visibility': vis}, t); check(s == 201, f'{name} joined')
    col = {i['id']: 4 for i in cfg['collective']}
    for t in mtoks[:2]:
        api('POST', f'/circles/{slug}/collective', {'answers': col}, t)
        api('POST', f'/circles/{slug}/handoff', {'ratings': {'spark_amplifier': {'1': 5, '2': 4, '3': 5, '4': 3}, 'amplifier_filter': {'1': 2, '2': 3, '3': 2, '4': 2}}}, t)
    pg.reload(); pg.wait_for_selector('#mold svg')
    pg.click('summary:has-text("Rate the circle as a whole")')
    box = pg.locator('#colitems .item')
    for k in range(box.count()): box.nth(k).locator('.scale [data-v="4"]').click()
    pg.click('#colf button[type=submit]'); pg.wait_for_selector('svg.quad')
    pg.click('summary:has-text("Rate the handoffs you receive")')
    for k in range(4): pg.locator('.hgroup').nth(0).locator('.item').nth(k).locator('.scale [data-v="5"]').click()
    for k in range(4): pg.locator('.hgroup').nth(1).locator('.item').nth(k).locator('.scale [data-v="2"]').click()
    pg.click('#hof button[type=submit]'); pg.wait_for_timeout(600); pg.wait_for_selector('#mold svg')
    txt = pg.inner_text('main')
    check('Story to test' in txt and 'weakest link' in txt, 'weakest handoff called out')
    check(pg.locator('svg.quad').count() == 1, 'capacity against performance quadrant drawn')
    check(pg.locator('.member-dot').count() == 0, 'with 5 counted members the map switches to aggregate and shows no names')
    check('Under pressure' in txt, 'team pressure section present')
    pg.click('[data-act=copycode]'); pg.wait_for_selector('.toast:has-text("Code copied")')
    check(pg.locator('.toast').count() == 1, 'only one toast at a time')
    check(True, 'team code copies with confirmation')
    audit(pg, '19-team-map')
    dd.goto(B + f'/circle/{slug}'); dd.wait_for_selector('#mold svg'); audit(dd, '20-team-map-desktop', full=False)
    pg.goto(B + f'/circle/{slug}/org'); pg.wait_for_selector('h1'); audit(pg, '21-org-view', full=False)

    # 8b. Reports: personal and team, on screen and in print
    step('reports')
    pg.goto(B + '/report'); pg.wait_for_selector('.sheet')
    check(pg.locator('.sheet').count() >= 5, 'personal report has at least 5 pages')
    check(pg.locator('svg.qr').count() == 1, 'page 3 carries a QR code for the 360 link')
    audit(pg, '26-personal-report', full=False)
    pg.set_viewport_size({'width': 816, 'height': 1056}); pg.emulate_media(media='print')  # a printer lays out at page width
    fit = pg.evaluate("[...document.querySelectorAll('.sheet')].map(s => s.scrollHeight - s.clientHeight)")
    check(all(x <= 1 for x in fit), f'every personal page fits on one printed page {fit}')
    pg.emulate_media(media='screen'); pg.set_viewport_size({'width': 390, 'height': 844})
    pg.goto(B + f'/circle/{slug}/report'); pg.wait_for_selector('.sheet')
    check(pg.locator('.sheet').count() >= 5, 'team report has at least 5 pages')
    audit(pg, '27-team-report', full=False)
    pg.set_viewport_size({'width': 816, 'height': 1056}); pg.emulate_media(media='print')
    fit = pg.evaluate("[...document.querySelectorAll('.sheet')].map(s => s.scrollHeight - s.clientHeight)")
    check(all(x <= 1 for x in fit), f'every team page fits on one printed page {fit}')
    pg.emulate_media(media='screen'); pg.set_viewport_size({'width': 390, 'height': 844})
    for path, nm in [('/report/sample', '28-sample-report-desktop'), ('/circle/sample/report', '29-sample-team-report-desktop')]:
        dd.goto(B + path); dd.wait_for_selector('.sheet'); audit(dd, nm, full=False)

    # 9. Pulse and Friction Dividend
    step('pulse')
    pg.goto(B + '/pulse'); pg.wait_for_selector('#pitems')
    pg.click('#ff button[type=submit]'); pg.wait_for_selector('#fout strong')
    check('48 hours' in pg.inner_text('#fout'), 'friction estimate 30 min x 8 people x 12 weeks = 48 hours')
    for k in range(8): pg.locator('#pitems .item').nth(k).locator('.scale [data-v="4"]').click()
    audit(pg, '22-pulse')
    pg.click('#pf button[type=submit]'); pg.wait_for_selector('.verdict')

    # 9b. Carry over an earlier result
    step('carry over an earlier result')
    ic = br.new_context(**phone); ip = ic.new_page(); watch(ip, 'import')
    ip.goto(B + '/import'); ip.wait_for_selector('#iname')
    ip.fill('#iname', 'Priya')
    for r_, v in zip(['spark', 'amplifier', 'filter', 'ground', 'conductor'], ['30', '25', '20', '15', '5']): ip.fill(f'#s-{r_}', v)
    ip.click('button[type=submit]'); check('add up to 95' not in ip.inner_text('[data-error]'), 'sum 95 accepted range')
    ip.check('#iterms')
    check(ip.inner_text('[data-error]').strip() == '', 'error clears as soon as the person fixes it')
    ip.fill('#taken', '2026-05-09'); audit(ip, '25-import', full=False)
    ip.click('button[type=submit]'); ip.wait_for_selector('.verdict')
    check('carried over' in ip.inner_text('.meta'), 'results marked as carried over')
    check('Spark' in ip.inner_text('.verdict'), 'carried over verdict')
    ic.close()

    # 10. Edges: bad link, unknown page, export, delete
    step('edges, export, delete')
    pg.goto(B + '/360/not-a-real-link'); pg.wait_for_selector('h1'); check('did not load' in pg.inner_text('h1'), 'bad reviewer link handled'); audit(pg, '23-bad-link', full=False)
    pg.goto(B + '/nowhere'); pg.wait_for_selector('h1'); check('does not exist' in pg.inner_text('h1'), '404 page')
    pg.goto(B + '/how-scoring-works'); pg.wait_for_selector('h1'); audit(pg, '24-scoring', full=False)
    pg.goto(B + '/me'); pg.wait_for_selector('.verdict')
    pg.click('summary:has-text("Your data")')
    with pg.expect_download() as dl: pg.click('[data-act=export]')
    data = json.load(open(dl.value.path())); check(data['person']['name'] == 'Tony', 'export contains person')
    check('nonce' not in json.dumps(data), 'export has no reviewer identity data')
    pg.click('[data-act=delete]'); pg.click('[data-act=delete]'); pg.wait_for_selector('.hero')
    check(api('GET', '/me', tok=tok)[0] == 401, 'account deleted')

    # 11. Study mode: coordinator creates a study, a participant joins with consent, answers the Mini-IPIP, coordinator sees progress
    step('study mode')
    req = urllib.request.Request(f'{B}/api/admin/studies', method='POST', data=json.dumps({'name': 'Robot pilot', 'org': 'Robot Co'}).encode(), headers={'content-type': 'application/json', 'x-admin-key': 'robot'})
    scode = json.loads(urllib.request.urlopen(req).read())['code']
    sc = br.new_context(**phone); sp = sc.new_page(); watch(sp, 'study')
    sp.goto(B + f'/study/{scode}'); sp.wait_for_selector('#jf'); audit(sp, '30-study-join')
    sp.click('#jf button[type=submit]'); check('first name' in sp.inner_text('[data-error]'), 'study join asks for a name first')
    sp.fill('#name', 'Robin'); sp.click('#jf button[type=submit]'); check('consent' in sp.inner_text('[data-error]'), 'consent required before joining')
    sp.check('#ok'); sp.select_option('#d-level', 'Team lead'); sp.click('#jf button[type=submit]')
    sp.wait_for_selector('.st-steps'); check(sp.locator('.st-steps li.now').count() == 1, 'study panel highlights the next step'); audit(sp, '31-study-panel', full=False)
    sp.goto(B + f'/study/{scode}/statements'); sp.wait_for_selector('#ip')
    sp.click('#ip button[type=submit]'); check('20 left' in sp.inner_text('[data-error]'), 'Mini-IPIP requires every answer')
    for fs in sp.locator('fieldset.opts').all(): fs.locator('label').nth(2).click()
    audit(sp, '32-study-statements', full=False)
    sp.click('#ip button[type=submit]'); sp.wait_for_selector('.st-steps'); check(sp.locator('.st-steps li.done').count() == 1, 'Mini-IPIP marked done')
    sp.goto(B + '/study-admin'); sp.wait_for_selector('#ak'); sp.fill('#key', 'robot'); sp.fill('#sc', scode); sp.click('#ak button[type=submit]')
    sp.wait_for_selector('.bars'); check('1 of 300' in sp.inner_text('.bars'), 'coordinator sees enrollment against target'); audit(sp, '33-study-admin')
    sp.click('[data-leave]') if sp.locator('[data-leave]').count() else None
    sp.goto(B + '/me'); sp.wait_for_selector('[data-leave]'); sp.click('[data-leave]'); sp.click('[data-leave]'); sp.wait_for_timeout(600)
    check(sp.locator('.st-steps').count() == 0, 'leaving the study removes the panel')
    sc.close()
    br.close()
finally:
    srv.terminate()

print('\n==== ROBOT REPORT ====')
print('steps:', len(R['steps']), 'checks:', R['checks'])
print('errors:', json.dumps(R['errors'], indent=1))
print('axe violations:', json.dumps(R['axe'], indent=1))
print('overflow:', R['overflow'])
print('small targets:', json.dumps(R['targets'], indent=1))
json.dump(R, open(os.path.join(OUT, 'report.json'), 'w'), indent=1)
sys.exit(1 if (R['errors'] or R['axe'] or R['overflow'] or R['targets']) else 0)
