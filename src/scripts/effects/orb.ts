/**
 * Particle orb: a ball of dots that breathes out into a ring and back.
 * Plain TypeScript port of the Originkit "Particle Tether" (OrbConverge)
 * component. No React: `initParticleOrb(host)` mounts a canvas in the host
 * and runs the same loop, the same drag rotation with flick inertia, and the
 * same depth-sorted dot projection.
 *
 * Defaults are the preset values from the source component. Every value can
 * be overridden with an option or a data attribute on the host element:
 * data-dot-color, data-density, data-dot-size, data-speed, data-spin-turns,
 * data-spread, data-turn, data-tilt, data-drag, data-damping.
 */

const MAX_DPR = 2;
const TAU = Math.PI * 2;

const PERIOD = 4.8; // seconds for one loop at Speed 50
const BASE_SPREAD = 0.3; // sphere radius as a fraction of the ball box
const PERSPECTIVE = 3.5; // camera distance in ball radii
const DEPTH_SIZE = 1;
const DEPTH_FADE = 1;
const MIN_RADIUS = 0.6; // below this a disc is widened and its alpha scaled back
const MAX_DOTS = 1024;

function clamp01(x: number): number {
  return x < 0 ? 0 : x > 1 ? 1 : x;
}

function dotsN(base: number, n: number): number {
  const v = Math.round(base * n);
  return v < 1 ? 1 : v;
}

// A raised cosine over a clamped input: 0 at both ends, 1 in the middle, and
// FLAT at both ends, so a loop driven by it holds at each extreme without that
// hold being a separate state.
function bump(x: number): number {
  return 0.5 - 0.5 * Math.cos(TAU * clamp01(x));
}

// Fibonacci sphere: even coverage with no poles and no seam.
function fib(i: number, n: number): [number, number, number] {
  const y = 1 - (i / Math.max(1, n - 1)) * 2;
  const r = Math.sqrt(Math.max(0, 1 - y * y));
  const th = 2.399963 * i;
  return [Math.cos(th) * r, y, Math.sin(th) * r];
}

// Cartesian to [polar angle from +y, azimuth]. Loops that move a dot ALONG the
// surface work in these, because moving the angle keeps the dot on the sphere
// where moving the point would not.
function polar(p: [number, number, number]): [number, number] {
  return [Math.acos(Math.max(-1, Math.min(1, p[1]))), Math.atan2(p[2], p[0])];
}

type Dot = [number, number, number, number?, number?, string?];

// Yaw about the vertical axis, then pitch. Used both for a loop's own baked
// tilt and for the viewer's Turn / Tilt.
function spin(p: Dot, yaw: number, pitch: number): Dot {
  const ca = Math.cos(yaw);
  const sa = Math.sin(yaw);
  const rx = p[0] * ca - p[2] * sa;
  let rz = p[0] * sa + p[2] * ca;
  const co = Math.cos(pitch);
  const so = Math.sin(pitch);
  const ry = p[1] * co - rz * so;
  rz = p[1] * so + rz * co;
  return [rx, ry, rz, p[3], p[4], p[5]];
}

type Params = {
  n: number;
  sp: number;
  ds: number;
  yw: number; // resting yaw plus whatever the drag has added
  sn: number; // extra whole turns per loop
  pc: number;
  t: number;
  dot: string;
  acc: string;
};

// The loop itself: the sphere breathes out into an equatorial ring and holds.
function frame(t: number, P: Params, out: Dot[]) {
  const n = dotsN(150, P.n);
  // Raised cosine: flat at both ends, so the ring holds and the sphere holds
  // without either needing to be its own state.
  const k = bump(t);
  for (let i = 0; i < n; i += 1) {
    const p = polar(fib(i, n));
    // Interpolate the polar ANGLE toward the equator. Lerping the point
    // instead would deflate the ball into a disc on the way.
    const th = p[0] + (Math.PI / 2 - p[0]) * k;
    const sr = Math.sin(th);
    out.push(
      spin(
        [Math.cos(p[1]) * sr, Math.cos(th), Math.sin(p[1]) * sr, 0.8 + 0.5 * k, 0.9],
        TAU * t,
        0.4,
      ),
    );
  }
}

type Emit = (x: number, y: number, r: number, a: number, col: string) => void;

