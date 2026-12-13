/**
 * Three.js rig for the XIM MATRIX hero model: renderer, lights, shadow blob,
 * blueprint line decoration, and the per-frame pose application.
 */
import {
  ACESFilmicToneMapping,
  AmbientLight,
  Box3,
  BufferGeometry,
  CanvasTexture,
  Color,
  DirectionalLight,
  Float32BufferAttribute,
  Group,
  LineBasicMaterial,
  LineSegments,
  MathUtils,
  Mesh,
  MeshBasicMaterial,
  PerspectiveCamera,
  PlaneGeometry,
  PMREMGenerator,
  PointLight,
  Scene,
  SRGBColorSpace,
  Vector3,
  WebGLRenderer,
} from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { STATE_KEYS } from './scenes.js';

const ACCENT = new Color('#32B9FF');
const BASE_FOV = 26;

/** Port / lid positions on the model, in model space (anchor labels follow these). */
const ANCHOR_POINTS = {
  usbA: new Vector3(-0.56, 0.29, 0.975),
  usbC: new Vector3(-0.12, 0.25, 0.975),
  rj45: new Vector3(0.42, 0.275, 0.975),
  lid: new Vector3(0, 0.665, 0),
};

/** Soft radial "contact shadow" texture. */
function createShadowTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 256;
  const ctx = canvas.getContext('2d');
  const gradient = ctx.createRadialGradient(128, 128, 0, 128, 128, 128);
  gradient.addColorStop(0, 'rgba(0,0,0,0.85)');
  gradient.addColorStop(0.45, 'rgba(0,0,0,0.45)');
  gradient.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, 256, 256);
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  return texture;
}

/** Blueprint corner brackets, axis ticks and dashed ring drawn under the model. */
function createBlueprintLines() {
  const points = [];
  const segment = (a, b) => points.push(...a, ...b);

  for (const [sx, sz] of [[1, 1], [-1, 1], [-1, -1], [1, -1]]) {
    segment([sx * 1.42, 0, sz * 1.42], [sx * (1.42 - 0.16), 0, sz * 1.42]);
    segment([sx * 1.42, 0, sz * 1.42], [sx * 1.42, 0, sz * (1.42 - 0.16)]);
  }

  const edge = 1.62;
  segment([-1, 0, edge], [1, 0, edge]);
  segment([-1, 0, edge - 0.06], [-1, 0, edge + 0.06]);
  segment([1, 0, edge - 0.06], [1, 0, edge + 0.06]);
  segment([edge, 0, -1], [edge, 0, 1]);
  segment([edge - 0.06, 0, -1], [edge + 0.06, 0, -1]);
  segment([edge - 0.06, 0, 1], [edge + 0.06, 0, 1]);

  const radius = 1.95;
  const steps = 96;
  for (let i = 0; i < steps; i += 1) {
    if (i % 12 > 9) continue; // dashed
    const a0 = (i / steps) * Math.PI * 2;
    const a1 = ((i + 1) / steps) * Math.PI * 2;
    segment(
      [Math.cos(a0) * radius, 0, Math.sin(a0) * radius],
      [Math.cos(a1) * radius, 0, Math.sin(a1) * radius],
    );
  }

  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute(points, 3));
  const material = new LineBasicMaterial({ color: ACCENT, transparent: true, opacity: 0, depthWrite: false });
  const lines = new LineSegments(geometry, material);
  lines.userData.count = points.length / 3;
  geometry.setDrawRange(0, 0);
  return lines;
}

/** Decode a `.glb.js` module (base64 GLB default export) or load a plain URL. */
async function parseModel(loader, source) {
  if (typeof source === 'function') {
    const module = await source();
    const bytes = Uint8Array.from(atob(module.default), (c) => c.charCodeAt(0));
    return loader.parseAsync(bytes.buffer, '');
  }
  return loader.loadAsync(source);
}

