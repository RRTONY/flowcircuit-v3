import { BASE, state, esc, token, label, ROLE_ORDER } from '../core.js';
import { shape } from '../art.js';
import { setView } from '../main.js';
import { SAMPLE_ME } from '../demo.js';

export function home() {
  const cfg = state.cfg, signed = !!token();
  const levels = Object.fromEntries(ROLE_ORDER.map((r) => [r, SAMPLE_ME.practice[r].level]));
  setView(`
    <section class="hero">
      <div>
        <h1>See where work flows through you, and where it gets stuck.</h1>
        <p class="lead">Every piece of work passes through five functions: an idea, a story, a test, a finish, and the handoffs between them. FlowCircuit draws the shape your energy takes, lays it beside how others see you, and shows how your team's shapes fit together.</p>
        <div class="row">
          <a class="btn" href="${BASE}${signed ? '/me' : '/start'}">${signed ? 'Open my results' : 'Start the free Quick Read'}</a>
          <a class="btn ghost" href="${BASE}/sample">See a sample result</a>
        </div>
        <p class="small muted">5 minutes to start. No card. Development use only.</p>
      </div>
      <figure class="noprint hero-fig">
        ${shape({ levels, others: Object.fromEntries(ROLE_ORDER.map((r) => [r, SAMPLE_ME.seen.overall[r].level])), title: 'A sample energy shape, with how others see it as a dotted outline' })}
        <figcaption class="legend-row"><span><span class="lg-blob"></span>A person's shape</span><span><span class="lg-dots"></span>How others see them</span></figcaption>
      </figure>
    </section>

    <h2>Five functions, equal weight</h2>
    <p class="muted">No function is better than another. Work moves around the loop, and the Conductor keeps it moving.</p>
    <div class="fn-grid">${ROLE_ORDER.map((r) => `<div class="fn ${r}"><h3>${esc(label(r))}</h3><p>${esc(cfg.roleInfo[r].does)}</p></div>`).join('')}</div>

    <h2>How it works</h2>
    <ol class="steps">
      <li><h3>Take your read</h3><p class="muted">Start with 12 quick choices. Go deeper with 30 statements about what you actually did in the last 90 days.</p></li>
      <li><h3>Ask 3 to 5 people</h3><p class="muted">Send one link. They answer 15 statements in about 5 minutes, without an account. You see answers only in groups of three or more.</p></li>
      <li><h3>Map your circle</h3><p class="muted">Add your team, founding partner, family or community. See which functions are covered, which are thin, and which handoffs drop.</p></li>
    </ol>

    <h2>Three lenses on one person</h2>
    <div class="cols2">
      <div class="panel"><h3>Instinct</h3><p class="muted">What you reach for when you have to choose. Your shares add up to 100.</p>
      <h3>Practice</h3><p class="muted">What you actually do, and how often. You can be strong in more than one function.</p>
      <h3>Seen</h3><p class="muted">What the people around you experience. It appears once three people have answered.</p></div>
      <div class="panel flat"><h3>The gaps are the point</h3><p>Instinct against Practice shows where your work pulls you away from what you naturally reach for. Practice against Seen shows effort that is not landing, and strengths you give without noticing.</p><p>Every gap comes with one question to ask someone you trust and one thing to try for two weeks.</p></div>
    </div>

    <h2>Choose your depth</h2>
    <div class="table-wrap"><table>
      <thead><tr><th scope="col">Depth</th><th scope="col">You answer</th><th scope="col">Time</th><th scope="col">You get</th></tr></thead>
      <tbody>
        <tr><th scope="row">Quick Read</th><td>12 choices</td><td>About 5 min</td><td>Instinct</td></tr>
        <tr><th scope="row">Standard</th><td>12 choices and 30 statements</td><td>About 12 min</td><td>Instinct, Practice and the gap report</td></tr>
        <tr><th scope="row">Deep</th><td>Standard and 20 context statements</td><td>About 20 min</td><td>Adds how you shift under pressure</td></tr>
        <tr><th scope="row">Pulse</th><td>8 statements a month</td><td>About 2 min</td><td>A trend line</td></tr>
      </tbody></table></div>

    <h2>Plans</h2>
    <div class="plans">${cfg.plans.map((p) => `<div class="plan ${p.id === 'tribe' ? 'pick' : ''}"><h3>${esc(p.name)}</h3><p class="price">${esc(p.price)}</p><p class="muted small">${esc(p.note)}</p></div>`).join('')}</div>

    <section class="cta-band">
      <h2>Start with five minutes.</h2>
      <p>Take the Quick Read now. Send your 360 link when you are ready.</p>
      <a class="btn" href="${BASE}${signed ? '/me' : '/start'}">${signed ? 'Open my results' : 'Start the free Quick Read'}</a>
    </section>`);
}
