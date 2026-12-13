/**
 * Intro splash: clones the header mark, lets CSS draw it in, then dismisses.
 * Shown once per session; skipped for reduced-motion (decided in the inline
 * <head> script, which only adds `exo-splash` when it should run).
 */
const SESSION_KEY = 'exo_splash';
const HOLD_MS = 2400;

export function initSplash() {
  const html = document.documentElement;
  const root = document.querySelector('[data-splash]');
  if (!root || !html.classList.contains('exo-splash')) return;

  const source = document.querySelector('.site-logo__mark');
  if (!source) {
    html.classList.remove('exo-splash');
    return;
  }

  const logo = source.cloneNode(true);
  logo.setAttribute('class', 'splash__logo');
  logo.querySelectorAll('path').forEach((path) => path.setAttribute('pathLength', '1'));
  root.querySelector('.splash__stage').prepend(logo);

  let done = false;
  const finish = () => {
    if (done) return;
    done = true;
    root.classList.add('is-leaving');
    try {
      sessionStorage.setItem(SESSION_KEY, '1');
    } catch {
      /* private mode — splash may repeat, which is harmless */
    }
    // Release the hero entrance as the curtain lifts.
    setTimeout(() => html.classList.remove('exo-splash'), 350);
    setTimeout(() => root.remove(), 1000);
  };

  const timer = setTimeout(finish, HOLD_MS);
  const skip = () => {
    clearTimeout(timer);
    finish();
  };
  root.addEventListener('click', skip, { once: true });
  window.addEventListener('keydown', skip, { once: true });
}
