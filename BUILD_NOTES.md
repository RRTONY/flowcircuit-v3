# Build 8.1: robot-checked for the RampRate launch
- Study participants keep full access for the whole study. Before this, the 30-day trial ended right at the retest.
- Rate limits are counted per link and per path, so a whole office on one network can sign up and review at once (60 sign-ups a minute per network).
- Small-cohort privacy: demographics stay out of every export until a study has 30 active participants.
- Cohort robot (`npm run robot:cohort`): 12 robot participants, 3 teams, 60 reviews at once, manager links, backdated retests, export, then the analysis run on the real export. 157 checks, 0 failures.
- Live robot (`npm run robot:live` with BASE_URL and ADMIN_KEY): run this against the deployed site before invites go out. It cleans up after itself. 54 checks, 0 failures against a production install.
- Deploy: `DEPLOY.md` and `render.yaml` (Node runtime, 1 GB disk). The app also runs at a domain root (`BASE_PATH=""`).
- Browser robot: 15 flows, 83 checks, 0 issues. Unit and API tests: 15 of 15 pass.

# Build 8: the validation pilot, built in

## Study mode
- `server/study.js`, `public/js/views/study.js`.
- Participants:
  - Join at `/study/CODE` with in-app research consent (version 2026-12-v1) and optional demographics.
  - Answer the Mini-IPIP (20 public-domain items).
  - Follow a 5-step panel on their results page: Standard, statements, 5 reviewers, team link, 30-day retest.
  - Can leave at any time, which deletes their study data. Deleting the account does the same.
- Managers: one-use team outcome links (6 items on a 1 to 7 scale plus optional objective numbers), at day 0 and day 90.
- Coordinators: `/study-admin` (the admin key is held in memory only). Create a study, copy the join link, track progress against the targets (300 people, 60 teams, 5 reviewers each, 150 retests), make manager links, and download de-identified people and team CSVs. Exports use random IDs; names never appear.

## Analysis
- `validation/pilot/analyze.py` runs the full pre-registered analysis and applies the decision rules automatically:
  - alpha
  - CFA, 5 factors against 3
  - approximate invariance
  - retest
  - comparison against the Mini-IPIP
  - self-other agreement
  - team outcomes (OLS)
  - adverse impact (four-fifths plus significance)
- `npm run pilot:dryrun` runs it on simulated data, once with five distinct functions and once with two functions secretly merged. The rules respond correctly in both cases.
- `npm run pilot:power` gives .94 power at r = .20 with 300 people. The team outcome test needs about 150 teams for .88 power; 60 teams is an interim read.

## Documents
`validation/pilot/PREREGISTRATION.md` (OSF format) and `validation/pilot/RECRUITMENT_AND_RUNBOOK.md`.

## Robot
15 flows, 83 checks, 0 errors, 0 axe violations, 0 overflow, 0 small targets. A new study-mode flow covers join, consent, statements, the coordinator dashboard and leaving the study.

# Build 7

## Type
- Cormorant Garamond (display) and Jost (text), self-hosted in public/fonts (SIL OFL, licenses included). No outside font requests. The CSP is now font-src 'self', style-src 'self'.
- Lighter weights throughout (display 500 to 600, text 400 to 500), 10px button radius.

## Validation (see validation/VALIDATION_DOSSIER.md)
- validation/study.py: open-data study (psych::bfi, 2,800 people) plus Monte Carlo. Run with `npm run validate`.
- server/psychometrics.js: live alpha, self-other r, ICC(1), retest, norms, each with a minimum-N guard. Run with `npm run psychometrics`, or GET /api/admin/psychometrics with x-admin-key.
- Scoring changes driven by the evidence:
  - Ranges have a floor of 0.9 (no false certainty).
  - Seen carries a Spearman-Brown reliability; under 5 reviewers it is labeled an early read.
  - Gaps must pass |d| >= 1.0 and |d| >= 1.96 SE; otherwise they are "tentative" ("possible gap").
  - The team map uses 70th percentile norm cuts once 300 people have results.
  - Percentiles appear on Practice levels at 300 people.
- App: a "How we validate" section on the scoring page. Reports: a "How sure we are" section in both appendices.

## Robot
14 flows, 76 checks, 0 errors, 0 axe violations, 0 overflow, 0 small targets. All 4 report variants fit letter pages.

# FlowCircuit v3, build 6

Build 3 is a ground-up rebuild of the front end around one picture: the circuit. The server is the same apart from two additions. See `DESIGN_50.md` for the competitor read and the 50 design moves.

