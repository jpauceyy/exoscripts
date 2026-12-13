/**
 * Kinetic grid background: a canvas grid that warps toward the pointer and
 * ripples on click. Vanilla port of the React "KineticGrid" component, themed
 * to EXO (transparent so the 3D stage and page backgrounds show through).
 * Desktop / fine-pointer, motion-enabled visitors only.
 */
const CELL_SIZE = 55;
const INFLUENCE_RADIUS = 260;
const MAX_WARP = 24;
const DOT_SPACING = 28;
const LERP_SPEED = 0.08;
const EDGE_MARGIN = 1.5;

const LINE_BASE = { r: 255, g: 255, b: 255, a: 0.07 };
const LINE_ACTIVE = { r: 50, g: 185, b: 255, a: 0.85 };
const NODE_BASE = { r: 255, g: 255, b: 255, a: 0.14 };
const NODE_ACTIVE = { r: 50, g: 185, b: 255, a: 1 };
const GLOW = '50,185,255';
const NODE_BASE_RADIUS = 1.6;
const NODE_ACTIVE_RADIUS = 3;

const lerp = (a, b, t) => a + (b - a) * t;
const smoothstep = (v) => v * v * (3 - 2 * v);
const lerpColor = (a, b, t) =>
  `rgba(${Math.round(lerp(a.r, b.r, t))},${Math.round(lerp(a.g, b.g, t))},${Math.round(lerp(a.b, b.b, t))},${lerp(a.a, b.a, t).toFixed(3)})`;

