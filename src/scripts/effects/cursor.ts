/**
 * Lightning cursor: the pointer leaves a trail of small electric bolts.
 * A port of the Originkit "Lightning Cursor" idea to plain TypeScript.
 * Desktop pointers only, and never under reduced motion.
 */

type Point = { x: number; y: number };
type Branch = { t: number; angle: number; length: number };
type Bolt = { offsets: number[]; branches: Branch[] };

const MAX_SUB = 64;
const SEG_PX = 5;
const MIN_STEP = 14;
const SMOOTHNESS = 0.7;
const GLYPH_THICKNESS = 2;
const CRACKLE = 9;
const FADE_SPEED = 24;
const MAX_SPREAD = 34;
const TRAIL_LEN = 14;
const COLOR = "#547a75";

const GLYPH: Point[] = [
  { x: 0, y: 0 },
  { x: 0, y: 18 },
  { x: 5, y: 14 },
  { x: 9, y: 23 },
  { x: 12, y: 21 },
  { x: 8, y: 12 },
  { x: 15, y: 12 },
  { x: 0, y: 0 },
];

function makeBolt(): Bolt {
  const offsets: number[] = [];
  const branches: Branch[] = [];
  for (let i = 0; i < MAX_SUB; i++) {
    offsets.push(Math.random() - 0.5);
    if (Math.random() < 0.005) {
      branches.push({
        t: i / MAX_SUB,
        angle: (Math.random() - 0.5) * (Math.PI / 1.5),
        length: 4 + Math.random() * 12,
      });
    }
  }
  return { offsets, branches };
}

