"""FlowCircuit pilot analysis. Implements the pre-registered plan (validation/pilot/PREREGISTRATION.md) on the study export.

  python3 validation/pilot/analyze.py people.csv teams.csv     # real data from the coordinator dashboard
  python3 validation/pilot/analyze.py --simulate               # dry run on simulated data in the same format
  python3 validation/pilot/analyze.py --simulate --merged      # dry run where two functions are really one (rules should fire)

Writes pilot_results.json and pilot_report.md next to the input (or in validation/pilot/dryrun/).
"""
import json, math, os, sys, warnings
import numpy as np, pandas as pd
from scipy import stats
warnings.filterwarnings('ignore')

ROLES = ['spark', 'amplifier', 'filter', 'ground', 'conductor']
ITEMS = {r: [f'{r}{i}' for i in range(1, 7)] for r in ROLES}
TRAITS = {'E': ['e1', 'e2', 'e3', 'e4'], 'A': ['a1', 'a2', 'a3', 'a4'], 'C': ['c1', 'c2', 'c3', 'c4'], 'N': ['n1', 'n2', 'n3', 'n4'], 'O': ['o1', 'o2', 'o3', 'o4']}
IPIP_REV = {'e2', 'e4', 'a2', 'a4', 'c2', 'c4', 'n2', 'n4', 'o2', 'o3', 'o4'}
EXPECT = {'spark': 'O', 'amplifier': 'E', 'filter': 'O', 'ground': 'C', 'conductor': 'A'}  # pre-registered convergent pairs
HANDOFFS = ['spark_amplifier', 'amplifier_filter', 'filter_ground', 'conductor']
OUTCOMES = ['o_deliver', 'o_quality', 'o_adapt', 'o_ideas', 'o_people', 'o_overall']
RULES = {'merge_r': .85, 'alpha_min': .70, 'retest_min': .70, 'cfi_min': .95, 'rmsea_max': .06, 'team_r_headline': .20, 'teams_full': 150, 'convergent_min': .30, 'four_fifths': .80}

# ---------------------------------------------------------------- simulation in the export's format
def simulate(n=300, merged=False, seed=5):
    rng = np.random.default_rng(seed)
    C = np.full((5, 5), .30); np.fill_diagonal(C, 1)
    if merged: C[0, 2] = C[2, 0] = .97; C[1, 4] = C[4, 1] = .95
    lat = rng.multivariate_normal(np.zeros(5), C, n)
    team_sizes = []; left = n
    while left > 0: s = int(min(left, rng.integers(4, 7))); team_sizes.append(s); left -= s
    team = np.repeat([f'T{i:04d}' for i in range(len(team_sizes))], team_sizes)
    rows = []
    for i in range(n):
        r = {'pid': f'P{i:05d}', 'team': team[i], 'gender': rng.choice(['Woman', 'Man', 'Non-binary', ''], p=[.46, .46, .03, .05]),
             'age_band': rng.choice(['Under 25', '25 to 34', '35 to 44', '45 to 54', '55 or older']), 'level': rng.choice(['Individual contributor', 'Team lead', 'Manager'])}
        for j, role in enumerate(ROLES):
            for it in ITEMS[role]: r[f't1_{it}'] = int(np.clip(round(3.6 + 1.1 * (.72 * lat[i, j] + .69 * rng.standard_normal())), 0, 6))
            stable = math.sqrt(.8) * lat[i, j] + math.sqrt(.2) * rng.standard_normal()
            for it in ITEMS[role]: r[f't2_{it}'] = int(np.clip(round(3.6 + 1.1 * (.72 * stable + .69 * rng.standard_normal())), 0, 6)) if i % 2 == 0 else np.nan
            k = int(rng.integers(3, 9)); r[f'seen_{role}'] = float(np.clip(3.8 + .9 * (.45 * lat[i, j] + .89 * rng.standard_normal() / math.sqrt(k / 3)), 0, 6)); r[f'seen_{role}_k'] = k
        r['reviewers'] = max(r[f'seen_{x}_k'] for x in ROLES)
        tmap = {'O': .5 * lat[i, 0] + .3 * lat[i, 2], 'E': .55 * lat[i, 1], 'C': .55 * lat[i, 3], 'A': .5 * lat[i, 4], 'N': 0}
        for t, ids in TRAITS.items():
            tv = tmap[t] + math.sqrt(max(.2, 1 - tmap[t] ** 2 if isinstance(tmap[t], float) else 1)) * rng.standard_normal() * .8
            for it in ids:
                v = int(np.clip(round(3 + .9 * (.7 * tv + .7 * rng.standard_normal())), 1, 5)); r[f'ipip_{it}'] = 6 - v if it in IPIP_REV else v
        r['t1_date'] = '2027-01-10'; r['t2_date'] = '2027-02-12' if i % 2 == 0 else ''
        rows.append(r)
    people = pd.DataFrame(rows)
    tl = []
    for t, g in people.groupby('team'):
        h = rng.standard_normal()
        row = {'team': t, 'members_in_study': len(g)}
        for hf in HANDOFFS: row[f'handoff_{hf}'] = float(np.clip(3.6 + .9 * (.8 * h + .6 * rng.standard_normal()), 0, 6)); row[f'handoff_{hf}_raters'] = len(g)
        perf = .30 * h + math.sqrt(1 - .09) * rng.standard_normal()
        for wave in ('t0', 't90'):
            for o in OUTCOMES: row[f'{wave}_{o}'] = int(np.clip(round(4.6 + 1.1 * (.8 * perf + .6 * rng.standard_normal())), 1, 7))
        row['t90_pct_on_plan'] = float(np.clip(78 + 12 * perf + 6 * rng.standard_normal(), 0, 100))
        tl.append(row)
    return people, pd.DataFrame(tl)

