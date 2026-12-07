# FlowCircuit pilot: recruitment one-pager and coordinator runbook

## Part 1. One-pager for organizations

**What we are asking:** a few of your teams take part in a study of how teams work, run on FlowCircuit.

**What your people do.** Each person spends about 20 minutes in total over a month:
- the assessment, about 12 minutes;
- 20 short statements, about 2 minutes;
- inviting 5 colleagues to rate them;
- a retake 30 days later.

**What managers do.** Each team's manager spends 3 minutes rating how the team performs, once at the start and once at 90 days. They rate the team, never individuals.

**What you get:**
- free FlowCircuit access for every participant during the study;
- aggregate team reports for the teams that take part;
- an early look at the findings.

**What you do not get, by design:**
- any individual's answers or results;
- any use of FlowCircuit for hiring, promotion or pay decisions.

**Privacy:** Researchers see only random IDs. Participation is voluntary and anyone can leave at any time without affecting their job.

**Ideal fit:** teams of 4 to 8 people who have worked together at least 3 months, with a manager willing to rate team outcomes. We need about 60 teams across 5 or more organizations.

## Part 2. Coordinator runbook

### Before launch
1. Get ethics review approval. Put the approval number and contact in the consent text in `public/js/views/study.js` (`CONSENT_HTML`, Questions section).
2. Post `PREREGISTRATION.md` on OSF and record the link in the validation dossier.
3. Set `ADMIN_KEY` on the server. Store it in a password manager, never in chat or email.
4. Open `/study-admin`, enter the key, and press **Create a new study**. This creates a study code.
5. Run a test participant through the full flow. Then withdraw them and confirm that the export is empty.

### Weeks 1 to 4: enrollment
1. Send each organization the join link (**Copy join link** on the dashboard) along with the one-pager.
2. Ask each team to make or join one FlowCircuit circle, then link it from the study panel on their results page.
3. Once a team has 3 or more members in the study, make a **Manager rating link** for that team (first round) and send it to the manager.
4. Check the dashboard weekly. People below 5 reviewers get a reminder to share their link.

### Day 30 onward: retests
The study panel shows each person their retest date. The dashboard counts who is due. Send one reminder at day 30 and one at day 40.

### Day 90: outcomes
Make a 90-day manager rating link for each team and send it.

### Analysis
1. On the dashboard, download the people CSV and the teams CSV.
2. Run `python3 validation/pilot/analyze.py people.csv teams.csv`.
3. Publish `pilot_report.md` and `pilot_results.json` with the dossier. Report every hypothesis, met or not.

### If something goes wrong
| Problem | Action |
|---|---|
| A participant wants to leave | They tap **Leave the study** on their results page. Their data is deleted at once. |
| A manager link was sent to the wrong person | Make a new link. Each link works once. |
| Consent text changes | Bump `CONSENT_VERSION` in `server/study.js`. New joiners see the new version. Report the change as a deviation. |
| Data request from an employer about an individual | Decline. The consent promises this never happens. |