// Rotate, project, sort back to front, emit. The sort is not a nicety: painting
// in depth order with source-over alpha is what makes the ball a volume.
function project(pts: Dot[], size: number, P: Params, emit: Emit) {
  const c = size / 2;
  const R = size * BASE_SPREAD * P.sp;
  const pv = PERSPECTIVE;
  const yaw = P.yw + TAU * P.sn * P.t;
  const list: Array<[number, number, number, number, string, number]> = [];
  for (const p of pts) {
    const q = spin(p, yaw, P.pc);
    const z = q[2];
    const s = pv / (pv - z);
    const f = clamp01((z + 1.1) / 2.2);
    list.push([
      c + q[0] * R * s,
      c + q[1] * R * s,
      P.ds * (0.4 + 1.6 * DEPTH_SIZE * f) * s * (q[3] === undefined ? 1 : q[3]),
      (0.07 + 0.93 * Math.pow(f, 1.55 * DEPTH_FADE)) * (q[4] === undefined ? 1 : q[4]),
      q[5] || P.dot,
      z,
    ]);
  }
  list.sort((a, b) => a[5] - b[5]);
  for (const d of list) emit(d[0], d[1], d[2], d[3], d[4]);
}

// Sample the loop at twenty phases and measure how far out it ever throws a
// dot, so it can be normalised to the same box. Cached: the answer only
// changes when the ball does.
const fitCache = new Map<string, number>();
function autoFit(size: number, P: Params, restYaw: number, restPitch: number): number {
  // Keyed on the RESTING orientation, not the live one. A drag is a rigid
  // rotation that moves the extent by far less than the 8% margin the fit
  // leaves, and re-running a twenty-phase sweep on every drag frame would
  // cost twenty times the draw it is normalising.
  const key = size + "/" + P.n + "/" + P.sp + "/" + restYaw + "/" + restPitch + "/" + P.sn;
  const hit = fitCache.get(key);
  if (hit !== undefined) return hit;
  const half = size / 2;
  let ext = 0;
  const probe: Params = { ...P, ds: 1, dot: "#fff", acc: "#fff", t: 0, yw: restYaw, pc: restPitch };
  const emit: Emit = (x, y, r, a) => {
    if (a <= 0.05 || r <= 0.15) return;
    ext = Math.max(ext, Math.abs(x - half) + 0.5 * r, Math.abs(y - half) + 0.5 * r);
  };
  for (let k = 0; k < 20; k += 1) {
    probe.t = k / 20;
    const out: Dot[] = [];
    frame(probe.t, probe, out);
    project(out, size, probe, emit);
  }
  const fit = ext > 1 ? Math.max(0.55, Math.min(1.7, (0.415 * size) / ext)) : 1;
  fitCache.set(key, fit);
  return fit;
}

// Ball size to dot scale, in three segments. Deliberately NOT linear: a ball
// twice the size gets dots well under twice the radius, so it reads as denser
// rather than as a zoom.
function dotScaleFor(size: number): number {
  if (size <= 46) return 0.4;
  if (size <= 190) return 0.4 + ((size - 46) / 144) * 0.6;
  if (size <= 340) return 1 + ((size - 190) / 150) * 0.55;
  return 1.55;
}

type RGBA = [number, number, number, number];

function parseColor(input: string | undefined, fb: RGBA): RGBA {
  if (!input) return fb;
  const str = String(input).trim();
  if (str.charAt(0) === "#") {
    let hex = str.slice(1);
    if (hex.length === 3 || hex.length === 4) {
      hex = hex[0] + hex[0] + hex[1] + hex[1] + hex[2] + hex[2] + (hex.length === 4 ? hex[3] + hex[3] : "");
    }
    if (hex.length >= 6) {
      const r = parseInt(hex.slice(0, 2), 16);
      const g = parseInt(hex.slice(2, 4), 16);
      const b = parseInt(hex.slice(4, 6), 16);
      const a = hex.length >= 8 ? parseInt(hex.slice(6, 8), 16) / 255 : 1;
      if (!isNaN(r) && !isNaN(g) && !isNaN(b)) return [r, g, b, a];
    }
    return fb;
  }
  const m = str.match(/[\d.]+/g);
  if (m && m.length >= 3) {
    return [
      Math.min(255, parseFloat(m[0])),
      Math.min(255, parseFloat(m[1])),
      Math.min(255, parseFloat(m[2])),
      m.length >= 4 ? Math.min(1, parseFloat(m[3])) : 1,
    ];
  }
  return fb;
}

