# FlowCircuit validation pilot: pre-registration

Prepared in the OSF Preregistration format. Post it on osf.io **before the first participant enrolls**, and do not change it afterward. Any later change is reported as a deviation.

## 1. Study information

**Title.** Reliability, structure and team-level validity of FlowCircuit, a five-function team assessment.

**Description.** FlowCircuit measures how often people perform five functions in team work: Spark, Amplifier, Filter, Ground and Conductor. It does this through three lenses: self-report, forced choice and 360 review. It also measures how well work hands off between those functions. This study tests:

- whether the five functions can be measured reliably and told apart;
- whether they relate as expected to an established public-domain personality measure;
- whether self and others agree at the levels found in the multi-source feedback literature;
- whether handoff health predicts team outcomes 90 days later.

**Hypotheses.**

| | Hypothesis | Test | Threshold |
|---|---|---|---|
| H1 | Each function's six-item Practice scale is internally consistent | Cronbach's alpha | .70 or more for each function |
| H2 | Five correlated factors fit the 30 Practice items, and fit better than three | CFA, chi-square difference | CFI .95 or more, RMSEA .06 or less; difference p < .05 with CFI gain .01 or more |
| H3 | Practice levels are stable over 30 days | Pearson r, time 1 to time 2 | .70 or more for each function |
| H4 | Each function converges most with its expected Mini-IPIP trait: Spark and Filter with Intellect, Amplifier with Extraversion, Ground with Conscientiousness, Conductor with Agreeableness | Pearson r | .30 or more, and larger than with the other four traits |
| H5 | Self-other agreement falls in the published range | Pearson r, people with 5 or more reviewers | .20 to .40 (Harris & Schaubroeck, 1988) |
| H6 | Team handoff health predicts the 90-day manager outcome composite | OLS, controlling for team size | r .20 or more, p < .05 |

**Exploratory, labeled as such.** The 3-factor alternative, flicker (pulse variability) against outcomes, objective outcomes (share of work delivered on plan), and Instinct shares as a within-person measure.

## 2. Design

- **Type:** Observational, two waves for people (day 0 and day 30) and two for teams (day 0 and day 90). No manipulation and no blinding.
- **Sample:** 300 adults who work in intact teams, recruited through participating organizations.
  - **Inclusion:** 18 or older; member of a team of 3 or more people who has worked with them for at least 3 months; able to read English.
  - **Exclusion:** none beyond those.
- **Stopping rule:** Enrollment closes at 300 participants who have completed Standard, or after 16 weeks, whichever comes first. H6 is reported at whatever team count is reached (expected about 60). Under 150 teams, H6 is labeled interim. More waves may add teams under this same plan, and the full test runs once 150 teams are reached.

**Power** (from `validation/pilot/power.py`):

| Test | Sample | Power |
|---|---|---|
| Person-level r = .20 (H4, H5) | 300 | .94 |
| Retest CI half-width at r = .75 (H3) | 150 retakes | .07 |
| Team-level r = .30 (H6) | 60 teams | .50 |
| Team-level r = .30 (H6) | 150 teams | .88 |

## 3. Measures

1. **FlowCircuit Standard** (Instinct, 12 forced choices; Practice, 30 items rated 0 to 6) at day 0, then a retake at day 30 or later (minimum 21 days).
2. **FlowCircuit Seen:** 15 items rated by 5 or more reviewers each. Results are hidden below 3 reviewers. The H5 analyses use people with 5 or more.
3. **Mini-IPIP** (Donnellan et al., 2006): 20 public-domain IPIP items on a 1 to 5 scale.
4. **Handoff health:** FlowCircuit's 6 items per handoff, rated by team members. Shown only with 3 or more raters.
5. **Team outcomes:**
   - The team's manager rates 6 items on a 1 to 7 scale (delivery, quality, adaptation, ideas, cohesion, overall) at day 0 and day 90.
   - Optional objective numbers: share of work delivered on plan, rework items, and cycle time.
6. **Optional demographics:** age band, gender, region, role level, tenure.

## 4. Analysis plan

All analyses are scripted in `validation/pilot/analyze.py` and were dry-run on simulated data before any data was collected (see `validation/pilot/dryrun/`).

- **Scoring:** A function level is the mean of its 6 items. The manager outcome composite is the mean of its 6 items. Handoff health is the mean across handoffs with 3 or more raters.
- **Missing data:** Analyses use the cases available for each test. The person-level CFA uses complete cases.
- **Outliers:** None are removed. Straight-lining (all 30 Practice items identical) is reported and the analyses are rerun without those cases as a sensitivity check.
- **Inference:** Two-sided tests, alpha .05, 95% confidence intervals. The six hypotheses are reported individually with no correction. The decision rules below are fixed in advance.

**Decision rules:**
- If two functions correlate .85 or more as latent factors, they are merged in the product.
- If H2 fails but a 3-factor model fits, the product keeps five labels but reports three scores.
- If H6 is met at 150 or more teams, handoff health becomes the headline metric. If it is not, the product says so plainly.
- If any function fails H1 or H3, its items are revised and retested before the product describes that function as reliable.

**Adverse impact:** For each function, compare the rate of Strong or above by gender. Flag a function only when the four-fifths ratio is below .80 **and** a two-proportion test gives p < .05.

**Invariance:** An approximate check (Tucker congruence of loadings by gender, .95 or more) is run in the script. The formal configural, metric and scalar multi-group CFA is run in lavaan before publication.

## 5. Ethics and data

- **Ethics review:** Ethics review (an IRB or an independent review board) must approve the protocol before enrollment. The approval number and contact go into the consent text.
- **Consent:** Informed consent is given in the app, using consent version `2026-12-v1`.
- **Withdrawal:** Participants can leave at any time. Leaving deletes their study measures and removes them from every export.
- **Data:** Researchers receive de-identified data only, with random person and team IDs and no names or emails. Employers never see individual results. Open data is published only where consent allows, with demographic cells under 10 suppressed.

## 6. Reporting

Every hypothesis is reported regardless of result. Results go to the participating organizations in aggregate and are posted on OSF. Results are also published in the FlowCircuit validation dossier, which links to this pre-registration.
