/**
 * Scene choreography for the 3D stage.
 *
 * Each scene is a camera + model pose. The stage interpolates between scenes
 * as the page scrolls (see stage.js). Mobile overrides are merged on top.
 */

/** Numeric keys that get interpolated between scenes. */
export const STATE_KEYS = [
  'cx', 'cy', 'cz', // camera position
  'tx', 'ty', 'tz', // camera look-at target
  'px', 'py', 'pz', // model position
  'rx', 'ry', 'rz', // model rotation
  's', // model scale
  'float', // idle-float amount
  'accent', // accent light intensity
  'pipes', // light-pipe emissive intensity
  'lines', // blueprint line draw amount
];

const BASE = {
  cx: 0, cy: 2.3, cz: 7.4,
  tx: 0, ty: 0, tz: 0,
  px: 0, py: 0, pz: 0,
  rx: 0, ry: 0, rz: 0,
  s: 1,
  float: 0,
  accent: 0.35,
  pipes: 0.4,
  lines: 0,
};

const DESKTOP = {
  hero: { cz: 7.3, cy: 2.25, tx: -1.32, ty: 0.02, ry: -0.62, rx: 0.06, float: 1, accent: 0.6, pipes: 0.55 },
  intro: { cx: 0, cy: 1.9, cz: 7.1, tx: -0.95, ty: -0.3, ry: 0.42, rx: 0.04, accent: 0.7, pipes: 0.7 },
  detail: { cx: 0.7, cy: 1, cz: 5.5, tx: 0.62, ty: 0.1, tz: 0.6, ry: -0.2, rx: 0.02, accent: 0.65, pipes: 0.5 },
  performance: { cx: -0.4, cy: 5.8, cz: 5.6, tx: -1.4, ty: -0.2, tz: 0, ry: Math.PI * 0.75, rx: 0, accent: 1, pipes: 1, lines: 1 },
  footerIn: { cx: 0, cy: 3.4, cz: 26, tx: 0, ty: 0.4, ry: -2.7, rx: 0.95, rz: 0.3, s: 0.9, accent: 0, pipes: 0.05 },
  footer: { cx: 0, cy: 1.9, cz: 8.6, tx: 0, ty: -0.72, ry: 0.42, rx: 0.06, float: 1, accent: 0.55, pipes: 1 },
  exit: { cx: 0, cy: 2.6, cz: 11.5, tx: 0, ty: -0.9, ry: Math.PI * 1.02, rx: 0.05, s: 0.85, accent: 0.15, pipes: 0.35, lines: 0 },
};

const MOBILE_OVERRIDES = {
  hero: { cx: 0, cz: 7.8, cy: 2.6, tx: 0, ty: -1.8 },
  intro: { cx: 0, cz: 7.8, cy: 2.4, tx: 0, ty: -1.55 },
  detail: { cx: 0.5, cy: 1.4, cz: 6.2, tx: 0.05, ty: -1.35, tz: 0.5 },
  performance: { cx: -0.3, cy: 8.2, cz: 5.2, tx: 0, ty: -0.6, tz: 2.6 },
  exit: { cz: 12, ty: -2.4 },
  footerIn: { cz: 30, ty: -1.2 },
  footer: { cx: 0, cy: 2.1, cz: 7.8, tx: 0, ty: -2.4 },
};

/** Scene order along the page, used by the stage timeline. */
export const SCENE_NAMES = ['hero', 'intro', 'detail', 'performance', 'exit', 'footerIn', 'footer'];

/** Resolve a full scene state for the current layout. */
export function getScene(name, mobile) {
  const scene = { ...BASE, ...DESKTOP[name] };
  return mobile ? { ...scene, ...(MOBILE_OVERRIDES[name] || {}) } : scene;
}

/** Scroll timing, expressed as fractions of the pinned "experience" section. */
export const TIMING = {
  pinVh: { desktop: 3.6, mobile: 2.4 },
  holds: { intro: [0, 0.24], detail: [0.42, 0.6], performance: [0.8, 1] },
  /** [fadeInStart, fadeInEnd, fadeOutStart, fadeOutEnd] per text panel. */
  text: [
    [0, 0.06, 0.26, 0.32],
    [0.38, 0.44, 0.6, 0.66],
    [0.76, 0.82, null, null],
  ],
  exitVh: 0.9,
  fadeVh: [0.3, 1.1],
  footer: { startVh: 0.7, fadeVh: 0.45, bar: [0.5, 0.85] },
};

/** Portrait / small layouts use the mobile camera rig and model. */
export function isMobileLayout() {
  return window.innerWidth < 768 || window.innerWidth / window.innerHeight < 0.9;
}
