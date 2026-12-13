/**
 * Decides whether to boot the 3D stage, then lazy-loads it (Three.js is large,
 * so it stays out of the critical path). Falls back to the static poster.
 */
const html = document.documentElement;
const root = document.getElementById('exo-stage');

const fallback = (reason) =>
  window.dispatchEvent(new CustomEvent('exo:3d:fallback', { detail: { reason } }));

/** 'high' on capable desktops, 'medium' otherwise. */
function pickTier() {
  const small = window.matchMedia('(max-width: 1023px)').matches;
  const coarse = window.matchMedia('(pointer: coarse)').matches;
  const cores = navigator.hardwareConcurrency || 4;
  return !small && !coarse && cores >= 4 ? 'high' : 'medium';
}

const loadModel = (mobile) =>
  mobile ? () => import('../models/xim-matrix-mobile.glb.js') : () => import('../models/xim-matrix.glb.js');

if (root && html.classList.contains('exo-3d')) {
  const poster = root.querySelector('.exo-stage__poster img');
  const posterReady =
    !poster || poster.complete
      ? Promise.resolve()
      : new Promise((resolve) => {
          poster.addEventListener('load', resolve, { once: true });
          poster.addEventListener('error', resolve, { once: true });
        });

  posterReady
    .then(
      () =>
        new Promise((resolve) => {
          if ('requestIdleCallback' in window) window.requestIdleCallback(resolve, { timeout: 2000 });
          else setTimeout(resolve, 200);
        }),
    )
    .then(() => import('./stage.js'))
    .then((stage) => stage.start({ root, loadModel, timeoutMs: 8000, tier: pickTier() }))
    .catch((error) => fallback(error?.reason || 'load_error'));
}
