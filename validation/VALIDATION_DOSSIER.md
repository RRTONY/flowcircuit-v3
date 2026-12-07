# FlowCircuit validation dossier

Build 8, December 2026. Reproduce every number here with `npm run validate` (open data and simulation) and `npm run psychometrics` (FlowCircuit's own data).

## The short answer

Nothing has validated FlowCircuit yet. Validity is a property of evidence, not of code. What exists today is three things:

1. **A construct map.** Each of FlowCircuit's five functions and its friction ideas is tied to established industrial-organizational (I-O) research, so the claims can be tested.
2. **Stress tests of the scoring rules.** These use open data from 2,800 real people plus Monte Carlo simulation built on published effect sizes. They found four problems; three are now fixed in the scoring engine, and the fourth is fixed by a norm switch that turns on once 300 people have results.
3. **A live validation engine.** It computes FlowCircuit's own reliability, agreement and stability as data comes in, and it refuses to report a number until the sample is big enough.

What remains is a pilot (section 6). Until the pilot reports, FlowCircuit should be described as a **development tool, not a selection or evaluation tool**. The product already says this, and it is the line the SIOP Principles (2018) and the Uniform Guidelines (1978) draw.

## 1. Construct map

| FlowCircuit idea | Nearest established construct | Key sources | What it predicts, if valid |
|---|---|---|---|
| Spark (new ideas) | Openness / intellect; Belbin Plant | Goldberg 1999; Belbin; Aritzeta et al. 2007 | Idea generation, early-stage contribution |
| Amplifier (rallies people) | Extraversion (assertiveness, sociability); Belbin Resource Investigator | Goldberg 1999; Fisher et al. 1996 | Influence, external networking |
| Filter (tests and probes) | Intellect / reflection plus exactingness; Belbin Monitor Evaluator | Goldberg 1999; Aritzeta et al. 2007 | Error catching, decision quality |
| Ground (makes it real) | Conscientiousness (order, industriousness); Belbin Implementer / Completer | Goldberg 1999; Barrick & Mount 1991 | Delivery, follow-through |
| Conductor (holds people together) | Agreeableness plus leadership emergence; Belbin Coordinator / Teamworker | Goldberg 1999; Judge et al. 2002 | Coordination, cohesion |
| Handoffs and friction | Team processes: transition, action and interpersonal | Marks, Mathieu & Zaccaro 2001; LePine et al. 2008 | Team effectiveness (meta-analytic rho about .30 for process with performance) |
| Seen lens (360) | Multi-source feedback | Conway & Huffcutt 1997; Smither et al. 2005 | Self-other gaps; small development gains when followed up |
| Shared picture of the team | Team cognition / shared mental models | DeChurch & Mesmer-Magnus 2010 | Process quality and performance |
| Flicker (panic-elation swing) | Within-person affect variability; neuroticism | Eid & Diener 1999; Kuppens et al. 2007 | Strain, reactivity under pressure |
| Psychological safety in the room | Team psychological safety | Edmondson 1999 | Learning behavior, voice |

The strongest ground FlowCircuit stands on is the **team process** literature. The role-typing literature is weak: Belbin-style inventories show poor discriminant validity (Aritzeta et al. 2007; Furnham et al. 1993; Fisher et al. 1996). FlowCircuit should lean on process and handoffs, and hold its role labels loosely. The product language already does this ("functions you perform", not "who you are").

## 2. Open data stress test

**Data.** psych::bfi (Revelle; SAPA project), 2,800 adults answering 25 public-domain IPIP items on a 1 to 6 scale. Answers were rescaled to FlowCircuit's 0 to 6 scale. Each function got a proxy scale built from the closest public items. **These are proxies, not FlowCircuit items.** They show how short scales of this kind behave on real answers. They do not show how FlowCircuit's own items behave.

### 2.1 Reliability

| Proxy | Items | Alpha | Omega | Projected alpha with 6 items (FlowCircuit's length) |
|---|---|---|---|---|
| Spark | O1, O3, O2r | .53 | .57 | .69 |
| Amplifier | E3, E4, E1r, E2r | .74 | .75 | .81 |
| Filter | O4, O5r, C1 | .32 | .32 | .48 |
| Ground | C2, C3, C4r, C5r | .69 | .70 | .77 |
| Conductor | A2, A3, A5, E5 | .69 | .71 | .77 |
| Reference: Big Five, 5 items each | | .60 to .81 | .62 to .82 | |

**Reading.** Six-item scales of this kind land around .70 to .80, which is acceptable for development feedback; .80 or more is the usual bar for decisions about individuals (Nunnally & Bernstein 1994). **Filter is the weak point.** No public item set captures "tests and probes" cleanly; every item-total correlation is below .20. FlowCircuit's own Filter items are written for the construct, but they need the pilot to prove they hold together.

### 2.2 Can the five be told apart?

| Corrected correlation | Spark | Amplifier | Filter | Ground | Conductor |
|---|---|---|---|---|---|
| Spark | | .42 | **1.01** | .33 | .41 |
| Amplifier | | | .10 | .28 | **.80** |
| Filter | | | | .54 | .38 |
| Ground | | | | | .45 |

Correlations are disattenuated for unreliability. A value near 1.0 means two scales measure the same thing once noise is removed.

**Reading.** With public items, Spark and Filter collapse into one "intellect" factor, and Amplifier and Conductor overlap heavily. This matches the Belbin critiques. **The pilot's confirmatory factor analysis must show five separable factors.** If it does not, the honest product move is to merge the pairs, or to keep them as labels on a three-factor core.

### 2.3 Provisional bands against real answers

| Proxy | Dormant | Available | Reliable | Strong | Signature | Mean (SD) |
|---|---|---|---|---|---|---|
| Spark | 1% | 13% | 20% | 38% | 28% | 4.21 (1.14) |
| Amplifier | 6% | 20% | 30% | 24% | 20% | 3.69 (1.37) |
| Filter | 0% | 8% | 19% | 44% | 28% | 4.36 (1.00) |
| Ground | 3% | 19% | 32% | 26% | 21% | 3.85 (1.22) |
| Conductor | 1% | 9% | 25% | 34% | 31% | 4.32 (1.10) |

**Reading.** Self-ratings run high (leniency). Fixed cutoffs label 55% to 72% of people as Strong or Signature on some functions. **Problem 1, now handled:** FlowCircuit computes live norms and shows percentiles once 300 people have a Standard result. Until then, bands are marked provisional.

## 3. Monte Carlo tests of FlowCircuit's rules

### 3.1 Are the printed ranges honest?

FlowCircuit prints a 95% range around each level, built from the spread of the person's own answers. We simulated 20,000 people per function from a model fitted to the real items:

- **Coverage is about right.** The range contains the true level 94% to 95% of the time with 6 items.
- **Problem 2, fixed:** About 1 in 50 people answer all six items identically, which produced a zero-width "certain" range. The range now never narrows below the scale's measurement error (half-width 0.9 on the 0 to 6 scale).

### 3.2 How many reviewers make "Seen" dependable?

Single-rater reliabilities come from Conway & Huffcutt's (1997) meta-analysis: subordinates .30, peers .37, supervisors .50. The Spearman-Brown projection gives:

| Raters | 1 | 3 (FlowCircuit minimum) | 5 | 8 |
|---|---|---|---|---|
| Peers | .37 | .64 | .75 | .82 |
| Subordinates | .30 | .56 | .68 | .77 |
| Supervisors | .50 | .75 | .83 | .89 |

**Change made:** Three reviewers stays the anonymity floor. Seen results now carry their reliability, and anything under five reviewers is labeled an early read.

### 3.3 Are gap flags signal or noise?

This test uses a null model where the self view and others' view measure the same true standing (self reliability .71, peers .37 each). The old rule flagged any gap of 1.0 or more:

| Reviewers | Old rule: noise flags | New rule: noise flags | New rule: catches a true 1.5-point gap |
|---|---|---|---|
| 3 | **30%** | 8% | 38% |
| 5 | 24% | 6% | 43% |
| 8 | 20% | 5% | 49% |

**Problem 3, fixed:** A gap is now flagged as hidden or unlanded only when it is 1.0 or more **and** larger than 1.96 standard errors of the difference. Smaller gaps are shown as "tentative". The tradeoff is fewer flags, but people can trust the ones they get.

### 3.4 What forced choice does to Instinct

Ranking choices produce scores that sum to a constant, so they correlate negatively by construction (mean -.25, exactly as theory predicts; Brown & Maydeu-Olivares 2011). Within one person, the shares still track the true traits (r about .66). **Between people they are not comparable,** because a high Spark share can mean less of everything else rather than more Spark. FlowCircuit already uses Instinct only as a within-person "first move". It must never rank people on it. A Thurstonian IRT model (Brown & Maydeu-Olivares 2013) would fix this if between-person use is ever needed.

### 3.5 Team map stability, and the leniency trap

We re-measured simulated 6-person teams with measurement error. The same team reading came back 85% to 97% of the time.

**Problem 4, the important one:** Using raw self-report cutoffs, random teams read as "Covered" on Spark 99% of the time and on Conductor 98%. A map that almost always says covered tells you little. Built in: once 300 people have results, the team map switches automatically to norm-referenced cutoffs, where "strong" means the function's 70th percentile or above (`normCuts` in `server/scoring.js`). Until then the fixed 4.0 cutoff is used and readings are labeled provisional. Covered should be read as "probably covered", and confirmed by the Seen lens.

### 3.6 Team light

This is a construction check. Team clarity rises with handoff quality (r = .83) and with balance across functions (r = .18), as designed. It makes no outcome claim. White light is a visual summary, not a measurement.

## 4. The live validation engine

`npm run psychometrics` (and the admin endpoint, when `ADMIN_KEY` is set) computes the following from FlowCircuit's own data:

| Statistic | Minimum sample before it reports | Target |
|---|---|---|
| Alpha per function | 100 people | .70 or more |
| Self-other r | 30 people with 3 or more reviewers | .20 to .40 (Harris & Schaubroeck 1988) |
| Reviewer agreement, ICC(1) | 30 subjects | .30 to .40 |
| Retest r, 21 days or more | 50 retakes | .70 or more |
| Norms and percentiles | 300 people | in use |

The engine is tested against simulated data with known answers (`test/api.test.js`).

## 5. What FlowCircuit can and cannot claim today

**Can claim:**
- It is built on established team-process research.
- Its scoring rules have been stress-tested.
- It hides noisy results and states its uncertainty.
- It protects reviewer anonymity at three reviewers.

**Cannot claim yet:**
- That it measures five distinct functions.
- That it predicts team performance.
- That it is valid for hiring, promotion or pay.
- That friction scores cause or reduce anything.

## 6. The pilot: built and ready to run

The pilot is now built into FlowCircuit itself (build 8). Everything is in `validation/pilot/`:

- **`PREREGISTRATION.md`.** Six hypotheses with fixed thresholds, decision rules, power, ethics and reporting. Post it on OSF before enrollment.
- **Study mode in the app.**
  - People join at `/study/CODE` with in-app research consent and take Standard plus the Mini-IPIP (Donnellan et al., 2006).
  - They invite 5 or more reviewers, link their team, and retake at 30 days.
  - Managers rate team outcomes through one-use links.
  - Coordinators track progress and export de-identified CSVs at `/study-admin`.
  - Leaving the study, or deleting the account, removes all study data.
- **`analyze.py`.** The full analysis: reliability, 5-factor against 3-factor CFA, approximate invariance, retest, a multitrait-multimethod comparison against the Mini-IPIP, self-other agreement, team outcome models, adverse impact, and automatic pre-registered decisions. It was dry-run on simulated data. With five truly distinct functions, every structural rule passes. With two functions secretly merged, the merge rules fire and five factors are rejected.
- **`power.py`.** With 300 people, person-level tests have .94 power at r = .20. The team outcome test (H6) needs about 150 teams for .88 power at r = .30. 60 teams gives an interim read, and later waves add teams under the same plan.
- **`RECRUITMENT_AND_RUNBOOK.md`.** An organization one-pager and the coordinator's week-by-week steps.

**Still needed from people, not code:** ethics review approval, about 5 participating organizations (about 60 teams), and a coordinator.

## Appendix A. Files

- `validation/study.py` runs everything in sections 2 and 3, in about 2 seconds. Results go to `validation/results.json` and figures to `validation/figures/`.
- `validation/data/bfi.csv` holds the open data (via the Rdatasets mirror of psych::bfi).
- `server/psychometrics.js` and `scripts/psychometrics.js` are the live engine.
- `server/scoring.js` holds the evidence-based rules (`RANGE_FLOOR`, `PEER_R1`, `DEPENDABLE_K`, `SE_SELF_MATCHED`, the confidence-tested gap rule).

- `validation/pilot/`: the pre-registration, power analysis, analysis pipeline, dry runs, and the recruitment and runbook guide.
- `server/study.js`, `public/js/views/study.js`: study mode.

## Appendix B. Bibliography (APA 7)

American Educational Research Association, American Psychological Association, & National Council on Measurement in Education. (2014). *Standards for educational and psychological testing*. AERA.

Aritzeta, A., Swailes, S., & Senior, B. (2007). Belbin's team role model: Development, validity and applications for team building. *Journal of Management Studies, 44*(1), 96–118.

Barrick, M. R., & Mount, M. K. (1991). The Big Five personality dimensions and job performance: A meta-analysis. *Personnel Psychology, 44*(1), 1–26.

Brown, A., & Maydeu-Olivares, A. (2011). Item response modeling of forced-choice questionnaires. *Educational and Psychological Measurement, 71*(3), 460–502.

Brown, A., & Maydeu-Olivares, A. (2013). How IRT can solve problems of ipsative data in forced-choice questionnaires. *Psychological Methods, 18*(1), 36–52.

Connelly, B. S., & Ones, D. S. (2010). An other perspective on personality: Meta-analytic integration of observers' accuracy and predictive validity. *Psychological Bulletin, 136*(6), 1092–1122.

Conway, J. M., & Huffcutt, A. I. (1997). Psychometric properties of multisource performance ratings: A meta-analysis of subordinate, supervisor, peer, and self-ratings. *Human Performance, 10*(4), 331–360.

DeChurch, L. A., & Mesmer-Magnus, J. R. (2010). The cognitive underpinnings of effective teamwork: A meta-analysis. *Journal of Applied Psychology, 95*(1), 32–53.

Donnellan, M. B., Oswald, F. L., Baird, B. M., & Lucas, R. E. (2006). The Mini-IPIP scales: Tiny-yet-effective measures of the Big Five factors of personality. *Psychological Assessment, 18*(2), 192–203.

Edmondson, A. (1999). Psychological safety and learning behavior in work teams. *Administrative Science Quarterly, 44*(2), 350–383.

Eid, M., & Diener, E. (1999). Intraindividual variability in affect: Reliability, validity, and personality correlates. *Journal of Personality and Social Psychology, 76*(4), 662–676.

Equal Employment Opportunity Commission et al. (1978). Uniform guidelines on employee selection procedures. *Federal Register, 43*(166), 38290–38315.

Fisher, S. G., Macrosson, W. D. K., & Sharp, G. (1996). Further evidence concerning the Belbin Team Role Self-Perception Inventory. *Personnel Review, 25*(2), 61–67.

Furnham, A., Steele, H., & Pendleton, D. (1993). A psychometric assessment of the Belbin Team-Role Self-Perception Inventory. *Journal of Occupational and Organizational Psychology, 66*(3), 245–257.

Goldberg, L. R. (1999). A broad-bandwidth, public domain, personality inventory measuring the lower-level facets of several five-factor models. In I. Mervielde, I. Deary, F. De Fruyt, & F. Ostendorf (Eds.), *Personality psychology in Europe* (Vol. 7, pp. 7–28). Tilburg University Press.

Greguras, G. J., & Robie, C. (1998). A new look at within-source interrater reliability of 360-degree feedback ratings. *Journal of Applied Psychology, 83*(6), 960–968.

Harris, M. M., & Schaubroeck, J. (1988). A meta-analysis of self-supervisor, self-peer, and peer-supervisor ratings. *Personnel Psychology, 41*(1), 43–62.

Judge, T. A., Bono, J. E., Ilies, R., & Gerhardt, M. W. (2002). Personality and leadership: A qualitative and quantitative review. *Journal of Applied Psychology, 87*(4), 765–780.

Kluger, A. N., & DeNisi, A. (1996). The effects of feedback interventions on performance: A historical review, a meta-analysis, and a preliminary feedback intervention theory. *Psychological Bulletin, 119*(2), 254–284.

Kuppens, P., Van Mechelen, I., Nezlek, J. B., Dossche, D., & Timmermans, T. (2007). Individual differences in core affect variability and their relationship to personality and psychological adjustment. *Emotion, 7*(2), 262–274.

LePine, J. A., Piccolo, R. F., Jackson, C. L., Mathieu, J. E., & Saul, J. R. (2008). A meta-analysis of teamwork processes: Tests of a multidimensional model and relationships with team effectiveness criteria. *Personnel Psychology, 61*(2), 273–307.

Marks, M. A., Mathieu, J. E., & Zaccaro, S. J. (2001). A temporally based framework and taxonomy of team processes. *Academy of Management Review, 26*(3), 356–376.

Mathieu, J., Maynard, M. T., Rapp, T., & Gilson, L. (2008). Team effectiveness 1997–2007: A review of recent advancements and a glimpse into the future. *Journal of Management, 34*(3), 410–476.

McDonald, R. P. (1999). *Test theory: A unified treatment*. Erlbaum.

Nunnally, J. C., & Bernstein, I. H. (1994). *Psychometric theory* (3rd ed.). McGraw-Hill.

Revelle, W. (2024). *psych: Procedures for psychological, psychometric, and personality research* (R package). Northwestern University.

Revelle, W., Wilt, J., & Rosenthal, A. (2010). Individual differences in cognition: New methods for examining the personality-cognition link. In A. Gruszka, G. Matthews, & B. Szymura (Eds.), *Handbook of individual differences in cognition* (pp. 27–49). Springer.

Shrout, P. E., & Fleiss, J. L. (1979). Intraclass correlations: Uses in assessing rater reliability. *Psychological Bulletin, 86*(2), 420–428.

Smither, J. W., London, M., & Reilly, R. R. (2005). Does performance improve following multisource feedback? A theoretical model, meta-analysis, and review of empirical findings. *Personnel Psychology, 58*(1), 33–66.

Society for Industrial and Organizational Psychology. (2018). *Principles for the validation and use of personnel selection procedures* (5th ed.). SIOP.
