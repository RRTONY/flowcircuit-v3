"""Power for the FlowCircuit pilot. Analytic (Fisher z) plus a multilevel simulation for team-level outcomes."""
import math, json, numpy as np
from scipy.stats import norm
rng = np.random.default_rng(11)
def power_r(r, n, alpha=.05):
    if n <= 3: return 0.0
    z = math.atanh(r) * math.sqrt(n - 3); c = norm.ppf(1 - alpha / 2)
    return float(norm.cdf(z - c) + norm.cdf(-z - c))
def n_for(r, target=.80):
    n = 4
    while power_r(r, n) < target: n += 1
    return n
out = {'person_level': {}, 'team_level': {}, 'n_needed': {}}
for r in (.10, .15, .20, .30):
    out['person_level'][r] = round(power_r(r, 300), 3)
    out['n_needed'][r] = n_for(r)
for teams in (60, 100, 150, 200):
    out['team_level'][teams] = {r: round(power_r(r, teams), 3) for r in (.20, .30, .40)}
# Retest precision at n=150 retakes: 95% CI half-width around r=.75
out['retest_ci_halfwidth_n150'] = round((math.tanh(math.atanh(.75) + 1.96 / math.sqrt(147)) - math.tanh(math.atanh(.75) - 1.96 / math.sqrt(147))) / 2, 3)
# CFA: rule of thumb N >= 10 per parameter; 30 items x 5 factors ~ 70 params -> ~300 OK for a single-group CFA, thin for invariance by subgroup
# Multilevel simulation: team handoff score -> team outcome, rho=.30 true team-level effect, measured with ICC(2) of the team score
def sim_team(teams, rho=.30, icc2=.70, reps=2000):
    hits = 0
    for _ in range(reps):
        true = rng.standard_normal(teams)
        obs = math.sqrt(icc2) * true + math.sqrt(1 - icc2) * rng.standard_normal(teams)
        y = rho * true + math.sqrt(1 - rho ** 2) * rng.standard_normal(teams)
        r = np.corrcoef(obs, y)[0, 1]
        hits += abs(math.atanh(r) * math.sqrt(teams - 3)) > 1.96
    return hits / reps
out['team_outcome_sim'] = {t: round(sim_team(t), 3) for t in (60, 100, 150, 200)}
json.dump(out, open(__file__.replace('power.py', 'power.json'), 'w'), indent=1)
print(json.dumps(out, indent=1))
