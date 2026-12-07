"""FlowCircuit validation study: open data and Monte Carlo.

What this can and cannot show
- It CAN test whether FlowCircuit's scoring rules behave well: reliability of short scales, calibration of the
  ranges the app prints, how many reviewers make 'Seen' stable, how often gap flags are noise, what forced choice
  does to scores, and how stable team map readings are.
- It CANNOT show that FlowCircuit measures what it claims or predicts team outcomes. That needs FlowCircuit's own
  data from a pilot (see the dossier's pilot design).

Data: psych::bfi (Revelle; SAPA project; IPIP items, Goldberg 1999), 2,800 people, 25 items, 1 to 6 scale.
Run: python3 validation/study.py   (writes validation/results.json and validation/figures/*.svg)
"""
import json, math, os
import numpy as np
import pandas as pd
import matplotlib
matplotlib.use('Agg')
import matplotlib.pyplot as plt

HERE = os.path.dirname(os.path.abspath(__file__))
FIG = os.path.join(HERE, 'figures'); os.makedirs(FIG, exist_ok=True)
rng = np.random.default_rng(20261205)
R = {}

# ---------------- Data and proxy scales ----------------
df = pd.read_csv(os.path.join(HERE, 'data', 'bfi.csv'))
items = [f'{t}{i}' for t in 'ACENO' for i in range(1, 6)]
X = df[items].copy()
REV = ['A1', 'C4', 'C5', 'E1', 'E2', 'O2', 'O5']
for c in REV: X[c] = 7 - X[c]
X06 = (X - 1) * 1.2  # 1..6 onto FlowCircuit's 0..6
# Proxy item sets: closest public IPIP items to each FlowCircuit function. Proxies, not FlowCircuit items.
PROXY = {
    'spark': ['O1', 'O3', 'O2'],            # full of ideas; carry conversation higher; (not) avoid difficult reading
    'amplifier': ['E3', 'E4', 'E1', 'E2'],  # captivate people; make friends easily; talk; approach others
    'filter': ['O4', 'O5', 'C1'],           # reflect; probe deeply; exacting
    'ground': ['C2', 'C3', 'C4', 'C5'],     # until perfect; to a plan; not half-way; not waste time
    'conductor': ['A2', 'A3', 'A5', 'E5'],  # others' well-being; comfort; put at ease; take charge
}
BIG5 = {k: [f'{k}{i}' for i in range(1, 6)] for k in 'ACENO'}

def alpha(M):
    M = M.dropna(); k = M.shape[1]
    return float(k / (k - 1) * (1 - M.var(ddof=1).sum() / M.sum(axis=1).var(ddof=1)))

def one_factor(M, iters=200):
    """Principal axis factoring, one factor. Returns loadings and McDonald's omega."""
    C = M.dropna().corr().values
    h = 1 - 1 / np.diag(np.linalg.inv(C))  # SMC start
    for _ in range(iters):
        Cr = C.copy(); np.fill_diagonal(Cr, h)
        w, v = np.linalg.eigh(Cr); lam = v[:, -1] * math.sqrt(max(w[-1], 1e-9))
        if lam.sum() < 0: lam = -lam
        h_new = lam ** 2
        if np.max(np.abs(h_new - h)) < 1e-6: break
        h = np.clip(h_new, 0.005, 0.995)
    omega = lam.sum() ** 2 / (lam.sum() ** 2 + (1 - lam ** 2).sum())
    return lam, float(omega)

def item_total(M):
    M = M.dropna(); out = {}
    for c in M.columns: out[c] = float(np.corrcoef(M[c], M.drop(columns=c).sum(axis=1))[0, 1])
    return out

rel = {}
for name, cols in {**PROXY, **{f'big5_{k}': v for k, v in BIG5.items()}}.items():
    lam, om = one_factor(X06[cols])
    rel[name] = {'items': cols, 'k': len(cols), 'alpha': round(alpha(X06[cols]), 3), 'omega': round(om, 3),
                 'loadings': [round(float(l), 3) for l in lam], 'item_total': {k: round(v, 3) for k, v in item_total(X06[cols]).items()}}