## Run it

```
npm install
npm test                                   # 9 API and rule tests
npm start                                  # http://localhost:3000/flow-circuit
CHROME=/path/to/chrome npm run robot       # browser robot, needs: pip install playwright
```

Environment: `PORT` (3000), `DB_PATH` (./flowcircuit.db), `BASE_PATH` (/flow-circuit), `ADMIN_KEY` (unset turns the manual plan endpoint off).

## What changed from build 5: Spectrum and white light

- **Spectrum palette.** The tones run from body to mind: Ground red, Spark orange, Conductor green (the heart, at the center), Amplifier blue, Filter indigo. Buttons and other actions are neutral ink, so color always means a tone.
- **White light.**
  - Each person's tones mix, as light, into a signature color. Their strongest tones lead, so individuals keep a color.
  - The team's light is the additive mix of all members. The center runs toward white when every tone is present and handoffs land.
  - A missing tone leaves a color cast and is marked "missing".
  - Weak handoffs show as haze.
  - Flicker shows big month-to-month swings in members' pulses, the panic and elation cycle. It needs 3 or more counted members with 2 or more months of pulses.
  - A meter runs from murky to white, with the words Near white, Warm light, Tinted light or Murky light.
  - Labeled as a picture of balance and friction, never a score of anyone's worth.
- **Tuning words:** flowing, steady, blocked (an instinct the work keeps you from), overdriven (one tone far above the rest) and quiet.
- **Editions:**
  - Corporate, the default, uses the tones and the language of resonance.
  - Spectrum adds the chakra names (Root, Sacral, Heart, Throat, Third eye) and a lineage note, as inspiration only.
  - The account holder chooses in Settings. Add `?edition=` to preview either one.
  - New server pieces: the `edition` column, with an automatic migration, and `PUT /api/me/settings {edition}`.
- **Reports:**
  - The personal cover shows your color and your tuning.
  - The team report opens with Chapter 1, "The circle as light".
  - The Spectrum edition adds lineage notes.
- **Server:** `flicker` is added to the circle view.
- **Robot:** 14 flows, 76 checks, all passing. 0 accessibility violations in both editions and in dark mode. Every report page fits its printed sheet, in both editions.

## What changed from build 4: drawn as shapes

- **Imagery engine (`public/js/art.js`):**
  - Each person's five functions become one organic shape, with a dotted outline for how others see them.
  - A team is translucent shapes laid over each other, with open edges marked.
  - Pairs whose shapes fill each other in.
  - Handoffs drawn as a river, with the Conductor's bridge above.
  - A stepping-stone path, five seats at a table, a two-circle mirror for each gap, and a glyph for each function.
- **Personal report, a 7 page story:** cover (shape, a nickname labeled "not a type", one line), Seen through others, Where the light gets in, Ask for the mirror, Under pressure (calm shape and pressure shape), The next 30 days, and the numbers on the last page.
- **Team report, a 6 page story:** cover (overlapping shapes), Who completes whom (or Dense and open when names are hidden), How work travels, The room and the work, The conversation, and the numbers.
- **App screens:**
  - The front door shows a shape.
  - Results open on your shape and nickname. The lens-by-lens circuit and the numbers sit behind disclosures.
  - Each gap card has its mirror.
  - Team pages open on the overlapping shapes, with the handoff river.
- **Privacy:** in counted mode, no individual shapes are drawn, only the circle's combined shape. Named shapes are drawn from bands, not raw scores.
- **Robot:** 14 flows, 71 checks, all passing. Every report page fits its printed sheet.

## What changed from build 3

**Reports**
- New personal report at `/report`, 5 Letter pages, saved as PDF from the print dialog:
  1. Cover with the circuit
  2. Three lenses
  3. The 360 ask, with a QR code, the 4 steps and a who-to-ask planner (spec 5.2 and 5.4)
  4. Gap report, continued on another page when there are many gaps
  5. Your next 30 days
- New team report at `/circle/:slug/report`, 4 pages: team circuit, coverage and handoffs, capacity against performance with pressure shift, and a 45 minute team conversation.
- Samples at `/report/sample` and `/circle/sample/report`.

