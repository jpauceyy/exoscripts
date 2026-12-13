/** Site entry point. Page-specific features no-op when their markup is absent. */
import '../css/main.css';
import { gsap } from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { initAnalytics } from './analytics.js';
import { initConsent } from './consent.js';
import { createSmoothScroll, initHeaderAndAnchors } from './smooth-scroll.js';
import { initReveals } from './reveal.js';
import { initPins } from './pins.js';
import { initSliders } from './slider.js';
import { initSplash } from './splash.js';
import { initKineticGrid } from './kinetic-grid.js';

gsap.registerPlugin(ScrollTrigger);
ScrollTrigger.config({ ignoreMobileResize: true });

const html = document.documentElement;
const motion = html.classList.contains('exo-motion');
html.classList.add('exo-anim');

/** Detect software / missing WebGL before we commit to the 3D layout. */
function webglBlockReason() {
  if (window.__EXO_FORCE_3D) return null;
  try {
    const gl = document.createElement('canvas').getContext('webgl2', { failIfMajorPerformanceCaveat: true });
    if (!gl) return 'no_webgl';
    const info = gl.getExtension('WEBGL_debug_renderer_info');
    const renderer = String(gl.getParameter(info ? info.UNMASKED_RENDERER_WEBGL : gl.RENDERER) || '');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /swiftshader|llvmpipe|software|basic render/i.test(renderer) ? 'software_renderer' : null;
  } catch {
    return 'no_webgl';
  }
}

const hasStage = Boolean(document.getElementById('exo-stage'));

if (html.classList.contains('exo-3d') && !hasStage) {
  html.classList.replace('exo-3d', 'exo-static'); // legal / text pages have no 3D stage
} else if (html.classList.contains('exo-3d')) {
  const reason = webglBlockReason();
  if (reason) {
    html.classList.replace('exo-3d', 'exo-static');
    window.addEventListener(
      'load',
      () => window.dispatchEvent(new CustomEvent('exo:3d:fallback', { detail: { reason } })),
      { once: true },
    );
  }
}

initSplash();
initKineticGrid();
initConsent();
initAnalytics();

const lenis = motion ? createSmoothScroll() : null;
const pins = initPins({ motion });
initHeaderAndAnchors({ lenis });
initSliders();

const idle = window.requestIdleCallback || ((fn) => setTimeout(fn, 1));
idle(
  () => {
    initReveals({ motion });
    ScrollTrigger.refresh();
  },
  { timeout: 800 },
);

window.__exo = { lenis, ScrollTrigger };
document.fonts?.ready.then(() => ScrollTrigger.refresh());

window.addEventListener('exo:3d:fallback', () => {
  html.classList.remove('exo-3d');
  html.classList.add('exo-static');
  pins.revertExperience();
  ScrollTrigger.refresh();
});

// 3D stage (lazy)
if (hasStage) import('./stage-boot.js');