export function initLightningCursor(): void {
  if (!window.matchMedia("(hover: hover) and (pointer: fine)").matches) return;
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

  const canvas = document.createElement("canvas");
  canvas.setAttribute("aria-hidden", "true");
  canvas.style.cssText =
    "position:fixed;inset:0;width:100%;height:100%;display:block;pointer-events:none;z-index:70;opacity:0";
  document.body.appendChild(canvas);
  const ctx = canvas.getContext("2d");
  if (!ctx) {
    canvas.remove();
    return;
  }

  document.documentElement.classList.add("has-lightning-cursor");

  let w = 1;
  let h = 1;
  const resize = () => {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    w = Math.max(1, window.innerWidth);
    h = Math.max(1, window.innerHeight);
    canvas.width = Math.max(1, Math.floor(w * dpr));
    canvas.height = Math.max(1, Math.floor(h * dpr));
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  };
  resize();
  window.addEventListener("resize", resize);

  let mx = -9999;
  let my = -9999;
  let seen = false;
  let inside = false;
  let lastMove = 0;
  let trail: Point[] = [];
  let bolts: Bolt[] = [];
  let glyphBolts: Bolt[] = [];
  let jitterAcc = 0;
  let fadeAcc = 0;

  const pushPoint = (x: number, y: number) => {
    const head = trail[0];
    if (!head || Math.hypot(x - head.x, y - head.y) >= MIN_STEP) trail.unshift({ x, y });
  };

  const onMove = (e: PointerEvent) => {
    if (e.pointerType && e.pointerType !== "mouse") {
      inside = false;
      return;
    }
    if (!inside) trail = [{ x: e.clientX, y: e.clientY }];
    const batch = typeof e.getCoalescedEvents === "function" ? e.getCoalescedEvents() : null;
    if (batch && batch.length) {
      for (const ev of batch) {
        mx = ev.clientX;
        my = ev.clientY;
        pushPoint(mx, my);
      }
    } else {
      mx = e.clientX;
      my = e.clientY;
      pushPoint(mx, my);
    }
    seen = true;
    inside = true;
    lastMove = performance.now();
    canvas.style.opacity = "1";
  };
  const onLeave = () => {
    inside = false;
  };
  window.addEventListener("pointermove", onMove, { passive: true });
  document.documentElement.addEventListener("pointerleave", onLeave);

  const rescramble = () => {
    bolts = Array.from({ length: TRAIL_LEN }, makeBolt);
    glyphBolts = Array.from({ length: GLYPH.length - 1 }, makeBolt);
  };
  rescramble();

  const strokeBolt = (
    a: Point,
    b: Point,
    bolt: Bolt,
    width: number,
    spread: number,
    smooth: number,
    prev?: Point,
    next?: Point,
  ) => {
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const dist = Math.hypot(dx, dy);
    if (dist < 1 || width < 0.1) return;
    const sub = Math.max(3, Math.min(MAX_SUB, Math.ceil(dist / SEG_PX)));
    const amp = Math.min(dist * 0.3, spread);
    const p0 = prev ?? a;
    const p3 = next ?? b;

    const cx: number[] = [];
    const cy: number[] = [];
    for (let i = 0; i <= sub; i++) {
      const t = i / sub;
      const t2 = t * t;
      const t3 = t2 * t;
      const crx =
        0.5 *
        (2 * a.x +
          (-p0.x + b.x) * t +
          (2 * p0.x - 5 * a.x + 4 * b.x - p3.x) * t2 +
          (-p0.x + 3 * a.x - 3 * b.x + p3.x) * t3);
      const cry =
        0.5 *
        (2 * a.y +
          (-p0.y + b.y) * t +
          (2 * p0.y - 5 * a.y + 4 * b.y - p3.y) * t2 +
          (-p0.y + 3 * a.y - 3 * b.y + p3.y) * t3);
      cx.push(a.x + dx * t + (crx - (a.x + dx * t)) * smooth);
      cy.push(a.y + dy * t + (cry - (a.y + dy * t)) * smooth);
    }

    const normalAt = (i: number): [number, number] => {
      const lo = Math.max(0, i - 1);
      const hi = Math.min(sub, i + 1);
      const tx = cx[hi] - cx[lo];
      const ty = cy[hi] - cy[lo];
      const len = Math.hypot(tx, ty);
      if (len < 0.0001) return [-dy / dist, dx / dist];
      return [-ty / len, tx / len];
    };

    ctx.beginPath();
    ctx.moveTo(cx[0], cy[0]);
    for (let i = 1; i < sub; i++) {
      const [nx, ny] = normalAt(i);
      const o = (bolt.offsets[i] ?? 0) * amp;
      ctx.lineTo(cx[i] + nx * o, cy[i] + ny * o);
    }
    ctx.lineTo(cx[sub], cy[sub]);
    ctx.lineWidth = width;
    ctx.stroke();

    if (dist < 15) return;
    const alpha = ctx.globalAlpha;
    ctx.globalAlpha = alpha * 0.8;
    ctx.lineWidth = Math.max(1, width * 0.5);
    for (const br of bolt.branches) {
      const i = Math.min(sub, Math.floor(br.t * sub));
      const [nx, ny] = normalAt(i);
      const o = (bolt.offsets[i] ?? 0) * amp;
      const sx = cx[i] + nx * o;
      const sy = cy[i] + ny * o;
      const ex = sx + Math.cos(br.angle) * br.length;
      const ey = sy + Math.sin(br.angle) * br.length;
      ctx.beginPath();
      ctx.moveTo(sx, sy);
      ctx.lineTo((sx + ex) / 2, (sy + ey) / 2);
      ctx.lineTo(ex, ey);
      ctx.stroke();
    }
    ctx.globalAlpha = alpha;
  };

  let raf = 0;
  let last = performance.now();

  const drawBolt = (
    a: Point,
    b: Point,
    bolt: Bolt,
    width: number,
    spread: number,
    glow: number,
    smooth: number,
    prev?: Point,
    next?: Point,
  ) => {
    ctx.shadowBlur = glow * 0.6;
    ctx.strokeStyle = COLOR;
    strokeBolt(a, b, bolt, width * 2.5, spread, smooth, prev, next);
    ctx.strokeStyle = "#efe7da";
    strokeBolt(a, b, bolt, width, spread, smooth, prev, next);
    ctx.shadowBlur = glow * 0.3;
    strokeBolt(a, b, bolt, width, spread, smooth, prev, next);
  };

  const frame = (now: number) => {
    raf = requestAnimationFrame(frame);
    const dt = Math.min(0.05, Math.max(0, (now - last) / 1000));
    last = now;

    jitterAcc += dt;
    if (jitterAcc >= 1 / (CRACKLE * 2)) {
      jitterAcc = 0;
      rescramble();
    }

    ctx.clearRect(0, 0, w, h);
    if (!seen) return;

    if (!trail.length) {
      if (!inside) return;
      trail = [{ x: mx, y: my }];
    } else if (!inside || now - lastMove > 50) {
      fadeAcc += dt * FADE_SPEED * 6;
      while (fadeAcc >= 1 && trail.length > 1) {
        fadeAcc -= 1;
        trail.pop();
      }
    } else {
      fadeAcc = 0;
    }
    if (trail.length > TRAIL_LEN) trail.length = TRAIL_LEN;

    const spread = (62 / 100) * MAX_SPREAD;
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.shadowColor = COLOR;

    const head = trail[0];
    for (let i = 0; i < trail.length - 1; i++) {
      const fade = 1 - i / Math.max(1, trail.length - 1);
      if (fade <= 0.02) continue;
      ctx.globalAlpha = fade;
      drawBolt(
        trail[i],
        trail[i + 1],
        bolts[i] ?? bolts[0],
        3 * fade,
        spread,
        32 * fade,
        SMOOTHNESS,
        trail[i - 1],
        trail[i + 2],
      );
    }

    if (!inside) {
      ctx.globalAlpha = 1;
      ctx.shadowBlur = 0;
      return;
    }

    ctx.globalAlpha = 1;
    for (let i = 0; i < GLYPH.length - 1; i++) {
      drawBolt(
        { x: head.x + GLYPH[i].x, y: head.y + GLYPH[i].y },
        { x: head.x + GLYPH[i + 1].x, y: head.y + GLYPH[i + 1].y },
        glyphBolts[i] ?? glyphBolts[0],
        GLYPH_THICKNESS,
        spread * 0.3,
        32,
        0,
      );
    }
    ctx.globalAlpha = 1;
    ctx.shadowBlur = 0;
  };

  raf = requestAnimationFrame(frame);

  document.addEventListener("visibilitychange", () => {
    if (document.hidden) {
      cancelAnimationFrame(raf);
      raf = 0;
    } else if (!raf) {
      last = performance.now();
      raf = requestAnimationFrame(frame);
    }
  });
}