# Spearman-Brown: projected alpha with 6 parallel items (the app uses 6 per function)
for name in PROXY:
    a, k = rel[name]['alpha'], rel[name]['k']
    rel[name]['alpha_projected_6_items'] = round((6 / k) * a / (1 + (6 / k - 1) * a), 3)
R['reliability'] = rel

levels = pd.DataFrame({r: X06[c].mean(axis=1) for r, c in PROXY.items()}).dropna()
R['n_complete'] = int(len(levels))
corr = levels.corr()
dis = corr.copy()
for a_ in PROXY:
    for b_ in PROXY:
        dis.loc[a_, b_] = corr.loc[a_, b_] / math.sqrt(rel[a_]['alpha'] * rel[b_]['alpha']) if a_ != b_ else 1.0
R['proxy_correlations'] = corr.round(3).to_dict()
R['proxy_correlations_disattenuated'] = dis.round(3).to_dict()

# ---------------- Provisional bands against real response distributions ----------------
BANDS = [('Dormant', 0, 1.45), ('Available', 1.45, 2.95), ('Reliable', 2.95, 3.95), ('Strong', 3.95, 4.95), ('Signature', 4.95, 6.01)]
bands = {}
for r in PROXY:
    v = levels[r].values
    bands[r] = {b: round(float(((v >= lo) & (v < hi)).mean() * 100), 1) for b, lo, hi in BANDS}
    bands[r]['mean'] = round(float(v.mean()), 2); bands[r]['sd'] = round(float(v.std(ddof=1)), 2)
    bands[r]['percentile_of_4.0'] = round(float((v < 3.95).mean() * 100), 1)
    bands[r]['percentile_of_5.0'] = round(float((v < 4.95).mean() * 100), 1)
R['bands'] = bands
R['bands_note'] = 'Share of 2,800 real respondents each provisional band would label, using the proxy scales.'

fig, ax = plt.subplots(figsize=(8, 3.6))
roles = list(PROXY); left = np.zeros(len(roles))
colors = ['#cbd5e1', '#94a3b8', '#64748b', '#334155', '#0f172a']
for (b, _, _), col in zip(BANDS, colors):
    vals = np.array([bands[r][b] for r in roles]); ax.barh(roles, vals, left=left, color=col, label=b); left += vals
ax.set_xlabel('Percent of respondents'); ax.legend(ncol=5, fontsize=8, loc='upper center', bbox_to_anchor=(0.5, 1.18), frameon=False)
ax.set_xlim(0, 100); plt.tight_layout(); plt.savefig(os.path.join(FIG, 'bands.svg')); plt.close()

# ---------------- Calibration of the ranges the app prints ----------------
# The app prints mean +/- t * SD(items) / sqrt(n) of a person's own items. Is that a valid 95% interval for the person's
# true level? Simulate people from a one-factor model fitted to the real items, then check coverage.
def simulate_scale(cols, n_people=20000, k_items=None):
    M = X06[cols].dropna(); mu = M.mean().values; sd = M.std(ddof=1).values; lam, _ = one_factor(X06[cols])
    if k_items and k_items != len(cols):  # extend to k items with average parameters
        mu = np.full(k_items, mu.mean()); sd = np.full(k_items, sd.mean()); lam = np.full(k_items, lam.mean())
    theta = rng.standard_normal(n_people)
    true_level = (mu[None, :] + sd[None, :] * lam[None, :] * theta[:, None]).mean(axis=1)
    raw = mu[None, :] + sd[None, :] * (lam[None, :] * theta[:, None] + np.sqrt(1 - lam ** 2)[None, :] * rng.standard_normal((n_people, len(mu))))
    obs = np.clip(np.round(raw), 0, 6)  # answers are whole numbers 0..6
    return obs, np.clip(true_level, 0, 6)