**Fixes and additions**
- In-page links went to the front door, because the page's base address redirected them. They now scroll as expected.
- Fast keyboard answers could land on the wrong question.
- Toasts piled up on top of each other. Now only the newest one shows.
- Errors now clear as soon as you start fixing them.
- The reviewer's "Send" button stays hidden until they start answering.
- Labels on the quadrant chart no longer collide.
- Disabled buttons look disabled instead of faded.
- The header is solid, so text no longer shows through it.
- Numbers on the choice cards are hidden on phones. They are keyboard shortcuts, not ranks.
- Results page: jump links to each section, and pulse charts with legends plus a handoff trend line.
- Team code: shown large, with a "Copy code" button.
- Team page: the team's pressure shift, from Deep members only, and how many members are working far from their instinct (a count, never names).
- Circles show "Map ready" when the map opens (spec 5.2 entry point 4).
- Humor setting: off by default, and only the account holder can turn it on (spec section 7).
- Carry-over page `/import`: brings in results from the earlier app.
- Offline:
  - The app can be installed like an app on a phone.
  - Pages that have loaded once still open offline.
  - An offline bar explains what is happening.
  - Settings are kept so the app opens offline.
- Server:
  - Responses are compressed.
  - Personal data is marked never to cache (`Cache-Control: no-store` on the API).
  - Rate-limit memory is cleaned up.
  - Dates on carried-over results are checked.
  - Circle readiness in `/api/me`.
  - Team pressure shift and divergence count.
  - `PUT /api/me/settings`.
- Robot: now covers dark mode on every main screen, the app opening offline, slow network, offline submit and recovery, carry-over, humor, jump links, print layout and both reports.
  - Result: 14 flows, 70 checks, 0 errors, 0 accessibility violations, 0 sideways scroll, 0 small targets, and every report page fits its printed sheet.

## What changed from build 2

**Front end, rebuilt** as ES modules with no framework (about 36 KB gzipped):

```
public/js/main.js         router, app shell, skeleton, error recovery
public/js/core.js         api with retry, storage, toasts, busy buttons
public/js/charts.js       circuit diagram, role rows, quadrant, pulse lines, answer scales, PNG export
public/js/demo.js         sample person and sample team (labeled as samples on screen)
public/js/views/*.js      home, start, assessment, results, reviewer, circles, pulse, pages
```

**New:**
- **The circuit diagram**, one picture for a person, a comparison and a team. Spark, Amplifier, Filter and Ground form a loop, with Conductor at the hub. Gauges show levels. In a team, the wires show handoff health.
- **Lens switch:** Instinct, Practice, Seen, and Compare (you on the inner ring, others on the outer ring).
- **Compare with previous self:** dashed markers and up or down changes. The server now returns `history` from `/api/me`.
- **Sample result and sample team map** before sign-up.
- **Assessment:**
  - Save and resume on every tap.
  - Auto-advance after the second pick.
  - Keyboard shortcuts.
  - Minutes left.
  - One setting per page for Deep.
  - A finishing moment.
- **Reviewer page:** the draft survives a reload, duplicates get a thank you, and a progress meter.
- **Team map:**
  - Coverage drawn on the nodes.
  - Named members placed on the nodes, only in named mode.
  - Handoffs drawn on the wires, with the weakest link named.
  - Capacity against performance quadrant.
- **Save as image (PNG)** and a print stylesheet for a clean report.
- **Design system:**
  - Bricolage Grotesque and Atkinson Hyperlegible.
  - Five wire colors.
  - Tuned light and dark palettes.
  - 44 px targets.
  - Reduced motion respected.
- Static files are cached for an hour, with ETags.

**Robot (`test/robot/robot.py`)** drives every flow in a real browser and audits each screen:
- **Flows covered:** front door, samples, sign-up errors, a Deep assessment by keyboard with a reload halfway, the trial, the 360 link and PNG export, three reviewers on phones (one reloads, one uses "not seen", one tries a duplicate), the results with the 360, a circle with four members and ratings, the organization view, the pulse and the estimate, a bad link, a 404, export and delete.
- **Audits on each screen:** axe-core WCAG 2.1 AA, horizontal overflow at 320, 375, 390 and 430 px, tap targets under 44 px, console and page errors, and failed requests.
- **Result for this build:** 10 flows, 46 checks, 0 errors, 0 accessibility violations, 0 overflow, 0 small targets.

## Still open before launch

1. The 12 Quick Read scenarios are draft wording. Replace them with the live app's 12 so old results stay comparable.
2. Billing is not connected. Trial and Tribe are set by hand through `/api/admin/plan`.
3. No reminder emails are sent yet (30-day retake, trial ending).
4. The spec's 5 decisions for Tony (section 9).
5. Verify the live app's 360 Review Link and the PDF link (spec 8.1 step 1).
6. Josh clears the terms language.
7. Fonts load from Google Fonts. Self-host them if the CSP or privacy review prefers it.
