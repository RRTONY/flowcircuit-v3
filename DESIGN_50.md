# FlowCircuit build 3: competitor read and the 50 design moves

Prepared December 5, 2026 for Tony Greenberg. Every item below is built into build 3 and was checked by the robot unless it says otherwise.

## What the competitors do, and the opening

| Product | What they do well | Where FlowCircuit can beat them |
|---|---|---|
| Working Genius (Table Group) | The team map is the product's main visual: it shows where a team has energy and where it has gaps. About $25 per person for the assessment. | Their map is built from self report only. FlowCircuit adds what others see (360) and the handoffs between functions, and it is free to start. |
| CliftonStrengths (Gallup) | The Team Grid lists every member's strengths and groups them into four domains. | The grid is a static snapshot of a ranking. FlowCircuit shows how often people do things, what others see, and a monthly trend. |
| Belbin | Self perception plus observer ratings. The team "wheel" shows each person's top two roles, plus a report on working relationships. | Nine roles is a lot to learn. Five functions, laid out as a loop, fit on one screen and one phone. |
| 360 tools (Culture Amp, Lattice, Spidergap, 15Five) | Anonymity controls, reviewer groups and mobile access are the standard features buyers check. | They are HR systems built for review cycles. FlowCircuit's reviewer gives five minutes with no account and becomes a user at the end. |

**The opening:** none of these draw the work itself as a circuit. FlowCircuit can be the one where your profile, the 360 and the team map are all the same picture, and where handoffs are measured.

## The 50

### First impression
1. **Show the product in the hero.** The front door opens with a live circuit, not a stock image.
2. **One primary action per screen.** The other actions are secondary or tertiary buttons.
3. **Let people see a full result before signing up.** There is a sample result at `/sample` and a sample team map at `/circle/sample`, both clearly labeled as samples.
4. **State the cost up front.** It says "5 minutes to start. No card." before the first click.
5. **The headline names the job, not the brand.** "See where work flows through you, and where it gets stuck."
6. **Give all five functions equal visual weight.** Same size, same treatment, one wire color each (spec section 7).
7. **Use plain sentence case.** No all-caps labels, no jargon, no italics and no em dashes (enforced by a test).
8. **Ask only for what you need.** A name is required. Email is optional and explained.

### Taking the assessment
9. **One forced-choice question per screen,** so the phone screen holds one decision.
10. **Auto-advance after the second pick,** with Back always available.
11. **Keyboard shortcuts:** 1 to 5 to choose, 0 to 6 on scales, Enter for next, Backspace for back.
12. **Progress shown in minutes left,** not only a bar.
13. **Save after every tap.** A reload or a dropped connection resumes exactly where the person was.
14. **Back always works and keeps answers.**
15. **Back and Next sit in a dock** at the bottom, in thumb reach.
16. **After each answer, focus and scroll move to the next unanswered statement.**
17. **One setting per page in Deep** (calm, pressure, early, late), so the context is read once, not 20 times.
18. **Shuffled order, stable within a run.** This reduces order effects without confusing someone who goes back.
19. **The choice is read back in words,** for example "4, Often", and announced to screen readers.
20. **One finishing moment.** A short check mark draws while results are scored. It is the only animation on that screen.

### Results
21. **Lead with a one-line verdict.** "Your circuit runs on Spark and Amplifier."
22. **A signature visual: the circuit.** The four relay functions form a loop, the Conductor is the hub, and each node is a gauge.
23. **One chart, four lenses.** Instinct, Practice, Seen and Compare are a switch, not four pages.
24. **You and others on the same chart:** your rating as the inner ring, others as the outer ring, on the same 15 statements.
25. **Show uncertainty honestly.** Ranges are shown, plus a plain sentence on whether reviewers agreed.
26. **Compare with your previous self.** A dashed marker shows the last result, with up or down changes (new server field: `history`).
27. **Every gap ends with an action:** one question to ask and one two-week experiment.
28. **Progressive disclosure.** Group breakdowns, invite text, pulse answers and data controls sit in expandable sections.
29. **Every number can be explained.** "How scores are computed" is one tap away on every screen.
30. **Shareable and printable.** "Save as image" exports the circuit as a PNG, and printing gives a clean report.

### The 360
31. **The counter is an open loop.** It shows filled dots with the third ringed as the goal, and says how many are left.
32. **Send it the way people actually send things.** The invite is editable, native share is used on phones, and copying is confirmed.
33. **Reviewers read the promise and the privacy terms before the first question.**
34. **"I have not seen this" is a full answer.** It sits next to the scale and is never counted as zero.
35. **A reviewer's draft survives a reload.**
36. **A duplicate answer gets a thank you,** not an error.
37. **The reviewer can become a user.** The last screen offers their own Quick Read.

### Teams
38. **The team map is the same circuit,** so people learn one picture.
39. **Coverage is drawn, not just labeled.** Full ring is Covered, half is Thin, a quarter is Borrowed, and a dashed red ring is Missing.
40. **Handoff health is drawn on the wires.** Color, thickness and a value chip, with dotted wires until 3 people have rated.
41. **The map names the weakest link and says where to start.**
42. **Capacity against performance is a quadrant,** read in one glance: Healthy, Suppressed, Borrowed or Missing.
43. **Privacy is chosen at join time and respected.** Names disappear automatically when the map switches to counted mode (the robot checks this).
44. **Wording adapts to the kind of circle.** "Our family", "who is doing what and by when".

### Quality floor
45. **Accessibility verified, not assumed.** axe-core WCAG 2.1 AA runs on every screen the robot visits, including dark mode on the front door: 0 violations.
46. **Phone first.** Every tap target is at least 44 px, body text is 17px, inputs don't make iOS zoom, and nothing scrolls sideways at 320, 375, 390 or 430 px.
47. **Keyboard and screen reader ready.** Visible focus, a skip link, landmarks, labeled charts, and data tables next to every visual.
48. **Reduced motion respected.** The flowing current, the scrolling and the finish animation all stop.
49. **Feedback where the person is looking.** Short toasts confirm actions, errors appear next to their cause, and buttons say "Working" and block double submits.
50. **Fast and resilient.** No framework. About 36 KB gzipped for all scripts and styles, cached for an hour. Requests retry once when the network drops, and a skeleton shows only if loading takes long enough to notice.
