import { BASE, main, state, api, token, esc, setError, busy, toast } from '../core.js';
import { setView, go } from '../main.js';

export async function trial() {
  if (!token()) return go('/start', true);
  const cfg = state.cfg;
  const d = await api('GET', '/me');
  const a = d.person.access;
  const tribe = cfg.plans.find((p) => p.id === 'tribe');
  setView(`<div class="narrow">
    <h1>${a.ok ? 'Your trial is on' : `Free for ${cfg.trialDays} days`}</h1>
    <p class="lead">Everything for teams, with no card.</p>
    <div class="panel"><ul>
      <li>Your 360 link with a live counter, and the gap report at 3 answers.</li>
      <li>Circles of up to 10 people with the team map, handoffs and the collective rating.</li>
      <li>Cancel any time: there is nothing to cancel, because nothing is charged.</li></ul>
      <p>On day ${cfg.trialDays + 1}, your live counter, gap report and team maps stop updating until you move to Tribe at ${esc(tribe.price)}. Your answers stay yours either way.</p>
      ${a.ok ? `<div class="note"><p>You are on ${a.plan === 'tribe' ? 'Tribe' : 'the free trial'}${a.daysLeft != null ? `, with ${a.daysLeft} day${a.daysLeft === 1 ? '' : 's'} left` : ''}.</p></div><a class="btn" href="${BASE}/me">Back to my results</a>`
        : a.reason === 'trial_ended' ? '<div class="note warn"><p>Your free 30 days have ended.</p></div>'
          : '<button type="button" class="btn block" data-act="start">Start my free 30 days</button>'}
      <div data-error></div></div></div>`, 'Free trial');
  main.onclick = (e) => {
    const b = e.target.closest('[data-act="start"]');
    if (!b) return;
    busy(b, async () => {
      try { await api('POST', '/trial/start'); toast('Your free 30 days have started'); go('/me'); } catch (err) { setError(main.querySelector('.panel'), err); }
    });
  };
}

export function scoringPage() {
  const cfg = state.cfg;
  setView(`<div class="narrow">
    <h1>How scores are computed</h1>
    <p class="lead">Every number in FlowCircuit can be traced back to your answers with the arithmetic below.</p>
    <div class="panel"><p><strong>Energy</strong> here means how often a person performs a function, as seen by themselves and by people who work with them, over the last 90 days. It is not a personality type, and it is not skill.</p></div>
    <h2>Instinct</h2><p>In each of 12 scenarios, your first choice gets 2 points and your second gets 1. A function's share is its average points divided by 3, so the five shares add up to 100. The range is a 95 percent interval across the 12 scenarios, which is wide on purpose.</p>
    <h2>Practice</h2><p>Six statements per function, rated 0 (never) to 6 (almost always). Your level is the average of the six. Your share is that level divided by the sum of all five levels. Level lets you be strong in several functions at once. Share shows how your energy is divided.</p>
    <h2>Bands</h2><div class="table-wrap"><table><thead><tr><th scope="col">Level</th><th scope="col">Band</th></tr></thead><tbody>${cfg.bands.map((b) => `<tr><td class="num">${b.min.toFixed(1)} to ${b.max.toFixed(1)}</td><td>${esc(b.name)}</td></tr>`).join('')}</tbody></table></div>
    <p class="muted">These cut points are provisional. In an open dataset of 2,800 people, self-ratings ran high, so fixed cuts call many people Strong. Once 300 people have a Standard result, FlowCircuit shows percentiles and the circle map uses them.</p>
    <h2>Seen</h2><p>Reviewers rate 15 statements, three per function. "I have not seen this" is left out, never counted as zero. Nothing appears until ${cfg.minReviewers} people have rated it, and relationship groups smaller than ${cfg.minReviewers} are merged into Others. Three reviewers protect anonymity but give an early read: one peer's rating has a reliability of about .37, so three reach about .64 and five about .75.</p>
    <h2>Gaps</h2><p>A difference of 1.0 or more between your own rating and others' is noticeable, and 1.5 or more is large. A gap is called a hidden strength (others rate you higher) or effort that is not landing (you rate yourself higher) only when it is also larger than 1.96 standard errors of the difference. Otherwise it is shown as a possible gap. When reviewers disagree widely, we say so instead of averaging.</p>
    <h2>Circles</h2><p>Covered: two or more members Strong or above. Thin: exactly one. Borrowed: nobody above Reliable. Missing: nobody above Available. Crowded: three or more at Signature. Once norms exist, Strong in the circle map means the top 30 percent for that function. A handoff appears only after ${cfg.minReviewers} people have rated it. In the organization view, a circle appears only with ${cfg.teamMinAggregate} or more members who agreed to be counted.</p>
    <h2 id="evidence">How we validate</h2>
    <p>Nothing has validated FlowCircuit yet. Validity comes from real answers checked against outside measures. Here is what we have done and what is still to come.</p>
    <div class="table-wrap"><table><thead><tr><th scope="col">Question</th><th scope="col">What the evidence says</th><th scope="col">What changed</th></tr></thead><tbody>
      <tr><td>Do six-item scales hold together?</td><td>Close public items on 2,800 people project to .69 to .81 for four functions. Filter projects to .48.</td><td>Filter is flagged for the pilot.</td></tr>
      <tr><td>Are the printed ranges honest?</td><td>They contain the true level about 95 percent of the time. About 1 in 50 people got a falsely certain zero-width range.</td><td>Ranges never narrow below measurement error.</td></tr>
      <tr><td>Are gap flags real?</td><td>With 3 reviewers the old rule flagged noise 30 percent of the time.</td><td>Confidence test added. Noise flags fell to 8 percent.</td></tr>
      <tr><td>Are circle maps informative?</td><td>With fixed cuts, random teams read Covered 84 to 99 percent of the time.</td><td>Norm cuts switch on at 300 people.</td></tr>
      <tr><td>Can the five functions be told apart?</td><td>With public items, Spark and Filter merge, and Amplifier and Conductor overlap.</td><td>The pilot must show five factors, or we merge.</td></tr>
    </tbody></table></div>
    <p>Next: a pre-registered pilot, now built into FlowCircuit, with 300 people in about 60 teams. It tests factor structure, 30-day stability, agreement with a public personality measure, and whether handoff health predicts team outcomes. Sources include Conway and Huffcutt (1997) on 360 reliability, LePine and colleagues (2008) on team processes, and Brown and Maydeu-Olivares (2011) on forced choice.</p>
    <div class="note"><p><strong>FlowCircuit is a research instrument.</strong> It has not been validated to predict performance, and must not be used for hiring, firing or promotion.</p></div></div>`, 'How scores are computed');
}

export function privacyPage() {
  setView(`<div class="narrow">
    <h1>Your data</h1>
    <p class="lead">We keep what we need to show you your results, and nothing more.</p>
    <div class="panel"><h2 class="first">What is stored</h2><p>Your name, an optional email, your answers and your results. This browser holds a private key that opens them, so there is no password to lose or leak.</p>
    <h2>Reviewers</h2><p>Reviewers do not need an account. Their answers are stored apart from anything that identifies them, and no report or export joins the two. The duplicate check stores only a one way hash of a random value from their browser.</p>
    <h2>Your controls</h2><p>Download everything, or delete everything, from the Your data section of your results. Deleting removes your answers, your results, the reviews about you and your ratings of circles.</p>
    <h2>Across borders</h2><p>Reviewers may live in another country. We collect the minimum.</p></div>
    <div class="note"><p>Development use only. Not a hiring, firing or promotion tool.</p></div></div>`, 'Your data');
}