T95 = {2: 4.303, 3: 3.182, 5: 2.571}
calib = {}
for r, cols in PROXY.items():
    for k in (len(cols), 6):
        obs, true_level = simulate_scale(cols, k_items=k)
        m = obs.mean(axis=1); s = obs.std(axis=1, ddof=1); t = T95.get(k - 1, 2.571)
        half = t * s / math.sqrt(k)
        cov_app = float(((true_level >= m - half) & (true_level <= m + half)).mean())
        zero_width = float((s == 0).mean())
        a_k = alpha(pd.DataFrame(obs)); sem = m.std(ddof=1) * math.sqrt(1 - a_k)
        cov_sem = float((np.abs(true_level - m) <= 1.96 * sem).mean())
        calib[f'{r}_{k}items'] = {'app_interval_coverage': round(cov_app, 3), 'share_with_zero_width_interval': round(zero_width, 3),
                                  'median_app_halfwidth': round(float(np.median(half)), 2), 'sem_interval_coverage': round(cov_sem, 3),
                                  'sem_halfwidth': round(1.96 * sem, 2), 'alpha_simulated': round(a_k, 3)}
R['interval_calibration'] = calib

# ---------------- How many reviewers make 'Seen' reliable ----------------
# Single-rater reliabilities from Conway & Huffcutt (1997): subordinates .30, peers .37, supervisors .50.
sb = lambda r1, k: k * r1 / (1 + (k - 1) * r1)
rev = {}
for src, r1 in [('subordinates', .30), ('peers', .37), ('supervisors', .50)]:
    rev[src] = {'single_rater': r1, 'by_k': {k: round(sb(r1, k), 3) for k in range(1, 11)},
                'k_for_.70': math.ceil(.70 * (1 - r1) / (r1 * (1 - .70))), 'k_for_.80': math.ceil(.80 * (1 - r1) / (r1 * (1 - .80)))}
R['reviewers'] = rev
fig, ax = plt.subplots(figsize=(6, 3.4))
for src, colr in zip(rev, ['#94a3b8', '#334155', '#0f172a']):
    ks = list(range(1, 11)); ax.plot(ks, [rev[src]['by_k'][k] for k in ks], marker='o', color=colr, label=f"{src} (one rater {rev[src]['single_rater']})")
ax.axhline(.70, ls='--', color='#b91c1c', lw=1); ax.text(10, .71, '.70', ha='right', color='#b91c1c', fontsize=8)
ax.axvline(3, ls=':', color='#64748b', lw=1); ax.text(3.1, .22, 'FlowCircuit minimum (3)', fontsize=8, color='#64748b')
ax.set_xlabel('Number of reviewers'); ax.set_ylabel('Reliability of the average'); ax.set_ylim(.2, 1); ax.legend(fontsize=8, frameon=False)
plt.tight_layout(); plt.savefig(os.path.join(FIG, 'reviewers.svg')); plt.close()

# ---------------- Are gap flags signal or noise? ----------------
# Null model: the person's self view and others' view measure the same true standing. Self reliability = scale alpha.
# Each reviewer has single-rater reliability .37 (peers). A flag fires when |self - others| >= threshold on 0..6.
sd_level = float(np.mean([bands[r]['sd'] for r in PROXY]))
a_self = float(np.mean([rel[r]['alpha_projected_6_items'] for r in PROXY]))
def gap_sim(k, thr, true_gap=0.0, r1=.37, n=200000):
    var_t = sd_level ** 2
    T = rng.normal(0, math.sqrt(var_t * a_self), n)  # self true variance share
    self_ = T + rng.normal(0, math.sqrt(var_t * (1 - a_self)), n)
    err_one = var_t * a_self * (1 - r1) / r1
    others = T + true_gap + rng.normal(0, math.sqrt(err_one / k), n)
    d = others - self_
    return float((np.abs(d) >= thr).mean()), float(np.corrcoef(self_, others)[0, 1])
