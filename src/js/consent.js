/**
 * Cookie / local-storage consent (UK GDPR + PECR style).
 *
 * - Essential storage (this consent choice itself) needs no consent.
 * - Analytics is OFF until the visitor opts in. Nothing is sent anywhere by
 *   this site; consent state is exposed via `window.dataLayer` (Google Consent
 *   Mode v2 format) and the `exo:consent` event so a tag manager can honour it.
 */
const STORAGE_KEY = 'exo_consent_v1';
const MAX_AGE_MS = 365 * 24 * 60 * 60 * 1000;

window.dataLayer = window.dataLayer || [];
function gtag() {
  window.dataLayer.push(arguments); // eslint-disable-line prefer-rest-params
}

let state = read();
const listeners = new Set();

function read() {
  try {
    const raw = JSON.parse(localStorage.getItem(STORAGE_KEY) || 'null');
    if (!raw || typeof raw.analytics !== 'boolean' || Date.now() - raw.ts > MAX_AGE_MS) return null;
    return raw;
  } catch {
    return null;
  }
}

function write(analytics) {
  state = { analytics, ts: Date.now() };
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    /* storage blocked — choice lasts for this page view only */
  }
}

function pushConsentMode(analytics, command) {
  const value = analytics ? 'granted' : 'denied';
  gtag('consent', command, {
    analytics_storage: value,
    ad_storage: 'denied',
    ad_user_data: 'denied',
    ad_personalization: 'denied',
    functionality_storage: 'granted',
    security_storage: 'granted',
  });
}

export const hasAnalyticsConsent = () => state?.analytics === true;
export const onConsentChange = (fn) => listeners.add(fn);

function commit(analytics) {
  write(analytics);
  pushConsentMode(analytics, 'update');
  window.dispatchEvent(new CustomEvent('exo:consent', { detail: { analytics } }));
  listeners.forEach((fn) => fn({ analytics }));
}

/* ---------- Banner UI ---------- */

const TEMPLATE = `
<div class="cookie-bar__panel" role="dialog" aria-modal="false" aria-labelledby="cookie-title" aria-describedby="cookie-desc">
  <div class="cookie-bar__head">
    <span class="cookie-bar__icon" aria-hidden="true">
      <svg viewBox="0 0 20 20" fill="none"><circle cx="10" cy="10" r="7" stroke="currentColor" stroke-width="1.5"/><path d="M10 1v4M10 15v4M1 10h4M15 10h4" stroke="currentColor" stroke-width="1.5"/></svg>
    </span>
    <h2 id="cookie-title" class="cookie-bar__title">Your privacy</h2>
  </div>
  <p id="cookie-desc" class="cookie-bar__text">
    We use a small amount of browser storage to remember this choice. With your permission we'd also like to
    measure how the site is used so we can improve it. Nothing optional runs unless you accept.
    <a href="/privacy-policy/">Privacy policy</a> · <a href="/terms-and-conditions/">Terms</a>
  </p>

  <div class="cookie-bar__prefs" id="cookie-prefs" hidden>
    <div class="cookie-bar__row">
      <div>
        <p class="cookie-bar__row-title">Essential</p>
        <p class="cookie-bar__row-text">Remembers your cookie choice. Always on.</p>
      </div>
      <span class="cookie-switch cookie-switch--locked" aria-hidden="true"><span></span></span>
    </div>
    <div class="cookie-bar__row">
      <div>
        <p class="cookie-bar__row-title" id="cookie-analytics-label">Analytics</p>
        <p class="cookie-bar__row-text">Anonymous usage statistics (pages, clicks, device type).</p>
      </div>
      <button type="button" class="cookie-switch" role="switch" aria-checked="false" aria-labelledby="cookie-analytics-label" data-cookie-analytics><span></span></button>
    </div>
  </div>

  <div class="cookie-bar__actions">
    <button type="button" class="btn btn--primary btn--sm" data-cookie-accept>Accept all</button>
    <button type="button" class="btn btn--ghost btn--sm" data-cookie-reject>Reject all</button>
    <button type="button" class="cookie-bar__link" data-cookie-customise aria-expanded="false" aria-controls="cookie-prefs">Customise</button>
    <button type="button" class="btn btn--primary btn--sm" data-cookie-save hidden>Save choices</button>
  </div>
</div>`;

let bar = null;

function buildBar() {
  bar = document.createElement('div');
  bar.className = 'cookie-bar';
  bar.innerHTML = TEMPLATE;
  document.body.append(bar);

  const prefs = bar.querySelector('#cookie-prefs');
  const customise = bar.querySelector('[data-cookie-customise]');
  const save = bar.querySelector('[data-cookie-save]');
  const toggle = bar.querySelector('[data-cookie-analytics]');

  const close = () => {
    bar.classList.remove('is-visible');
    setTimeout(() => bar?.setAttribute('hidden', ''), 400);
  };

  bar.querySelector('[data-cookie-accept]').addEventListener('click', () => {
    commit(true);
    close();
  });
  bar.querySelector('[data-cookie-reject]').addEventListener('click', () => {
    commit(false);
    close();
  });
  customise.addEventListener('click', () => {
    const open = prefs.hidden;
    prefs.hidden = !open;
    save.hidden = !open;
    customise.setAttribute('aria-expanded', String(open));
    customise.textContent = open ? 'Hide options' : 'Customise';
  });
  toggle.addEventListener('click', () => {
    toggle.setAttribute('aria-checked', String(toggle.getAttribute('aria-checked') !== 'true'));
  });
  save.addEventListener('click', () => {
    commit(toggle.getAttribute('aria-checked') === 'true');
    close();
  });
}

export function openConsent() {
  if (!bar) buildBar();
  bar.removeAttribute('hidden');
  const toggle = bar.querySelector('[data-cookie-analytics]');
  toggle.setAttribute('aria-checked', String(hasAnalyticsConsent()));
  // next frame so the transition runs
  requestAnimationFrame(() => bar.classList.add('is-visible'));
  bar.querySelector('.cookie-bar__panel').focus?.();
}

export function initConsent() {
  pushConsentMode(hasAnalyticsConsent(), 'default');
  if (!state) {
    // Defer so the banner never competes with the LCP image.
    const show = () => openConsent();
    if ('requestIdleCallback' in window) window.requestIdleCallback(show, { timeout: 2500 });
    else setTimeout(show, 1200);
  }
  document.addEventListener('click', (event) => {
    if (event.target.closest('[data-cookie-settings]')) openConsent();
  });
}
