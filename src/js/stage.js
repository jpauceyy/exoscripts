/**
 * 3D stage controller. Loads the model, maps scroll position to a scene
 * (see scenes.js), smooths the pose each frame and drives the anchor labels.
 * Dispatches `exo:3d:*` window events that analytics/fallback logic listen to.
 */
import { gsap } from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { createRig } from './stage-rig.js';
import { SCENE_NAMES, STATE_KEYS, TIMING, getScene, isMobileLayout } from './scenes.js';

const clamp01 = (v) => Math.min(1, Math.max(0, v));
const easeInOutQuad = (t) => (t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2);
const emit = (name, detail = {}) => window.dispatchEvent(new CustomEvent(name, { detail }));
const withTimeout = (promise, ms) =>
  Promise.race([promise, new Promise((_, reject) => setTimeout(() => reject(new Error('timeout')), ms))]);

const SOFTWARE_RENDERER = /swiftshader|llvmpipe|software|basic render|microsoft basic/i;

export async function start({ root, loadModel, timeoutMs = 8000, tier }) {
  const html = document.documentElement;
  const canvasHost = root.querySelector('.exo-stage__canvas');
  const anchorEls = [...document.querySelectorAll('[data-exo-anchor]')];
  const startedAt = performance.now();

  let destroyed = false;
  let rig;
  let resizeObserver = null;
  let tick = null;
  let onRefresh = null;

  const canvas = document.createElement('canvas');
  canvas.setAttribute('aria-hidden', 'true');
  canvasHost.append(canvas);

  function teardown() {
    if (destroyed) return;
    destroyed = true;
    if (tick) gsap.ticker.remove(tick);
    if (onRefresh) ScrollTrigger.removeEventListener('refresh', onRefresh);
    resizeObserver?.disconnect();
    try {
      rig.dispose();
    } catch {
      /* context already lost */
    }
    canvas.remove();
    anchorEls.forEach((el) => el.style.setProperty('--ao', '0'));
  }

  function fail(reason) {
    if (destroyed) return;
    teardown();
    root.classList.remove('is-ready');
    html.style.setProperty('--stage-opacity', '1');
    emit('exo:3d:fallback', { reason });
  }

  try {
    rig = createRig({ canvas, tier });
  } catch {
    canvas.remove();
    emit('exo:3d:fallback', { reason: 'no_webgl' });
    return null;
  }

  try {
    const gl = rig.renderer.getContext();
    const info = gl.getExtension('WEBGL_debug_renderer_info');
    const renderer = String(gl.getParameter(info ? info.UNMASKED_RENDERER_WEBGL : gl.RENDERER) || '');
    if (SOFTWARE_RENDERER.test(renderer) && !window.__EXO_FORCE_3D) {
      fail('software_renderer');
      return null;
    }
  } catch {
    /* debug info unavailable — carry on */
  }

  canvas.addEventListener('webglcontextlost', (event) => {
    event.preventDefault();
    fail('context_lost');
  });

  let mobile = isMobileLayout();
  try {
    await withTimeout(rig.load(loadModel(mobile)), timeoutMs);
  } catch (error) {
    fail(error?.message === 'timeout' ? 'timeout' : 'load_error');
    return null;
  }

  // ---- sizing ------------------------------------------------------------
  const coarsePointer = window.matchMedia('(pointer: coarse)').matches;
  let width = 0;
  let height = 0;
  let sceneStates = {};
  let dirty = true;

  const rebuildScenes = () => {
    mobile = isMobileLayout();
    sceneStates = Object.fromEntries(SCENE_NAMES.map((name) => [name, getScene(name, mobile)]));
  };

  const resize = (w, h) => {
    // Ignore the mobile URL-bar resize jitter.
    if (coarsePointer && w === width && Math.abs(h - height) < 120) return;
    width = w;
    height = h;
    const ratio = Math.min(
      window.devicePixelRatio || 1,
      tier === 'high' ? 2 : 1.5,
      Math.sqrt(2.6e6 / (width * height)),
    );
    rig.renderer.setPixelRatio(Math.max(1, ratio));
    rig.setSize(width, height);
    rebuildScenes();
    dirty = true;
  };

  resizeObserver = new ResizeObserver(([entry]) =>
    resize(Math.round(entry.contentRect.width), Math.round(entry.contentRect.height)),
  );
  resizeObserver.observe(canvasHost);
  const rect = canvasHost.getBoundingClientRect();
  resize(Math.round(rect.width) || window.innerWidth, Math.round(rect.height) || window.innerHeight);

  // ---- scroll → scene timeline --------------------------------------------
  let keyframes = []; // [scrollY, sceneName]
  let atmosFade = [Infinity, Infinity];
  let footerFade = [Infinity, Infinity];
  let footerEnd = Infinity;
  let anchorRange = [0, 0, 0, 0];
  let experience = { start: 0, end: 1 };

  onRefresh = () => {
    const vh = window.innerHeight;
    const trigger = ScrollTrigger.getById('exo-experience');
    const start = trigger ? trigger.start : vh;
    const end = trigger ? trigger.end : vh * 2;
    const span = Math.max(1, end - start);
    const holds = TIMING.holds;
    experience = { start, end };

    keyframes = [
      [0, 'hero'],
      [start, 'intro'],
      [start + holds.intro[1] * span, 'intro'],
      [start + holds.detail[0] * span, 'detail'],
      [start + holds.detail[1] * span, 'detail'],
      [start + holds.performance[0] * span, 'performance'],
      [end, 'performance'],
      [end + TIMING.exitVh * vh, 'exit'],
    ];
    atmosFade = [end + TIMING.fadeVh[0] * vh, end + TIMING.fadeVh[1] * vh];

    const footer = document.querySelector('[data-exo-scene="footer"]');
    footerFade = [Infinity, Infinity];
    footerEnd = Infinity;
    if (footer) {
      const footerTop = footer.getBoundingClientRect().top + window.scrollY;
      const maxScroll = Math.max(0, document.documentElement.scrollHeight - vh);
      const footerStart = Math.max(keyframes[keyframes.length - 1][0] + 1, footerTop - TIMING.footer.startVh * vh);
      if (maxScroll > footerStart) {
        keyframes.push([footerStart, 'footerIn'], [maxScroll, 'footer']);
        footerFade = [footerStart, footerStart + TIMING.footer.fadeVh * vh];
        footerEnd = maxScroll;
      }
    }

    const [, , detailOutStart, detailOutEnd] = TIMING.text[1];
    anchorRange = [
      start + 0.34 * span,
      start + holds.detail[0] * span,
      start + detailOutStart * span,
      start + detailOutEnd * span,
    ];
    dirty = true;
  };
  ScrollTrigger.addEventListener('refresh', onRefresh);
  onRefresh();

  const scratch = Object.fromEntries(STATE_KEYS.map((k) => [k, 0]));
  function sample(scrollY) {
    let i = 0;
    while (i < keyframes.length - 2 && scrollY >= keyframes[i + 1][0]) i += 1;
    const [fromY, fromName] = keyframes[i];
    const [toY, toName] = keyframes[i + 1];
    const t = easeInOutQuad(clamp01((scrollY - fromY) / Math.max(1, toY - fromY)));
    const from = sceneStates[fromName];
    const to = sceneStates[toName];
    for (const key of STATE_KEYS) scratch[key] = from[key] + (to[key] - from[key]) * t;
    return scratch;
  }

  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  const current = { ...sample(window.scrollY) };
  Object.assign(rig.state, current);
  rig.render(0);
  requestAnimationFrame(() => root.classList.add('is-ready'));
  emit('exo:3d:ready', { tier, loadMs: Math.round(performance.now() - startedAt) });

  // ---- analytics milestones -----------------------------------------------
  const firedStages = new Set();
  const firedProgress = new Set();
  const trackProgress = (scrollY) => {
    const progress = (scrollY - experience.start) / (experience.end - experience.start);
    [
      [0, 'intro'],
      [TIMING.holds.detail[0], 'detail'],
      [TIMING.holds.performance[0], 'performance'],
      [1.05, 'exit'],
    ].forEach(([at, stage]) => {
      if (progress >= at && !firedStages.has(stage)) {
        firedStages.add(stage);
        emit('exo:3d:stage', { stage });
      }
    });
    if (scrollY >= footerEnd - 2 && !firedStages.has('footer')) {
      firedStages.add('footer');
      emit('exo:3d:stage', { stage: 'footer' });
    }
    [25, 50, 75, 100].forEach((pct) => {
      if (progress >= pct / 100 - 0.001 && !firedProgress.has(pct)) {
        firedProgress.add(pct);
        emit('exo:3d:progress', { pct });
      }
    });
  };

  // ---- port labels ----------------------------------------------------------
  let anchorsShown = false;
  const updateAnchors = (scrollY) => {
    const [inStart, inEnd, outStart, outEnd] = anchorRange;
    const amount =
      scrollY < inStart || scrollY > outEnd
        ? 0
        : scrollY < inEnd
          ? (scrollY - inStart) / (inEnd - inStart)
          : scrollY > outStart
            ? 1 - (scrollY - outStart) / (outEnd - outStart)
            : 1;

    if (amount <= 0.001) {
      if (anchorsShown) {
        anchorEls.forEach((el) => el.style.setProperty('--ao', '0'));
        anchorsShown = false;
      }
      return;
    }
    anchorsShown = true;
    const positions = rig.anchors(width, height);
    anchorEls.forEach((el, index) => {
      const p = positions[el.dataset.exoAnchor];
      if (!p) return;
      el.style.setProperty('--ax', `${p.x.toFixed(1)}px`);
      el.style.setProperty('--ay', `${p.y.toFixed(1)}px`);
      el.style.setProperty('--ao', clamp01(amount * 1.4 - index * 0.12).toFixed(3));
    });
    document.querySelector('[data-exp-panel="detail"]')?.style.setProperty('--anchors', amount.toFixed(3));
  };

  // ---- render loop ----------------------------------------------------------
  let floatTime = 0;
  let lastFrame = performance.now();
  let visible = true;
  let lastScroll = -1;

  tick = () => {
    const now = performance.now();
    const dt = Math.min((now - lastFrame) / 1000, 0.1);
    lastFrame = now;
    if (document.hidden) return;

    const scrollY = window.scrollY;
    const target = sample(scrollY);
    const ease = 1 - Math.exp(-dt * 6.5);
    let delta = 0;
    for (const key of STATE_KEYS) {
      const diff = target[key] - current[key];
      current[key] += diff * ease;
      delta = Math.max(delta, Math.abs(diff));
    }
    if (reducedMotion.matches) current.float = 0;

    const atmos = 1 - clamp01((scrollY - atmosFade[0]) / (atmosFade[1] - atmosFade[0]));
    const footer = clamp01((scrollY - footerFade[0]) / (footerFade[1] - footerFade[0]));
    const stageOpacity = Math.max(atmos, footer);
    html.style.setProperty('--stage-opacity', stageOpacity.toFixed(3));
    html.style.setProperty('--atmos-opacity', atmos.toFixed(3));
    html.style.setProperty('--footer-opacity', footer.toFixed(3));

    if (stageOpacity <= 0.001) {
      if (visible) {
        visible = false;
        root.style.visibility = 'hidden';
      }
      return;
    }
    if (!visible) {
      visible = true;
      root.style.visibility = '';
    }

    const floating = current.float > 0.002;
    if (floating) floatTime += dt;
    const idle = !dirty && !floating && delta < 1e-4 && scrollY === lastScroll;
    if (idle) return;

    dirty = false;
    lastScroll = scrollY;
    Object.assign(rig.state, current);
    rig.render(floatTime);
    updateAnchors(scrollY);
    trackProgress(scrollY);
  };
  gsap.ticker.add(tick);

  // Restore after bfcache navigation.
  window.addEventListener(
    'pagehide',
    (event) => {
      teardown();
      if (event.persisted) {
        window.addEventListener('pageshow', () => start({ root, loadModel, timeoutMs, tier }), { once: true });
      }
    },
    { once: true },
  );

  return { teardown };
}