# ---------------------------------------------------------------- helpers
def alpha(M):
    M = M.dropna(); k = M.shape[1]
    return float(k / (k - 1) * (1 - M.var(ddof=1).sum() / M.sum(axis=1).var(ddof=1))) if len(M) > 2 else None
def r_ci(r, n):
    if r is None or n < 4: return None
    z = math.atanh(max(min(r, .9999), -.9999)); h = 1.96 / math.sqrt(n - 3)
    return [round(math.tanh(z - h), 3), round(math.tanh(z + h), 3)]
def corr(x, y):
    d = pd.concat([x, y], axis=1).dropna()
    if len(d) < 10: return None, len(d), None
    r, p = stats.pearsonr(d.iloc[:, 0], d.iloc[:, 1]); return float(r), len(d), float(p)

def cfa(df, groups):
    import semopy
    desc = '\n'.join(f"{name} =~ " + ' + '.join(cols) for name, cols in groups.items())
    m = semopy.Model(desc); m.fit(df.dropna())
    st = semopy.calc_stats(m).T.iloc[:, 0]
    est = m.inspect(std_est=True)
    lat = est[(est.op == '~~') & (est.lval != est.rval) & est.lval.isin(groups) & est.rval.isin(groups)]
    lv = {f'{a}~{b}': round(float(v), 3) for a, b, v in zip(lat.lval, lat.rval, lat['Est. Std'])}
    loads = est[est.op == '~']; ld = {f'{r}->{l}': round(float(v), 3) for l, r, v in zip(loads.lval, loads.rval, loads['Est. Std'])}
    return {'CFI': round(float(st['CFI']), 3), 'TLI': round(float(st['TLI']), 3), 'RMSEA': round(float(st['RMSEA']), 3), 'chi2': round(float(st['chi2']), 1), 'df': int(st['DoF']), 'AIC': round(float(st['AIC']), 1), 'BIC': round(float(st['BIC']), 1), 'latent_r': lv, 'loadings': ld, 'n': int(len(df.dropna()))}

