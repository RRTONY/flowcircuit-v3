import { BASE, api, token, setToken, setError, busy } from '../core.js';
import { setView, go } from '../main.js';

export function start() {
  if (token()) return go('/assessment', true);
  setView(`<div class="narrow">
    <h1>Let's get you started</h1>
    <p class="lead">Your name is all we need. You can take the assessment right after.</p>
    <form id="f" class="panel" novalidate>
      <label for="name">What should we call you?</label>
      <input id="name" name="name" type="text" autocomplete="given-name" maxlength="80" required enterkeyhint="next">
      <label for="email">Email, if you want reminders</label>
      <p class="hint" id="email-hint">Optional. Reviewers never see it.</p>
      <input id="email" name="email" type="email" inputmode="email" autocomplete="email" maxlength="160" aria-describedby="email-hint" enterkeyhint="done">
      <div class="note"><p><strong>For growth, not for job decisions.</strong> FlowCircuit is a research instrument. It has not been validated for hiring, firing or promotion, and must not be used for them.</p>
      <label class="check"><input type="checkbox" id="terms" name="terms"> I will use FlowCircuit for development only.</label></div>
      <div data-error></div>
      <button class="btn block" type="submit">Continue to the assessment</button>
    </form>
    <p class="small muted">No password. This browser keeps a private key to your results, so use the same browser to come back. You can download or delete your data at any time.</p>
    <p class="small"><a href="${BASE}/sample">See a sample result first</a><span aria-hidden="true"> / </span><a href="${BASE}/import">Took the earlier FlowCircuit? Bring your result over</a></p>
  </div>`, 'Start');
  const f = document.getElementById('f');
  f.name.focus();
  f.addEventListener('submit', (e) => {
    e.preventDefault();
    const name = f.name.value.trim();
    if (!name) { setError(f, new Error('Add the name you want on your results.')); return f.name.focus(); }
    if (f.email.value && !f.email.checkValidity()) { setError(f, new Error('Check the email address, or leave it empty.')); return f.email.focus(); }
    if (!f.terms.checked) { setError(f, new Error('Tick the box to confirm development use only.')); return f.terms.focus(); }
    busy(f.querySelector('button[type=submit]'), async () => {
      try {
        const r = await api('POST', '/people', { name, email: f.email.value.trim() || undefined, accept_terms: true });
        setToken(r.owner_token);
        go('/assessment');
      } catch (err) { setError(f, err); }
    });
  });
}