def gap_sim_ci(k, true_gap=0.0, r1=.37, n=200000, min_gap=1.0, z=1.96):
    # The rule build 7 uses: flag only when |d| >= 1.0 AND |d| exceeds z standard errors of the difference.
    var_t = sd_level ** 2
    T = rng.normal(0, math.sqrt(var_t * a_self), n)
    self_ = T + rng.normal(0, math.sqrt(var_t * (1 - a_self)), n)
    err_one = var_t * a_self * (1 - r1) / r1
    raters = T[:, None] + true_gap + rng.normal(0, math.sqrt(err_one), (n, k))
    others = raters.mean(axis=1)
    se_others = raters.std(axis=1, ddof=1) / math.sqrt(k)
    se_self = sd_level * math.sqrt(1 - a_self)
    se_d = np.sqrt(se_self ** 2 + se_others ** 2)
    d = others - self_
    flag = (np.abs(d) >= min_gap) & (np.abs(d) >= z * se_d)
    return float(flag.mean())
gaps_ci = {f'k{k}': {'false_flag_rate': round(gap_sim_ci(k), 3), 'detects_true_1pt_gap': round(gap_sim_ci(k, 1.0), 3), 'detects_true_1.5pt_gap': round(gap_sim_ci(k, 1.5), 3)} for k in (3, 5, 8)}
R['gap_flags_with_confidence_rule'] = gaps_ci

gaps = {}
for k in (3, 5, 8):
    for thr in (1.0, 1.5):
        fp, r_so = gap_sim(k, thr); pw, _ = gap_sim(k, thr, true_gap=1.0)
        gaps[f'k{k}_thr{thr}'] = {'false_flag_rate': round(fp, 3), 'detects_true_1pt_gap': round(pw, 3), 'self_other_r': round(r_so, 3)}
R['gap_flags'] = gaps
fig, ax = plt.subplots(figsize=(6, 3.2))
ks = [3, 5, 8]
ax.plot(ks, [gaps[f'k{k}_thr1.0']['false_flag_rate'] * 100 for k in ks], marker='o', color='#94a3b8', label='Old rule: gap of 1.0 or more')
ax.plot(ks, [gaps_ci[f'k{k}']['false_flag_rate'] * 100 for k in ks], marker='o', color='#0f172a', label='New rule: 1.0 or more and beyond its error')
ax.set_xlabel('Number of reviewers'); ax.set_ylabel('Flags caused by noise alone, %'); ax.set_xticks(ks); ax.legend(fontsize=8, frameon=False); ax.set_ylim(0, 35)
plt.tight_layout(); plt.savefig(os.path.join(FIG, 'gap_flags.svg')); plt.close()
R['gap_model'] = {'sd_level': round(sd_level, 2), 'self_reliability': round(a_self, 3), 'single_rater_reliability': .37}

# ---------------- What forced choice does (Instinct) ----------------
# People rank 5 options in 12 scenarios by trait plus noise (Thurstone). Scores are 2 for first, 1 for second.
Cpx = levels.corr().values
L = np.linalg.cholesky(Cpx + np.eye(5) * 1e-6)
n = 20000; traits = rng.standard_normal((n, 5)) @ L.T
shares = np.zeros((n, 5))
for _ in range(12):
    util = traits + rng.standard_normal((n, 5)) * 1.0
    order = np.argsort(-util, axis=1)
    shares[np.arange(n), order[:, 0]] += 2; shares[np.arange(n), order[:, 1]] += 1