function css(c: RGBA): string {
  return "rgba(" + Math.round(c[0]) + "," + Math.round(c[1]) + "," + Math.round(c[2]) + "," + c[3] + ")";
}

function num(v: unknown, fb: number): number {
  return typeof v === "number" && isFinite(v) ? v : fb;
}

function clampN(v: number, lo: number, hi: number): number {
  return v < lo ? lo : v > hi ? hi : v;
}

export type OrbOptions = {
  dotColor?: string;
  density?: number;
  dotSize?: number;
  speed?: number;
  spinTurns?: number;
  spread?: number;
  turn?: number;
  tilt?: number;
  drag?: number;
  damping?: number;
};

function dataNum(host: HTMLElement, name: string): number | undefined {
  const raw = host.dataset[name];
  if (raw === undefined) return undefined;
  const v = Number(raw);
  return Number.isFinite(v) ? v : undefined;
}

export function initParticleOrb(host: HTMLElement, options: OrbOptions = {}): void {
  // Preset values from the source component, overridable per instance.
  const dotColor = options.dotColor ?? host.dataset.dotColor ?? "#547A75";
  const density = clampN(num(options.density ?? dataNum(host, "density"), 300), 20, 300) / 100;
  const dotSize = clampN(num(options.dotSize ?? dataNum(host, "dotSize"), 150), 20, 300) / 100;
  const speed = clampN(num(options.speed ?? dataNum(host, "speed"), 50), -100, 100) / 50;
  const spinTurns = Math.round(clampN(num(options.spinTurns ?? dataNum(host, "spinTurns"), 1), -3, 3));
  const spread = clampN(num(options.spread ?? dataNum(host, "spread"), 100), 40, 180) / 100;
  const turn = (clampN(num(options.turn ?? dataNum(host, "turn"), 0), -180, 180) * Math.PI) / 180;
  const tilt = (clampN(num(options.tilt ?? dataNum(host, "tilt"), 0), -90, 90) * Math.PI) / 180;
  const dragScale = clampN(num(options.drag ?? dataNum(host, "drag"), 100), 0, 300) / 100;
  const damping = clampN(num(options.damping ?? dataNum(host, "damping"), 20), 1, 100);

  const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  host.style.position = "relative";
  host.style.overflow = "hidden";

  const canvas = document.createElement("canvas");
  canvas.setAttribute("aria-hidden", "true");
  canvas.style.cssText =
    "position:absolute;inset:0;width:100%;height:100%;display:block;touch-action:pan-y";
  host.appendChild(canvas);

  const ctx = canvas.getContext("2d");
  if (!ctx) {
    canvas.remove();
    return;
  }

  // Drag is a rigid rotation held in radians, plus an angular velocity so a
  // flick keeps going after the pointer lets go.
  const drag = { active: false, lx: 0, ly: 0, lt: 0, yaw: 0, pitch: 0, vx: 0, vy: 0 };

  let raf = 0;
  let last = performance.now();
  let phase = 0;
  let visible = true;

  const render = (now: number) => {
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;

    const dpr = Math.min(window.devicePixelRatio || 1, MAX_DPR);
    const cw = canvas.clientWidth || 120;
    const ch = canvas.clientHeight || 120;
    const bw = Math.max(1, Math.round(cw * dpr));
    const bh = Math.max(1, Math.round(ch * dpr));
    if (canvas.width !== bw || canvas.height !== bh) {
      canvas.width = bw;
      canvas.height = bh;
    }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, cw, ch);

    // Wrapped on the CPU: an unbounded accumulator eventually costs float
    // precision inside the loop's trig.
    if (!reduce) {
      phase = (phase + (dt * speed) / PERIOD) % 1;
      if (phase < 0) phase += 1;
    }

    // The ball is square and takes the component's short side, centred.
    const size = Math.max(4, Math.min(cw, ch));
    const bx = (cw - size) / 2;
    const by = (ch - size) / 2;

    const dotCol = css(parseColor(dotColor, [0.329, 0.478, 0.459, 1]));

    // Once the pointer is off, the flick coasts and decays; higher Damping
    // brings it to rest sooner.
    if (!drag.active) {
      const decay = Math.exp(-damping * 0.12 * dt);
      drag.yaw += drag.vx * dt;
      drag.pitch += drag.vy * dt;
      drag.vx *= decay;
      drag.vy *= decay;
    }
    // Clamp the TOTAL pitch, so a drag cannot roll the ball past its own
    // poles and back out upside down.
    drag.pitch = clampN(drag.pitch, -Math.PI / 2 - tilt, Math.PI / 2 - tilt);

    const P: Params = {
      n: density,
      sp: spread,
      ds: dotScaleFor(size) * dotSize,
      yw: turn + drag.yaw,
      sn: spinTurns,
      pc: tilt + drag.pitch,
      t: phase,
      dot: dotCol,
      acc: dotCol,
    };

    const fit = autoFit(size, P, turn, tilt);
    const half = size / 2;

    const out: Dot[] = [];
    frame(phase, P, out);
    let drawn = 0;
    project(out, size, P, (x, y, r, a, col) => {
      if (drawn >= MAX_DOTS) return;
      // The fit scales positions about the ball's centre and radii by a
      // gentler factor, exactly as the reference does.
      const rr = r * (0.55 + 0.45 * fit);
      if (rr <= 0.05 || a <= 0.004) return;
      const cx = bx + half + (x - half) * fit;
      const cy = by + half + (y - half) * fit;
      // Under-inks sub-pixel circles lose the back-of-ball depth cue, so a
      // disc under MIN_RADIUS is widened and its alpha scaled by the area it
      // would otherwise have lost.
      let dr = rr;
      let da = Math.min(1, a);
      if (dr < MIN_RADIUS) {
        da *= (dr / MIN_RADIUS) * (dr / MIN_RADIUS);
        dr = MIN_RADIUS;
      }
      ctx.globalAlpha = da;
      ctx.fillStyle = col;
      ctx.beginPath();
      ctx.arc(cx, cy, dr, 0, TAU);
      ctx.fill();
      drawn += 1;
    });
    ctx.globalAlpha = 1;

    if (!reduce && visible && !document.hidden) {
      raf = requestAnimationFrame(render);
    }
  };

  const onDown = (e: PointerEvent) => {
    if (dragScale <= 0 || reduce) return;
    drag.active = true;
    drag.lx = e.clientX;
    drag.ly = e.clientY;
    drag.lt = performance.now();
    drag.vx = 0;
    drag.vy = 0;
    try {
      canvas.setPointerCapture(e.pointerId);
    } catch {
      // Pointer capture is a nicety; the drag still works without it.
    }
  };
  const onMove = (e: PointerEvent) => {
    if (!drag.active) return;
    // Radians per pixel, scaled so a drag across the component's width is
    // one whole turn at Drag 100%.
    const k = (dragScale * TAU) / Math.max(1, canvas.clientWidth || 120);
    const dx = (e.clientX - drag.lx) * k;
    const dy = (e.clientY - drag.ly) * k;
    const now2 = performance.now();
    const span = Math.max(1, now2 - drag.lt);
    drag.lx = e.clientX;
    drag.ly = e.clientY;
    drag.lt = now2;
    // Dragging right turns the ball's near face right, which is a NEGATIVE
    // yaw in this basis.
    drag.yaw -= dx;
    drag.pitch += dy;
    drag.vx = (-dx / span) * 1000;
    drag.vy = (dy / span) * 1000;
  };
  // Release on window: a pointer that leaves the component mid-drag would
  // otherwise never let go.
  const onUp = () => {
    drag.active = false;
  };

  canvas.addEventListener("pointerdown", onDown);
  canvas.addEventListener("pointermove", onMove);
  window.addEventListener("pointerup", onUp);
  window.addEventListener("pointercancel", onUp);

  const io = new IntersectionObserver((es) => {
    const wasVisible = visible;
    visible = es[es.length - 1].isIntersecting;
    if (visible && !wasVisible && !reduce) {
      last = performance.now();
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(render);
    }
  });
  io.observe(host);

  raf = requestAnimationFrame(render);

  window.addEventListener(
    "pagehide",
    () => {
      cancelAnimationFrame(raf);
      io.disconnect();
      canvas.removeEventListener("pointerdown", onDown);
      canvas.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      window.removeEventListener("pointercancel", onUp);
    },
    { once: true },
  );
}