export function initKineticGrid() {
  const finePointer = window.matchMedia('(hover: hover) and (pointer: fine)').matches;
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (!finePointer || reduced) return;

  const canvas = document.createElement('canvas');
  canvas.className = 'kinetic-grid';
  canvas.setAttribute('aria-hidden', 'true');
  document.body.prepend(canvas);
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  let W = 0;
  let H = 0;
  let raf = 0;
  const mouse = { x: -9999, y: -9999 };
  const target = { x: -9999, y: -9999 };
  const ripples = [];

  function resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    W = window.innerWidth;
    H = window.innerHeight;
    canvas.width = Math.round(W * dpr);
    canvas.height = Math.round(H * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  /** Returns the warped position of a grid node and how close the pointer is (0–1). */
  function warp(gx, gy, col, row, cols, rows) {
    // Pin the outer rows/columns so the grid never tears at the viewport edge.
    const colPin = Math.min(col / EDGE_MARGIN, (cols - 1 - col) / EDGE_MARGIN, 1);
    const rowPin = Math.min(row / EDGE_MARGIN, (rows - 1 - row) / EDGE_MARGIN, 1);
    const pin = colPin * colPin * rowPin * rowPin;

    const dx = gx - mouse.x;
    const dy = gy - mouse.y;
    const dist = Math.hypot(dx, dy);
    const proximity = Math.max(0, 1 - dist / INFLUENCE_RADIUS) * pin;

    let rx = 0;
    let ry = 0;
    for (const r of ripples) {
      const rdx = gx - r.x;
      const rdy = gy - r.y;
      const diff = Math.hypot(rdx, rdy) - r.radius;
      const waveWidth = 55;
      if (Math.abs(diff) < waveWidth) {
        const strength = (1 - Math.abs(diff) / waveWidth) * r.opacity * 18 * pin;
        const angle = Math.atan2(rdy, rdx);
        const sign = diff < 0 ? -1 : 1;
        rx -= Math.cos(angle) * strength * sign;
        ry -= Math.sin(angle) * strength * sign;
      }
    }

    if (dist < INFLUENCE_RADIUS && dist > 0 && pin > 0) {
      const t = dist / INFLUENCE_RADIUS;
      const eased = t < 0.01 ? 0 : (1 - t) * (1 - t) * Math.min(1, dist / 60);
      const amount = eased * MAX_WARP * pin;
      const angle = Math.atan2(dy, dx);
      return { x: gx - Math.cos(angle) * amount + rx, y: gy - Math.sin(angle) * amount + ry, proximity };
    }
    return { x: gx + rx, y: gy + ry, proximity };
  }

  function draw(now) {
    ctx.clearRect(0, 0, W, H);

    // Static dot texture
    ctx.fillStyle = 'rgba(255,255,255,0.035)';
    for (let x = DOT_SPACING / 2; x < W; x += DOT_SPACING) {
      for (let y = DOT_SPACING / 2; y < H; y += DOT_SPACING) {
        ctx.beginPath();
        ctx.arc(x, y, 0.7, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    for (let i = ripples.length - 1; i >= 0; i -= 1) {
      const r = ripples[i];
      const age = (now - r.born) / 1000;
      r.radius = Math.max(0, age * 400);
      r.opacity = Math.max(0, 1 - age * 1.2);
      if (r.opacity <= 0) ripples.splice(i, 1);
    }

    const cols = Math.max(2, Math.ceil(W / CELL_SIZE)) + 1;
    const rows = Math.max(2, Math.ceil(H / CELL_SIZE)) + 1;
    const cellW = W / (cols - 1);
    const cellH = H / (rows - 1);

    const grid = [];
    for (let row = 0; row < rows; row += 1) {
      grid[row] = [];
      for (let col = 0; col < cols; col += 1) {
        grid[row][col] = warp(col * cellW, row * cellH, col, row, cols, rows);
      }
    }

    const segment = (a, b) => {
      const t = smoothstep((a.proximity + b.proximity) / 2);
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
      ctx.strokeStyle = lerpColor(LINE_BASE, LINE_ACTIVE, t);
      ctx.lineWidth = lerp(0.8, 1.5, t);
      ctx.stroke();
    };
    for (let row = 0; row < rows; row += 1)
      for (let col = 0; col < cols - 1; col += 1) segment(grid[row][col], grid[row][col + 1]);
    for (let col = 0; col < cols; col += 1)
      for (let row = 0; row < rows - 1; row += 1) segment(grid[row][col], grid[row + 1][col]);

    // Intersection nodes
    for (let row = 0; row < rows; row += 1) {
      for (let col = 0; col < cols; col += 1) {
        const p = grid[row][col];
        const t = smoothstep(p.proximity);
        const radius = lerp(NODE_BASE_RADIUS, NODE_ACTIVE_RADIUS, t);
        if (t > 0.3) {
          const glowR = radius + lerp(0, 6, (t - 0.3) / 0.7);
          const gradient = ctx.createRadialGradient(p.x, p.y, radius * 0.5, p.x, p.y, glowR);
          gradient.addColorStop(0, `rgba(${GLOW},${(t * 0.3).toFixed(3)})`);
          gradient.addColorStop(1, `rgba(${GLOW},0)`);
          ctx.beginPath();
          ctx.arc(p.x, p.y, glowR, 0, Math.PI * 2);
          ctx.fillStyle = gradient;
          ctx.fill();
        }
        ctx.beginPath();
        ctx.arc(p.x, p.y, radius, 0, Math.PI * 2);
        ctx.fillStyle = lerpColor(NODE_BASE, NODE_ACTIVE, t);
        ctx.fill();
      }
    }

    for (const r of ripples) {
      ctx.beginPath();
      ctx.arc(r.x, r.y, Math.max(0, r.radius), 0, Math.PI * 2);
      ctx.strokeStyle = `rgba(${GLOW},${(r.opacity * 0.28).toFixed(3)})`;
      ctx.lineWidth = 1.5;
      ctx.stroke();
    }
  }

  function frame(now) {
    mouse.x = lerp(mouse.x, target.x, LERP_SPEED);
    mouse.y = lerp(mouse.y, target.y, LERP_SPEED);
    draw(now);
    raf = requestAnimationFrame(frame);
  }

  function start() {
    if (!raf) raf = requestAnimationFrame(frame);
  }
  function stop() {
    cancelAnimationFrame(raf);
    raf = 0;
  }

  resize();
  window.addEventListener('resize', resize);
  window.addEventListener(
    'mousemove',
    (event) => {
      // First movement: snap instead of sweeping in from off-screen.
      if (target.x === -9999) {
        mouse.x = event.clientX;
        mouse.y = event.clientY;
      }
      target.x = event.clientX;
      target.y = event.clientY;
    },
    { passive: true },
  );
  window.addEventListener(
    'click',
    (event) => ripples.push({ x: event.clientX, y: event.clientY, radius: 0, opacity: 1, born: performance.now() }),
    { passive: true },
  );
  // Don't burn CPU/GPU in background tabs.
  document.addEventListener('visibilitychange', () => (document.hidden ? stop() : start()));
  start();
}
