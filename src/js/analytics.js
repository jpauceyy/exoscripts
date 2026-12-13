/**
 * Event tracking. Events are pushed to `window.dataLayer` ONLY once the visitor
 * has granted analytics consent. No third-party script is bundled here.
 */
import { hasAnalyticsConsent } from './consent.js';

const push = (payload) => {
  if (!hasAnalyticsConsent()) return;
  window.dataLayer = window.dataLayer || [];
  window.dataLayer.push(payload);
};

const idle = (fn) => ('requestIdleCallback' in window ? window.requestIdleCallback(fn, { timeout: 1500 }) : setTimeout(fn, 0));

export function initAnalytics() {
  document.addEventListener(
    'click',
    (event) => {
      const el = event.target.closest('[data-track], [data-nav]');
      if (!el) return;
      if (el.dataset.nav) {
        push({ event: 'nav_click', nav_target: el.dataset.nav });
        return;
      }
      if (el.dataset.track !== 'cta') return;
      const payload = {
        cta_id: el.dataset.trackId || '',
        cta_location: el.dataset.trackLocation || '',
        cta_text: (el.textContent || '').replace(/\s+/g, ' ').trim().slice(0, 60),
        destination: el.dataset.trackDestination || '',
      };
      push({ event: 'cta_click', ...payload });
      if (payload.destination === 'discord') push({ event: 'join_discord_click', ...payload });
    },
    { capture: true, passive: true },
  );

  const relay = (type, name, map) =>
    window.addEventListener(type, (event) => idle(() => push({ event: name, ...map(event.detail || {}) })));

  relay('exo:3d:ready', 'exo_3d_ready', (d) => ({ tier: d.tier, load_ms: d.loadMs }));
  relay('exo:3d:fallback', 'exo_3d_fallback', (d) => ({ reason: d.reason }));
  relay('exo:3d:stage', 'exo_3d_stage_view', (d) => ({ stage: d.stage }));
  relay('exo:3d:progress', 'exo_3d_progress', (d) => ({ percent: d.pct }));
}