# ---------------------------------------------------------------- analysis
def analyze(people, teams):
    R = {'n_people': int(len(people)), 'n_teams': int(people['team'].nunique()) if 'team' in people else 0, 'rules': RULES}
    t1 = pd.DataFrame({f'{r}{i}': people.get(f't1_{r}{i}') for r in ROLES for i in range(1, 7)})
    lv1 = pd.DataFrame({r: t1[ITEMS[r]].mean(axis=1) for r in ROLES})

    # 1 Reliability
    R['alpha'] = {r: round(alpha(t1[ITEMS[r]]), 3) for r in ROLES}

    # 2 Structure: 5 factors against the 3-factor alternative the open-data study suggested
    five = {r.capitalize(): ITEMS[r] for r in ROLES}
    three = {'Idea': ITEMS['spark'] + ITEMS['filter'], 'People': ITEMS['amplifier'] + ITEMS['conductor'], 'Ground': ITEMS['ground']}
    try:
        R['cfa_5'] = cfa(t1, five); R['cfa_3'] = cfa(t1, three)
    except Exception as e:
        R['cfa_error'] = str(e)

    # 3 Invariance (approximate): loadings by gender group, Tucker congruence
    inv = {}
    if 'gender' in people:
        for g in ['Woman', 'Man']:
            sub = t1[people['gender'] == g]
            if len(sub.dropna()) >= 100:
                try: inv[g] = cfa(sub, five)['loadings']
                except Exception: pass
    if len(inv) == 2:
        a, b = np.array(list(inv['Woman'].values())), np.array([inv['Man'][k] for k in inv['Woman']])
        R['invariance'] = {'tucker_congruence': round(float(a @ b / math.sqrt((a @ a) * (b @ b))), 3), 'groups': {g: int((people['gender'] == g).sum()) for g in inv}, 'note': 'Approximate. Confirm with multi-group CFA (configural, metric, scalar) in lavaan before publication.'}
    else:
        R['invariance'] = {'skipped': 'Fewer than 100 complete cases in a gender group.'}

    # 4 Retest
    rt = {}
    for r in ROLES:
        t2 = pd.DataFrame({c: people.get(f't2_{c}') for c in ITEMS[r]}).mean(axis=1, skipna=False)
        rr, n, _ = corr(lv1[r], t2); rt[r] = {'r': None if rr is None else round(rr, 3), 'n': n, 'ci': r_ci(rr, n)}
    R['retest'] = rt

    # 5 Convergent and discriminant validity against the Mini-IPIP
    ip = pd.DataFrame({t: people[[f'ipip_{i}' for i in ids]].apply(lambda col: 6 - col if col.name.replace('ipip_', '') in IPIP_REV else col).mean(axis=1) for t, ids in TRAITS.items()}) if 'ipip_e1' in people else None
    if ip is not None:
        mt = {r: {t: round(corr(lv1[r], ip[t])[0] or 0, 3) for t in TRAITS} for r in ROLES}
        R['mtmm'] = mt
        R['convergent'] = {r: {'trait': EXPECT[r], 'r': mt[r][EXPECT[r]], 'beats_other_traits': all(abs(mt[r][EXPECT[r]]) > abs(mt[r][t]) for t in TRAITS if t != EXPECT[r])} for r in ROLES}
        R['ipip_alpha'] = {t: round(alpha(people[[f'ipip_{i}' for i in ids]].apply(lambda col: 6 - col if col.name.replace('ipip_', '') in IPIP_REV else col)), 3) for t, ids in TRAITS.items()}

    # 6 Self-other agreement, people with 5 or more reviewers
    so = {}
    for r in ROLES:
        m = people.get(f'seen_{r}_k', pd.Series(0, index=people.index)) >= 5
        rr, n, _ = corr(lv1[r][m], people[f'seen_{r}'][m]); so[r] = {'r': None if rr is None else round(rr, 3), 'n': n, 'ci': r_ci(rr, n)}
    R['self_other'] = so

    # 7 Team outcomes: handoff health predicting the 90-day manager composite, controlling for team size
    team_res = {}
    if teams is not None and len(teams):
        tm = teams.copy()
        hcols = [f'handoff_{h}' for h in HANDOFFS if f'handoff_{h}' in tm]
        tm['handoff_mean'] = tm[hcols].mean(axis=1)
        ocols = [f't90_{o}' for o in OUTCOMES if f't90_{o}' in tm]
        if ocols:
            tm['outcome'] = tm[ocols].mean(axis=1)
            d = tm[['handoff_mean', 'outcome', 'members_in_study']].dropna()
            if len(d) >= 10:
                import statsmodels.formula.api as smf
                fit = smf.ols('outcome ~ handoff_mean + members_in_study', data=d).fit()
                rr = float(np.corrcoef(d.handoff_mean, d.outcome)[0, 1])
                team_res = {'n_teams': int(len(d)), 'r': round(rr, 3), 'ci': r_ci(rr, len(d)), 'beta_handoff': round(float(fit.params['handoff_mean']), 3), 'p_handoff': round(float(fit.pvalues['handoff_mean']), 4),
                            'interim': len(d) < RULES['teams_full'], 'outcome_alpha': round(alpha(tm[ocols]), 3)}
                if 't90_pct_on_plan' in tm:
                    rr2, n2, p2 = corr(tm['handoff_mean'], tm['t90_pct_on_plan']); team_res['objective_on_plan'] = {'r': None if rr2 is None else round(rr2, 3), 'n': n2, 'p': None if p2 is None else round(p2, 4)}
    R['team_outcomes'] = team_res or {'skipped': 'Fewer than 10 teams with 90-day outcomes.'}

    # 8 Adverse impact: share at Strong or above, by gender, four-fifths rule (developmental use, checked anyway)
    ai = {}
    if 'gender' in people:
        for r in ROLES:
            grp = {g: lv1[r][people['gender'] == g].dropna() >= 3.95 for g in ['Woman', 'Man'] if (people['gender'] == g).sum() >= 30}
            if len(grp) == 2:
                rates = {g: float(v.mean()) for g, v in grp.items()}
                a, b = grp['Woman'], grp['Man']; pp = (a.sum() + b.sum()) / (len(a) + len(b))
                se = math.sqrt(pp * (1 - pp) * (1 / len(a) + 1 / len(b))) if 0 < pp < 1 else None
                z = (a.mean() - b.mean()) / se if se else 0.0
                ai[r] = {**{k: round(v, 3) for k, v in rates.items()}, 'ratio': round(min(rates.values()) / max(rates.values()), 3) if max(rates.values()) else None, 'p': round(float(2 * stats.norm.sf(abs(z))), 4)}
    R['adverse_impact'] = ai

    # 9 Pre-registered decisions
    D = []
    if 'cfa_5' in R:
        c5 = R['cfa_5']
        D.append(('Five-factor fit acceptable (CFI >= .95, RMSEA <= .06)', c5['CFI'] >= RULES['cfi_min'] and c5['RMSEA'] <= RULES['rmsea_max'], f"CFI {c5['CFI']}, RMSEA {c5['RMSEA']}"))
        c3 = R['cfa_3']; dchi, ddf = c3['chi2'] - c5['chi2'], c3['df'] - c5['df']
        p_diff = float(stats.chi2.sf(dchi, ddf)) if ddf > 0 else 1.0
        R['cfa_compare'] = {'delta_chi2': round(dchi, 1), 'delta_df': ddf, 'p': p_diff, 'delta_CFI': round(c5['CFI'] - c3['CFI'], 3)}
        D.append(('Five factors fit better than three (chi-square difference p < .05 and CFI gain >= .01)', p_diff < .05 and c5['CFI'] - c3['CFI'] >= .01, f"delta chi2 {round(dchi, 1)} on {ddf} df, CFI {c3['CFI']} to {c5['CFI']}"))
        for pair, v in c5['latent_r'].items():
            if abs(v) >= RULES['merge_r']: D.append((f'Merge {pair.replace("~", " and ")} (latent r >= .85)', True, f'r = {v}'))
    for r in ROLES: D.append((f'{r.capitalize()} alpha >= .70', R['alpha'][r] >= RULES['alpha_min'], f"alpha {R['alpha'][r]}"))
    for r in ROLES:
        if rt[r]['r'] is not None: D.append((f'{r.capitalize()} retest >= .70', rt[r]['r'] >= RULES['retest_min'], f"r {rt[r]['r']} (n {rt[r]['n']})"))
    if 'convergent' in R:
        for r, v in R['convergent'].items(): D.append((f'{r.capitalize()} converges with {v["trait"]} (r >= .30, highest of five)', v['r'] >= RULES['convergent_min'] and v['beats_other_traits'], f"r {v['r']}"))
    if 'r' in team_res:
        ok = team_res['r'] >= RULES['team_r_headline'] and team_res['p_handoff'] < .05
        D.append(('Handoff health predicts team outcomes (r >= .20, p < .05)' + (' [interim: under 150 teams]' if team_res['interim'] else ''), ok, f"r {team_res['r']}, p {team_res['p_handoff']}, {team_res['n_teams']} teams"))
    for r, v in ai.items():
        # Flag only when the ratio is under .80 and the difference is statistically reliable (practical plus statistical test).
        if v.get('ratio') is not None: D.append((f'{r.capitalize()} shows no adverse impact (four-fifths plus significance)', not (v['ratio'] < RULES['four_fifths'] and v['p'] < .05), f"ratio {v['ratio']}, p {v['p']}"))
    R['decisions'] = [{'rule': a, 'met': bool(b), 'evidence': c} for a, b, c in D]
    return R