export function createRig({ canvas, tier = 'high', width, height }) {
  const high = tier === 'high';
  const renderer = new WebGLRenderer({
    canvas,
    alpha: true,
    antialias: high,
    powerPreference: high ? 'high-performance' : 'default',
  });
  renderer.setClearColor(0, 0);
  renderer.outputColorSpace = SRGBColorSpace;
  renderer.toneMapping = ACESFilmicToneMapping;
  renderer.toneMappingExposure = 0.92;
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, high ? 2 : 1.5));

  const scene = new Scene();
  const pmrem = new PMREMGenerator(renderer);
  const environment = pmrem.fromScene(new RoomEnvironment(), 0.04);
  scene.environment = environment.texture;
  scene.environmentIntensity = 0.55;
  pmrem.dispose();

  const camera = new PerspectiveCamera(BASE_FOV, 1, 0.1, 100);
  const lookTarget = new Vector3();

  // Lighting
  const key = new DirectionalLight(0xffffff, 1.9);
  key.position.set(-3.5, 6, 4.5);
  const rimBlue = new DirectionalLight(0xd6e8ff, 3.6);
  rimBlue.position.set(3.5, 3.2, -5);
  const rimCool = new DirectionalLight(0xbfdfff, 2.2);
  rimCool.position.set(-5, 2.4, -3.5);
  const accentA = new PointLight(ACCENT, 0, 0, 2);
  accentA.position.set(-2.2, 0.15, 1.9);
  const accentB = new PointLight(ACCENT, 0, 0, 2);
  accentB.position.set(1.8, 1.6, -2.4);
  const ambient = new AmbientLight(0x9fb4cc, 0.12);
  scene.add(key, rimBlue, rimCool, accentA, accentB, ambient);

  // Hierarchy: pose (scroll-driven) > bob (idle float) > model
  const pose = new Group();
  const bob = new Group();
  pose.add(bob);
  scene.add(pose);

  const shadow = new Mesh(
    new PlaneGeometry(3.6, 3.6),
    new MeshBasicMaterial({ map: createShadowTexture(), transparent: true, depthWrite: false, opacity: 0.6 }),
  );
  shadow.rotation.x = -Math.PI / 2;
  pose.add(shadow);

  const blueprint = createBlueprintLines();
  pose.add(blueprint);

  const state = Object.fromEntries(STATE_KEYS.map((k) => [k, 0]));
  state.s = 1;

  const lightPipes = [];
  const anchorPoints = {};
  const projected = new Vector3();

  async function load(source) {
    const loader = new GLTFLoader();
    loader.setMeshoptDecoder(MeshoptDecoder);
    const gltf = await parseModel(loader, source);
    const model = gltf.scene;

    const box = new Box3().setFromObject(model);
    const center = box.getCenter(new Vector3());
    const size = box.getSize(new Vector3());
    model.position.set(-center.x, -box.min.y - size.y / 2, -center.z);

    Object.entries(ANCHOR_POINTS).forEach(([name, point]) => {
      anchorPoints[name] = point.clone().add(model.position);
    });
    shadow.position.y = -size.y / 2 - 0.002;
    blueprint.position.y = -size.y / 2 + 0.002;

    model.traverse((node) => {
      if (!node.isMesh) return;
      const name = node.material?.name || '';
      if (name === 'LightPipe') {
        node.material.emissive = new Color('#eaf6ff');
        lightPipes.push(node.material);
      }
      if (name === 'Lid_SoftTouch') node.material.envMapIntensity = 0.9;
    });

    bob.add(model);
    return model;
  }

  function setSize(w, h) {
    renderer.setSize(w, h, false);
    const aspect = w / h;
    camera.aspect = aspect;
    // Widen the vertical FOV on portrait screens so the model stays in frame.
    camera.fov =
      aspect < 0.9
        ? (2 * Math.atan(Math.tan((BASE_FOV * Math.PI) / 360) / aspect) * 180) / Math.PI
        : BASE_FOV;
    camera.updateProjectionMatrix();
  }

  /** Apply the current interpolated `state` (plus idle-float time) to the scene. */
  function apply(time = 0) {
    const floatAmount = state.float;
    camera.position.set(state.cx, state.cy, state.cz);
    lookTarget.set(state.tx, state.ty, state.tz);
    camera.lookAt(lookTarget);

    pose.position.set(state.px, state.py, state.pz);
    pose.rotation.set(state.rx, state.ry, state.rz);
    pose.scale.setScalar(state.s);

    bob.position.y = Math.sin(time * 0.9) * 0.045 * floatAmount;
    bob.rotation.y = Math.sin(time * 0.22) * 0.22 * floatAmount;
    bob.rotation.z = Math.sin(time * 0.6 + 1.2) * 0.012 * floatAmount;

    shadow.material.opacity = 0.62 - bob.position.y * 2.2;
    shadow.scale.setScalar(1 - bob.position.y * 0.6);

    accentA.intensity = state.accent * 26;
    accentB.intensity = state.accent * 34;
    lightPipes.forEach((m) => {
      m.emissiveIntensity = 0.6 + state.pipes * 1.4;
    });

    blueprint.material.opacity = state.lines * 0.85;
    blueprint.geometry.setDrawRange(
      0,
      Math.floor((blueprint.userData.count * MathUtils.clamp(state.lines * 1.15, 0, 1)) / 2) * 2,
    );
    blueprint.visible = state.lines > 0.001;
  }

  function render(time) {
    apply(time);
    renderer.render(scene, camera);
  }

  /** Project the port anchors to screen pixels for the HTML labels. */
  function anchors(w, h) {
    const out = {};
    pose.updateMatrixWorld(true);
    Object.entries(anchorPoints).forEach(([name, point]) => {
      projected.copy(point).applyMatrix4(bob.matrixWorld).project(camera);
      out[name] = {
        x: (projected.x * 0.5 + 0.5) * w,
        y: (-projected.y * 0.5 + 0.5) * h,
        visible: projected.z < 1,
      };
    });
    return out;
  }

  function dispose() {
    scene.traverse((node) => {
      node.geometry?.dispose();
      const materials = Array.isArray(node.material) ? node.material : node.material ? [node.material] : [];
      materials.forEach((material) => {
        Object.values(material).forEach((value) => value?.isTexture && value.dispose());
        material.dispose();
      });
    });
    environment.dispose();
    renderer.dispose();
    renderer.forceContextLoss();
  }

  if (width && height) setSize(width, height);

  return { renderer, scene, camera, state, load, setSize, apply, render, anchors, dispose };
}