shares = shares / 36 * 100
sc = np.corrcoef(shares.T); offd = sc[~np.eye(5, dtype=bool)]
valid = [float(np.corrcoef(shares[:, i], traits[:, i])[0, 1]) for i in range(5)]
# Between-person comparison: does a higher share mean a higher trait than another person? Rank agreement on one trait.
from scipy.stats import spearmanr
R['forced_choice'] = {
    'mean_intercorrelation_of_shares': round(float(offd.mean()), 3), 'expected_ipsative_value': round(-1 / 4, 3),
    'share_trait_correlation_by_function': {r: round(v, 3) for r, v in zip(PROXY, valid)},
    'between_person_rank_agreement_spark': round(float(spearmanr(shares[:, 0], traits[:, 0]).statistic), 3),
    'true_trait_intercorrelation_mean': round(float(Cpx[~np.eye(5, dtype=bool)].mean()), 3),
}

# ---------------- Team map stability ----------------
def reading(vals):
    strong = (vals >= 4.0).sum(); mx = vals.max()
    return 'Covered' if strong >= 2 else 'Thin' if strong == 1 else 'Borrowed' if mx >= 3.0 else 'Missing'
LV = levels.values; sem_role = np.array([sd_level * math.sqrt(1 - a_self)] * 5)
team_n, size, draws = 400, 6, 200
flip = np.zeros(5); base = {r: {} for r in PROXY}
for _ in range(team_n):
    idx = rng.choice(len(LV), size, replace=False); team = LV[idx]
    for j, r in enumerate(PROXY):
        rd = reading(team[:, j]); base[r][rd] = base[r].get(rd, 0) + 1
        noisy = team[:, j][None, :] + rng.normal(0, sem_role[j], (draws, size))
        flip[j] += np.mean([reading(v) != rd for v in noisy])
R['team_map'] = {'stability_same_reading': {r: round(1 - flip[j] / team_n, 3) for j, r in enumerate(PROXY)},
                 'base_rates_random_teams_of_6': {r: {k: round(v / team_n * 100, 1) for k, v in base[r].items()} for r in PROXY},
                 'note': 'Each member re-measured with error at the scale\'s reliability; share of re-measurements giving the same reading.'}

# ---------------- Team light: does it reward balance and penalize friction? ----------------
EMIT = np.array([[255, 59, 48], [255, 149, 0], [52, 199, 89], [10, 132, 255], [125, 92, 255]], float)  # ground, spark, conductor, amplifier, filter
order_light = ['ground', 'spark', 'conductor', 'amplifier', 'filter']
def light(team_levels, flow):
    w = np.array([team_levels[:, list(PROXY).index(r)].mean() / 6 for r in order_light])
    rgb = (EMIT * w[:, None]).sum(axis=0); white = rgb.min() / rgb.max()
    presence = min(1.0, np.minimum(1, w / .66).sum() / 5)
    return 100 * white * presence * (.55 + .45 * flow)
lights, spreads, flows = [], [], []
for _ in range(2000):
    idx = rng.choice(len(LV), 6, replace=False); team = LV[idx]; fl = rng.uniform(.3, 1)
    lights.append(light(team, fl)); spreads.append(team.max(axis=0).std()); flows.append(fl)
lights, spreads, flows = map(np.array, (lights, spreads, flows))
R['team_light'] = {'r_light_with_balance': round(float(np.corrcoef(lights, -spreads)[0, 1]), 3),
                   'r_light_with_flow': round(float(np.corrcoef(lights, flows)[0, 1]), 3),
                   'note': 'Construction check only: light rises with balance across functions and with handoff quality, as designed. It says nothing about outcomes.'}

json.dump(R, open(os.path.join(HERE, 'results.json'), 'w'), indent=1)
print(json.dumps({k: R[k] for k in ['n_complete', 'gap_model', 'forced_choice', 'team_light']}, indent=1))
for r in PROXY: print(r, rel[r]['alpha'], rel[r]['omega'], '-> 6 items', rel[r]['alpha_projected_6_items'], '| bands', bands[r])
for k, v in calib.items(): print(k, v)
for k, v in gaps.items(): print(k, v)
print('confidence rule', gaps_ci)
print('reviewers', {s: (v['k_for_.70'], v['k_for_.80']) for s, v in rev.items()})
print('team stability', R['team_map']['stability_same_reading'])