def report_md(R, title):
    L = [f'# {title}', '', f"People: {R['n_people']}. Teams: {R['n_teams']}.", '', '## Pre-registered decisions', '', '| Rule | Met | Evidence |', '|---|---|---|']
    L += [f"| {d['rule']} | {'Yes' if d['met'] else 'No'} | {d['evidence']} |" for d in R['decisions']]
    if 'cfa_5' in R:
        L += ['', '## Structure', '', '| Model | Chi-square (df) | CFI | TLI | RMSEA |', '|---|---|---|---|---|']
        for k in ('cfa_5', 'cfa_3'): c = R[k]; L.append(f"| {k[-1]} factors | {c['chi2']} ({c['df']}) | {c['CFI']} | {c['TLI']} | {c['RMSEA']} |")
        L += ['', 'Latent correlations, five-factor model: ' + ', '.join(f'{k} {v}' for k, v in R['cfa_5']['latent_r'].items())]
    if 'mtmm' in R:
        L += ['', '## FlowCircuit against the Mini-IPIP', '', '| Function | ' + ' | '.join(TRAITS) + ' |', '|---' * 6 + '|']
        L += [f"| {r} | " + ' | '.join(str(R['mtmm'][r][t]) for t in TRAITS) + ' |' for r in ROLES]
    L += ['', '## Self-other agreement (5+ reviewers)', ''] + [f"- {r}: r {v['r']} (n {v['n']}, 95% CI {v['ci']})" for r, v in R['self_other'].items()]
    L += ['', '## Team outcomes', '', '```', json.dumps(R['team_outcomes'], indent=1), '```']
    L += ['', '## Invariance', '', '```', json.dumps(R['invariance'], indent=1), '```']
    return '\n'.join(L) + '\n'

if __name__ == '__main__':
    here = os.path.dirname(os.path.abspath(__file__))
    if '--simulate' in sys.argv:
        merged = '--merged' in sys.argv
        people, teams = simulate(merged=merged)
        out = os.path.join(here, 'dryrun', 'merged' if merged else 'clean'); os.makedirs(out, exist_ok=True)
        people.to_csv(os.path.join(out, 'people.csv'), index=False); teams.to_csv(os.path.join(out, 'teams.csv'), index=False)
        title = f"Pilot dry run on simulated data ({'two functions secretly merged' if merged else 'five distinct functions'})"
    else:
        people = pd.read_csv(sys.argv[1]); teams = pd.read_csv(sys.argv[2]) if len(sys.argv) > 2 else None
        out = os.path.dirname(os.path.abspath(sys.argv[1])); title = 'FlowCircuit pilot results'
    R = analyze(people, teams)
    json.dump(R, open(os.path.join(out, 'pilot_results.json'), 'w'), indent=1, default=str)
    open(os.path.join(out, 'pilot_report.md'), 'w').write(report_md(R, title))
    for d in R['decisions']: print(('MET   ' if d['met'] else 'NOT   ') + d['rule'], '|', d['evidence'])
