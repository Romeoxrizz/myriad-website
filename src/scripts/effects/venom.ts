/**
 * Venom button: a glossy black pill whose surface swells toward the pointer
 * and throws out gooey strands that latch on near it. Plain WebGL port of the
 * Originkit "Venom Button". Without WebGL it is a plain glossy pill.
 */

const MS = 7;
const NP = 12;
const MSPK = 8;
const MDROP = 6;

const VERT = `attribute vec2 a;void main(){gl_Position=vec4(a,0.,1.);}`;

const FRAG = `precision highp float;
uniform vec2 uRes;
uniform float uDpr;
uniform vec4 uPill;
uniform vec4 uPts[${MS * NP}];
uniform vec4 uBox[${MS}];
uniform float uCount;
uniform vec4 uSpk[${MSPK}];
uniform vec4 uSpkR[${MSPK}];
uniform vec4 uDrop[${MDROP}];
uniform vec4 uMound;
uniform vec2 uMoundR;
uniform float uLean;
uniform vec3 uBase;
uniform vec3 uShine;
uniform float uRim;
uniform float uGlint;
uniform float uShadow;

vec2 smin(vec2 a, vec2 b, float k){
  float h = clamp(0.5 + 0.5 * (b.x - a.x) / k, 0.0, 1.0);
  return vec2(mix(b.x, a.x, h) - k * h * (1.0 - h), mix(b.y, a.y, h));
}
float cone(vec2 p, vec2 a, vec2 b, float ra, float rb, out float r){
  vec2 pb = b - a;
  p -= a;
  float h = dot(pb, pb);
  float t = clamp(dot(p, pb) / (h + 1e-4), 0.0, 1.0);
  r = mix(ra, rb, t);
  float bb = ra - rb;
  if (h <= bb * bb + 1e-3) {
    return ra > rb ? length(p) - ra : length(p - pb) - rb;
  }
  vec2 q = vec2(dot(p, vec2(pb.y, -pb.x)), dot(p, pb)) / h;
  q.x = abs(q.x);
  vec2 c = vec2(sqrt(h - bb * bb), bb);
  float k = c.x * q.y - c.y * q.x;
  float m = dot(c, q);
  float n = dot(q, q);
  if (k < 0.0) return sqrt(h * n) - ra;
  if (k > c.x) return sqrt(h * (n + 1.0 - 2.0 * q.y)) - rb;
  return m - ra;
}
vec2 field(vec2 p){
  float rr = uPill.w * 0.5;
  vec2 c = vec2(uPill.x + uPill.z * 0.5, uPill.y + rr);
  float a = max(0.0, uPill.z * 0.5 - rr);
  vec2 q = p - c;
  vec2 body = vec2(length(q - vec2(clamp(q.x, -a, a), 0.0)) - rr, rr);
  float r;
  if (uMoundR.x > 0.01) {
    float dm = cone(p, uMound.xy, uMound.zw, uMoundR.x, uMoundR.y, r);
    body = smin(body, vec2(dm, rr), 14.0);
  }
  vec2 st = vec2(1e5, 2.0);
  for (int s = 0; s < ${MS}; s++) {
    if (float(s) >= uCount) break;
    vec4 bx = uBox[s];
    vec2 ob = max(max(bx.xy - p, p - bx.zw), 0.0);
    if (dot(ob, ob) > 400.0) continue;
    vec2 one = vec2(1e5, 2.0);
    for (int i = 0; i < ${NP - 1}; i++) {
      vec4 A = uPts[s * ${NP} + i];
      vec4 B = uPts[s * ${NP} + i + 1];
      if (length(p - (A.xy + B.xy) * 0.5) - 0.5 * length(B.xy - A.xy) - max(A.z, B.z) > one.x) continue;
      float d = cone(p, A.xy, B.xy, A.z, B.z, r);
      if (d < one.x) one = vec2(d, r + 0.3);
    }
    st = smin(st, one, 3.5);
  }
  for (int k = 0; k < ${MSPK}; k++) {
    if (uSpkR[k].y < 0.5) continue;
    float d = cone(p, uSpk[k].xy, uSpk[k].zw, uSpkR[k].x, 0.35, r);
    st = smin(st, vec2(d, r + 1.0), 3.0);
  }
  for (int k = 0; k < ${MDROP}; k++) {
    if (uDrop[k].w < 0.5) continue;
    st = smin(st, vec2(length(p - uDrop[k].xy) - uDrop[k].z, uDrop[k].z), 5.0);
  }
  vec2 res = smin(body, st, 11.0);
  res.y = max(res.y, body.y * clamp(-body.x / 6.0, 0.0, 1.0));
  return res;
}
float dist(vec2 p){ return field(p).x; }

float env(vec3 R){
  R.x += uLean * 0.18;
  float up = -R.y;
  float e = 0.015;
  e += smoothstep(0.3, 0.5, up) * smoothstep(0.75, 0.55, up) * smoothstep(0.8, 0.5, abs(R.x)) * 2.6;
  e += smoothstep(0.8, 0.95, up) * 0.6;
  e += smoothstep(-0.5, -0.7, R.x) * smoothstep(0.5, 0.25, abs(R.y)) * 1.1;
  e += smoothstep(0.6, 0.85, R.x) * smoothstep(0.6, 0.2, abs(R.y)) * 0.5;
  e += smoothstep(0.25, 0.7, R.y) * 1.25;
  return e;
}

void main(){
  vec2 p = vec2(gl_FragCoord.x, uRes.y - gl_FragCoord.y) / uDpr;
  vec2 f = field(p);
  float d = f.x;
  float aa = clamp(0.5 - d * uDpr, 0.0, 1.0);

  float sh = 0.0;
  if (aa < 1.0 && uShadow > 0.0 && d < 30.0) {
    float ds = dist(p - vec2(2.0, 9.0));
    sh = (1.0 - smoothstep(-4.0, 16.0, ds)) * uShadow;
  }

  vec3 col = vec3(0.0);
  if (aa > 0.0) {
    float B = max(f.y, 0.8);
    float s = clamp(-d, 0.0, B);
    float z = sqrt(max(1e-3, s * (2.0 * B - s)));
    float slope = min((B - s) / z, 6.0);
    float e = 0.5;
    vec2 g = vec2(dist(p + vec2(e, 0.0)) - d, dist(p + vec2(0.0, e)) - d);
    g = length(g) > 1e-6 ? normalize(g) : vec2(0.0);
    vec3 n = normalize(vec3(g * slope, 1.0));
    vec3 R = reflect(vec3(0.0, 0.0, -1.0), n);
    float fres = 0.05 + 0.95 * pow(1.0 - max(n.z, 0.0), 3.0);
    col = uBase + min(env(R) * fres * uRim, 1.0) * uShine;
    col += pow(max(dot(R, normalize(vec3(-0.35, -0.75, 0.56))), 0.0), 70.0) * 1.2 * uGlint;
    col += pow(max(dot(R, normalize(vec3(0.55, -0.35, 0.76))), 0.0), 140.0) * 0.55 * uGlint;
  }
  float alpha = aa + (1.0 - aa) * sh;
  gl_FragColor = vec4(col * aa, alpha);
}`;

const GRIPS: [number, number][] = [
  [0, 0], [5, 7], [-4, 6], [8, 13], [-2, 12], [3, 3], [6, 18], [0, 16],
];

type Strand = {
  x: Float32Array;
  y: Float32Array;
  px: Float32Array;
  py: Float32Array;
  spread: number;
  s: number;
  slack: number;
  width: number;
  grip: [number, number];
  gi: number;
  reachK: number;
  ex: number;
  ey: number;
  follow: number;
  phase: number;
  seg: number;
  hair: boolean;
};
type Spike = { s: number; tilt: number; len: number; age: number; life: number };
type Drop = { x: number; y: number; vx: number; vy: number; r: number; age: number };

const GRAIN_URL =
  "url(\"data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' width='180' height='180'><filter id='n'><feTurbulence type='fractalNoise' baseFrequency='0.85' numOctaves='2' stitchTiles='stitch'/></filter><rect width='100%' height='100%' filter='url(%23n)'/></svg>\")";

type RGB = [number, number, number];

function toRgb(input: string, fallback: RGB): RGB {
  const s = input.trim();
  const hex = /^#([0-9a-f]{3,8})$/i.exec(s);
  if (hex) {
    let h = hex[1];
    if (h.length === 3 || h.length === 4) h = h.slice(0, 3).split("").map((c) => c + c).join("");
    if (h.length < 6) return fallback;
    return [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16) / 255) as RGB;
  }
  const fn = /^rgba?\(([^)]*)\)$/i.exec(s);
  if (fn) {
    const p = fn[1].split(/[\s,/]+/).filter(Boolean).map(parseFloat);
    if (p.length >= 3 && p.slice(0, 3).every(Number.isFinite)) return [p[0] / 255, p[1] / 255, p[2] / 255];
  }
  return fallback;
}
const mixRgb = (a: RGB, b: RGB, t: number): RGB => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const cssRgb = (c: RGB, a = 1) => `rgba(${Math.round(c[0] * 255)},${Math.round(c[1] * 255)},${Math.round(c[2] * 255)},${a})`;

export type VenomOptions = {
  label?: string;
  href?: string;
  height?: number;
  /** "circle" makes a round goo drop instead of a pill. */
  shape?: "pill" | "circle";
  /** Render a real form submit button instead of a navigating button. */
  submit?: boolean;
  /** Link target for the button, e.g. "_blank" for external links. */
  target?: string;
};

export function initVenomButton(host: HTMLElement, options: VenomOptions = {}): void {
  const label = options.label ?? host.dataset.label ?? "Start a project";
     const href = options.href ?? host.dataset.href ?? `${import.meta.env.BASE_URL}custom`;
  const btnH = options.height ?? 64;
  const circle = (options.shape ?? host.dataset.shape) === "circle";
  const rain = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  host.classList.add("venom-stage");
  host.style.position = "relative";
  host.style.overflow = "hidden";

  const handCanvas = document.createElement("canvas");
  handCanvas.setAttribute("aria-hidden", "true");
  handCanvas.style.cssText =
    "position:absolute;inset:0;width:100%;height:100%;pointer-events:none;z-index:3";
  const glCanvas = document.createElement("canvas");
  glCanvas.setAttribute("aria-hidden", "true");
  glCanvas.style.cssText =
    "position:absolute;inset:0;width:100%;height:100%;pointer-events:none;z-index:2";
  const btn = options.submit ? document.createElement("button") : document.createElement("a");
  if (btn instanceof HTMLButtonElement) btn.type = "submit";
  else {
    btn.href = href;
    if (options.target) {
      btn.target = options.target;
      if (options.target === "_blank") btn.rel = "noopener noreferrer";
    }
  }
  // Forms find their button by this marker, so a venomified submit button
  // keeps the same handle as the plain one it replaced.
  if (options.submit) btn.dataset.submit = "";
  btn.className = "venom-pill";
  btn.textContent = label;
  btn.title = host.title || label;
  btn.setAttribute("aria-label", label);
  // The label sits above both canvases, otherwise the goo paint hides the text.
  const pillCss = `position:relative;z-index:4;height:${btnH}px;padding:0 ${Math.round(btnH * 0.5625)}px;border-radius:9999px;border:0;margin:0;color:#efe7da;font-family:"Space Grotesk",Inter,system-ui,sans-serif;font-size:13.6px;font-weight:600;letter-spacing:0.06em;text-transform:uppercase;line-height:1;white-space:nowrap;background:transparent;transform-origin:50% 50%;text-shadow:0 1px 0 rgba(0,0,0,.45),0 -0.5px 0 rgba(239,231,218,.2)`;
  // A circle has no room for one line, so the label wraps in the middle of it.
  const circleCss = `position:relative;z-index:4;display:grid;place-items:center;height:${btnH}px;width:${btnH}px;padding:0 14px;border-radius:50%;border:0;margin:0;color:#efe7da;font-family:"Space Grotesk",Inter,system-ui,sans-serif;font-size:15px;font-weight:600;letter-spacing:0.06em;text-transform:uppercase;line-height:1.25;text-align:center;white-space:normal;background:transparent;transform-origin:50% 50%;text-shadow:0 1px 0 rgba(0,0,0,.45),0 -0.5px 0 rgba(239,231,218,.2)`;
  btn.style.cssText = circle ? circleCss : pillCss;
  host.appendChild(glCanvas);
  host.appendChild(handCanvas);
  host.appendChild(btn);

  const hx = handCanvas.getContext("2d");
  const gl = glCanvas.getContext("webgl", { premultipliedAlpha: true, antialias: false, alpha: true }) as WebGLRenderingContext | null;

  // The glossy pill as CSS, used while WebGL is missing.
  const cssPill = () => {
    const goo = toRgb("#292b29", [0.161, 0.169, 0.161]);
    btn.style.background = `linear-gradient(180deg,${cssRgb(mixRgb(goo, [1, 1, 1], 0.1))} 0%,${cssRgb(goo)} 42%,${cssRgb(mixRgb(goo, [0, 0, 0], 0.7))} 100%)`;
    btn.style.boxShadow =
      "inset 0 1px 0 rgba(255,255,255,.14), inset 0 -1.5px 0 rgba(255,255,255,.22), 0 18px 28px -14px rgba(0,0,0,.55)";
  };

  if (!hx || !gl) {
    cssPill();
    return;
  }

  const compile = (type: number, src: string) => {
    const sh = gl.createShader(type);
    if (!sh) return null;
    gl.shaderSource(sh, src);
    gl.compileShader(sh);
    return sh;
  };
  const vs = compile(gl.VERTEX_SHADER, VERT);
  const fs = compile(gl.FRAGMENT_SHADER, FRAG);
  const p = gl.createProgram();
  if (!vs || !fs || !p) {
    cssPill();
    return;
  }
  gl.attachShader(p, vs);
  gl.attachShader(p, fs);
  gl.linkProgram(p);
  if (!gl.getProgramParameter(p, gl.LINK_STATUS)) {
    cssPill();
    return;
  }
  gl.useProgram(p);
  const uni = (n: string) => gl.getUniformLocation(p, n);
  const U = {
    res: uni("uRes"), dpr: uni("uDpr"), pill: uni("uPill"), pts: uni("uPts"), box: uni("uBox"),
    count: uni("uCount"), spk: uni("uSpk"), spkR: uni("uSpkR"), drop: uni("uDrop"),
    mound: uni("uMound"), moundR: uni("uMoundR"), lean: uni("uLean"), base: uni("uBase"),
    shine: uni("uShine"), rim: uni("uRim"), glint: uni("uGlint"), shadow: uni("uShadow"),
  };
  const quad = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, quad);
  const aLoc = gl.getAttribLocation(p, "a");
  gl.enableVertexAttribArray(aLoc);
  gl.vertexAttribPointer(aLoc, 2, gl.FLOAT, false, 0, 0);
  const quadData = new Float32Array(8);
  const pts = new Float32Array(MS * NP * 4);
  const box = new Float32Array(MS * 4);
  const spk = new Float32Array(MSPK * 4);
  const spkR = new Float32Array(MSPK * 4);
  const drp = new Float32Array(MDROP * 4);

  let w = 0;
  let h = 0;
  let dpr = 1;
  let lastGlKey = "";
  const goo = toRgb("#292b29", [0.161, 0.169, 0.161]);
  const shine = toRgb("#EFE7DA", [0.937, 0.906, 0.855]);

  let pressed = false;
  let press = 1;
  let pressV = 0;
  const pill = { x: 0, y: 0, w: 0, h: 0, r: 0, ls: 0, P: 1 };

  const measure = () => {
    const bw = btn.offsetWidth;
    const bh = btn.offsetHeight;
    pill.w = bw * press;
    pill.h = bh * press;
    pill.x = btn.offsetLeft + (bw - pill.w) / 2;
    pill.y = btn.offsetTop + (bh - pill.h) / 2;
    pill.r = pill.h / 2;
    pill.ls = Math.max(0, pill.w - pill.h);
    pill.P = 2 * pill.ls + 2 * Math.PI * pill.r || 1;
  };
  const at = (s: number) => {
    const { x, y, w: W, h: H, r, ls, P } = pill;
    s = ((s % P) + P) % P;
    if (s < ls) return { x: x + r + s, y, nx: 0, ny: -1 };
    s -= ls;
    if (s < Math.PI * r) {
      const a = -Math.PI / 2 + s / r;
      return { x: x + W - r + Math.cos(a) * r, y: y + r + Math.sin(a) * r, nx: Math.cos(a), ny: Math.sin(a) };
    }
    s -= Math.PI * r;
    if (s < ls) return { x: x + W - r - s, y: y + H, nx: 0, ny: 1 };
    s -= ls;
    const a = Math.PI / 2 + s / r;
    return { x: x + r + Math.cos(a) * r, y: y + r + Math.sin(a) * r, nx: Math.cos(a), ny: Math.sin(a) };
  };
  const nearest = (qx: number, qy: number) => {
    const { x, w: W, r, ls } = pill;
    const cyy = pill.y + r;
    const cx = Math.max(x + r, Math.min(x + W - r, qx));
    const dist = Math.hypot(qx - cx, qy - cyy) - r;
    let s: number;
    if (qx > x + W - r) s = ls + (Math.atan2(qy - cyy, qx - cx) + Math.PI / 2) * r;
    else if (qx < x + r) {
      let a = Math.atan2(qy - cyy, qx - cx);
      if (a < -Math.PI / 2) a += Math.PI * 2;
      s = 2 * ls + Math.PI * r + (a - Math.PI / 2) * r;
    } else s = qy < cyy ? qx - (x + r) : ls + Math.PI * r + (x + W - r - qx);
    return { s, dist };
  };
  const loopDiff = (a: number, b: number) => {
    const P = pill.P;
    let d = (b - a) % P;
    if (d > P / 2) d -= P;
    if (d < -P / 2) d += P;
    return d;
  };

  const fit = () => {
    dpr = Math.min(2, window.devicePixelRatio || 1);
    w = host.offsetWidth;
    h = host.offsetHeight;
    // The round button keeps a wide bleed inside its slot at every width, so
    // the goo has room to stretch instead of being cut at the slot edge.
    // Its diameter is data-height (btnH), shrunk only if the slot is smaller.
    if (circle) {
      const side = Math.max(56, Math.min(Math.min(w, h) - 76, btnH));
      if (btn.style.width !== `${side}px`) {
        btn.style.width = `${side}px`;
        btn.style.height = `${side}px`;
      }
    }
    handCanvas.width = Math.max(1, Math.round(w * dpr));
    handCanvas.height = Math.max(1, Math.round(h * dpr));
    glCanvas.width = Math.max(1, Math.round(w * dpr));
    glCanvas.height = Math.max(1, Math.round(h * dpr));
    gl.viewport(0, 0, glCanvas.width, glCanvas.height);
    lastGlKey = "";
    measure();
  };

  const ptr = { x: -999, y: -999, inside: false, last: 0, touch: false, down: false, upAt: 0 };
  const onMove = (e: PointerEvent) => {
    const r = host.getBoundingClientRect();
    ptr.x = e.clientX - r.left;
    ptr.y = e.clientY - r.top;
    ptr.inside = ptr.x >= 0 && ptr.y >= 0 && ptr.x <= w && ptr.y <= h;
    if (ptr.inside) ptr.last = performance.now();
    if (e.pointerType === "touch") ptr.touch = ptr.down;
  };
  const onDown = (e: PointerEvent) => {
    if (!rain) pressed = true;
    ptr.down = true;
    ptr.touch = e.pointerType === "touch";
    onMove(e);
  };
  const onUp = () => {
    pressed = false;
    ptr.down = false;
    ptr.upAt = performance.now();
    ptr.touch = false;
  };
  const onLeave = () => {
    ptr.inside = false;
  };
  const onKeyDown = (e: KeyboardEvent) => {
    if ((e.key === " " || e.key === "Enter") && !rain) pressed = true;
  };
  const onKeyUp = () => {
    pressed = false;
  };
  host.addEventListener("pointermove", onMove, { passive: true });
  host.addEventListener("pointerdown", onDown, { passive: true });
  host.addEventListener("pointerleave", onLeave);
  window.addEventListener("pointerup", onUp, { passive: true });
  window.addEventListener("pointercancel", onUp, { passive: true });
  btn.addEventListener("keydown", onKeyDown);
  btn.addEventListener("keyup", onKeyUp);
  btn.addEventListener("blur", onKeyUp);
  // Non-submit pills are real anchors so browsers show their destination on
  // hover and keep normal link behavior (open in new tab, copy link, etc.).

  let mode: "idle" | "seek" | "grow" | "hold" | "snap" = "idle";
  let violentSnap = false;
  let grow = 0;
  let seekF = 0;
  let list: Strand[] = [];
  const spikes: Spike[] = [];
  const drops: Drop[] = [];
  let near = { s: 0, dist: 999 };
  let hand = { x: -999, y: -999 };
  let anchor = { x: 0, y: 0 };
  let stretch = 0;
  let mound = 0;
  let moundV = 0;
  let moundS = 0;
  let moundDir = { x: 0, y: 1 };
  let lean = 0;
  const throat = toRgb("#A8B5A0", [0.659, 0.71, 0.627]);

  const spawn = () => {
    list = [];
    const main = MS;
    const total = main * 2 - 1;
    const root = at(near.s);
    for (let k = 0; k < total; k++) {
      const hair = k % 2 === 1;
      const mi = Math.floor(k / 2);
      const g: [number, number] = hair
        ? [
            (GRIPS[mi % GRIPS.length][0] + GRIPS[(mi + 1) % GRIPS.length][0]) / 2,
            (GRIPS[mi % GRIPS.length][1] + GRIPS[(mi + 1) % GRIPS.length][1]) / 2,
          ]
        : GRIPS[mi % GRIPS.length];
      list.push({
        x: new Float32Array(NP).fill(root.x),
        y: new Float32Array(NP).fill(root.y),
        px: new Float32Array(NP).fill(root.x),
        py: new Float32Array(NP).fill(root.y),
        spread: (k / (total - 1)) * 2 - 1 + (Math.random() - 0.5) * 0.15,
        s: near.s,
        slack: 1.02 + Math.random() * (hair ? 0.2 : 0.12),
        width: hair ? 0.5 : 0.8 + Math.random() * 0.45,
        grip: g,
        gi: hair ? -1 : mi % GRIPS.length,
        reachK: hair ? 0.35 : 0.55 + Math.random() * 0.4,
        ex: root.x,
        ey: root.y,
        follow: 9 + Math.random() * 8,
        seg: 0,
        phase: Math.random() * 10,
        hair,
      });
    }
    grow = 0;
    mode = "seek";
  };

  const snap = (violent: boolean) => {
    if (mode === "idle" || mode === "snap") return;
    mode = "snap";
    violentSnap = violent;
    if (!violent) return;
    moundV -= 90;
    const seen = new Set<number>();
    for (const st of list) {
      if (st.hair) continue;
      const key = Math.round(st.s / 8);
      if (seen.has(key) || spikes.length >= MSPK) continue;
      seen.add(key);
      spikes.push({ s: st.s, tilt: (Math.random() - 0.5) * 0.8, len: 10 + Math.random() * 16, age: 0, life: 1.1 + Math.random() * 0.6 });
    }
  };

  let raf = 0;
  let prev = -1;
  let t0 = -1;

  const draw = (now: number) => {
    const dt = prev < 0 ? 0 : Math.min(0.033, (now - prev) / 1000);
    prev = now;
    if (t0 < 0) t0 = now;
    if (!w || !h) return;
    const time = (now - t0) / 1000;

    const pressTo = pressed ? 0.96 : 1;
    for (let i = 0; i < 4; i++) {
      const q = dt / 4;
      pressV += (420 * (pressTo - press) - 18 * pressV) * q;
      press += pressV * q;
    }
    if (Math.abs(press - 1) < 1e-4 && Math.abs(pressV) < 1e-3) {
      press = 1;
      pressV = 0;
    }
    const transform = press === 1 ? "" : `scale(${press})`;
    if (btn.style.transform !== transform) btn.style.transform = transform;
    measure();

    if (ptr.touch && !ptr.down && ptr.inside && now - ptr.upAt > 1700) {
      ptr.inside = false;
      ptr.last = now;
    }
    hand = { x: ptr.x, y: ptr.y };
    const present = ptr.inside;
    anchor = { x: hand.x, y: hand.y };
    near = nearest(anchor.x, anchor.y);
    const D = Math.max(0, near.dist);
    // Seek/grow radii scale with the pill. The original values (290/140/215)
    // were tuned for a pill about 64px tall; on a 132px circle the pointer
    // sits inside the pill (D=0) most of the time, so strands never reach.
    const scale = Math.max(1, pill.h / 64);
    const sn = 290 * scale;
    const rc = 140 * scale;
    const rl = 215 * scale;
    const cx = pill.x + pill.w / 2;
    lean += ((present ? Math.max(-1, Math.min(1, (hand.x - cx) / (pill.w * 1.5))) : 0) - lean) * Math.min(1, dt * 4);

    if (!rain) {
      if (mode === "idle" && present && D < sn) spawn();
      else if (mode === "snap" && !violentSnap && present && D < sn) mode = "seek";
      else if (mode === "seek" && (!present || D > sn + 25)) snap(false);
      else if (mode === "seek" && D < rc) {
        mode = "grow";
        grow = 0;
      } else if ((mode === "grow" || mode === "hold") && (!present || D > rl)) snap(true);
    }
    const holding = mode === "hold" || mode === "grow";
    const seeking = mode === "seek";
    const fT = seeking ? Math.max(0, Math.min(1, (sn - D) / Math.max(1, sn - rc))) : holding ? 1 : 0;
    seekF += (fT - seekF) * Math.min(1, dt * 5);
    stretch = holding ? Math.min(1, D / Math.max(1, rl)) : 0;
    if (mode === "grow") {
      grow = Math.min(1, grow + dt / 0.3);
      if (grow >= 1) mode = "hold";
    }

    const gravity = 260;
    const swayAmp = 14;
    const dartK = 0.28;
    const coilPx = 13;
    const coilRad = (468 * Math.PI) / 180;
    const spreadPx = Math.max(14, Math.min(pill.w * 0.3, D * 0.4 + 14)) * (seeking ? 0.65 : 1);
    let alive = 0;
    for (const st of list) {
      const target = near.s + st.spread * spreadPx;
      st.s += loopDiff(st.s, target) * Math.min(1, dt * (mode === "snap" ? 1.5 : 6));
      const root = at(st.s);
      const rx = root.x - root.nx * 3;
      const ry = root.y - root.ny * 3;
      let pinTip = false;
      const gp = { x: hand.x + st.grip[0], y: hand.y + st.grip[1] };
      if (seeking) {
        const vx = gp.x - rx;
        const vy = gp.y - ry;
        const vl = Math.hypot(vx, vy) || 1;
        const ease = seekF * seekF * (3 - 2 * seekF);
        const dart = Math.pow(Math.max(0, Math.sin(time * 1.9 + st.phase * 3.1)), 10) * dartK;
        const len = Math.max(3, vl * st.reachK * 0.85 * ease * (1 + dart));
        const sway = Math.sin(time * 2.7 + st.phase) * (3 + 9 * ease) + Math.sin(time * 5.3 + st.phase * 2) * 2 * ease;
        const tx = rx + (vx / vl) * len - (vy / vl) * sway;
        const ty = ry + (vy / vl) * len + (vx / vl) * sway;
        const k = 1 - Math.exp(-dt * 6);
        st.ex += (tx - st.ex) * k;
        st.ey += (ty - st.ey) * k;
        pinTip = true;
        st.seg = (Math.hypot(st.ex - rx, st.ey - ry) * (st.slack + 0.06)) / (NP - 1);
      } else if (holding) {
        let gx = gp.x;
        let gy = gp.y;
        if (mode === "grow") {
          const coil = Math.pow(1 - grow, 1.6) * (st.hair ? coilPx * 0.54 : coilPx);
          const a = st.phase + grow * coilRad;
          gx += Math.cos(a) * coil;
          gy += Math.sin(a) * coil * 0.8;
        }
        const k = 1 - Math.exp(-dt * (mode === "grow" ? 20 + st.follow : st.follow * 1.4));
        st.ex += (gx - st.ex) * k;
        st.ey += (gy - st.ey) * k;
        pinTip = true;
        st.seg = (Math.hypot(st.ex - rx, st.ey - ry) * st.slack) / (NP - 1);
      } else {
        st.seg *= Math.exp(-dt * 5.5);
        if (st.seg * (NP - 1) > 1.5) alive++;
      }
      const damp = mode === "snap" ? 0.86 : 0.92;
      for (let i = 1; i < NP; i++) {
        const vx = (st.x[i] - st.px[i]) * damp;
        const vy = (st.y[i] - st.py[i]) * damp;
        st.px[i] = st.x[i];
        st.py[i] = st.y[i];
        const mid = Math.sin((i / (NP - 1)) * Math.PI);
        const wx = Math.sin(time * 1.6 + st.phase + i * 0.55) * swayAmp * mid;
        const wy = Math.cos(time * 1.3 + st.phase * 1.3 + i * 0.45) * swayAmp * mid;
        st.x[i] += vx + wx * dt * dt;
        st.y[i] += vy + (gravity + wy) * dt * dt;
      }
      st.x[0] = st.px[0] = rx;
      st.y[0] = st.py[0] = ry;
      if (pinTip) {
        st.x[NP - 1] = st.ex;
        st.y[NP - 1] = st.ey;
      }
      const segLen = Math.max(0.01, st.seg);
      for (let it = 0; it < 14; it++) {
        for (let i = 0; i < NP - 1; i++) {
          const dx = st.x[i + 1] - st.x[i];
          const dy = st.y[i + 1] - st.y[i];
          const d = Math.hypot(dx, dy) || 0.0001;
          const diff = (d - segLen) / d;
          const a = i === 0 ? 0 : 0.5;
          const b = pinTip && i + 1 === NP - 1 ? 0 : i === 0 ? 1 : 0.5;
          const m = a + b || 1;
          st.x[i] += dx * diff * (a / m);
          st.y[i] += dy * diff * (a / m);
          st.x[i + 1] -= dx * diff * (b / m);
          st.y[i + 1] -= dy * diff * (b / m);
        }
      }
      for (let pass = 0; pass < 2; pass++) {
        for (let i = 1; i < NP - 1; i++) {
          if (pinTip && i === NP - 1) continue;
          st.x[i] += ((st.x[i - 1] + st.x[i + 1]) / 2 - st.x[i]) * 0.22;
          st.y[i] += ((st.y[i - 1] + st.y[i + 1]) / 2 - st.y[i]) * 0.22;
        }
      }
      if (!Number.isFinite(st.x[NP - 1])) {
        st.x.fill(rx);
        st.y.fill(ry);
        st.px.fill(rx);
        st.py.fill(ry);
      }
    }
    if (mode === "snap" && alive === 0) {
      mode = "idle";
      list = [];
    }

    const moundTarget = (holding ? 5 + 16 * stretch : seeking ? 3 + 9 * seekF : 0) * 1;
    moundV += ((moundTarget - mound) * 150 - moundV * 9) * dt;
    mound += moundV * dt;
    if (holding || seeking) {
      moundS += loopDiff(moundS, near.s) * Math.min(1, dt * 6);
      const e = at(moundS);
      const tx = anchor.x - e.x;
      const ty = anchor.y - e.y;
      const tl = Math.hypot(tx, ty) || 1;
      moundDir = { x: e.nx * 0.55 + (tx / tl) * 0.45, y: e.ny * 0.55 + (ty / tl) * 0.45 };
    }

    for (let k = spikes.length - 1; k >= 0; k--) {
      spikes[k].age += dt;
      if (spikes[k].age > spikes[k].life) spikes.splice(k, 1);
    }
    for (let k = drops.length - 1; k >= 0; k--) {
      const d = drops[k];
      d.age += dt;
      d.vy += 520 * dt;
      d.x += d.vx * dt;
      d.y += d.vy * dt;
      d.r *= Math.exp(-dt * 1.5);
      if (d.age > 0.9 || nearest(d.x, d.y).dist < -d.r) drops.splice(k, 1);
    }

    const thin = 1 - 0.5 * stretch;
    const pulseK = 0.24;
    const mains = list.filter((s) => !s.hair).slice(0, MS);
    let minX = pill.x;
    let minY = pill.y;
    let maxX = pill.x + pill.w;
    let maxY = pill.y + pill.h;
    const grow2 = seeking ? 0.55 + 0.45 * seekF : 1;
    mains.forEach((st, si) => {
      let bx0 = Infinity;
      let by0 = Infinity;
      let bx1 = -Infinity;
      let by1 = -Infinity;
      for (let i = 0; i < NP; i++) {
        const f = i / (NP - 1);
        let r = st.width * (3.0 - 1.9 * f) * thin * grow2;
        if (holding) r *= 1 + pulseK * Math.sin(f * 9 - time * 6 + st.phase) * Math.sin(f * Math.PI);
        if (mode === "snap") r *= 1.15;
        const o = (si * NP + i) * 4;
        const rr = Math.max(0.55, r);
        pts[o] = st.x[i];
        pts[o + 1] = st.y[i];
        pts[o + 2] = rr;
        pts[o + 3] = 1;
        bx0 = Math.min(bx0, st.x[i] - rr);
        bx1 = Math.max(bx1, st.x[i] + rr);
        by0 = Math.min(by0, st.y[i] - rr);
        by1 = Math.max(by1, st.y[i] + rr);
      }
      box[si * 4] = bx0;
      box[si * 4 + 1] = by0;
      box[si * 4 + 2] = bx1;
      box[si * 4 + 3] = by1;
      minX = Math.min(minX, bx0);
      maxX = Math.max(maxX, bx1);
      minY = Math.min(minY, by0);
      maxY = Math.max(maxY, by1);
    });
    spk.fill(0);
    spkR.fill(0);
    spikes.forEach((sp, k) => {
      const pp = sp.age / sp.life;
      const up = pp < 0.15 ? 1 - Math.pow(1 - pp / 0.15, 3) : pp > 0.45 ? Math.max(0, 1 - (pp - 0.45) / 0.55) : 1;
      const len = sp.len * (pp > 0.45 ? up * up * (3 - 2 * up) : up);
      const b = at(sp.s);
      const sway = Math.sin(sp.age * 14) * Math.exp(-sp.age * 3) * 0.35;
      const ang = Math.atan2(b.ny, b.nx) + sp.tilt + sway;
      const tx = b.x + Math.cos(ang) * len;
      const ty = b.y + Math.sin(ang) * len;
      spk[k * 4] = b.x - b.nx * 2;
      spk[k * 4 + 1] = b.y - b.ny * 2;
      spk[k * 4 + 2] = tx;
      spk[k * 4 + 3] = ty;
      spkR[k * 4] = 2.6 * Math.min(1, up + 0.2);
      spkR[k * 4 + 1] = len > 0.6 ? 1 : 0;
      minX = Math.min(minX, tx);
      maxX = Math.max(maxX, tx);
      minY = Math.min(minY, ty);
      maxY = Math.max(maxY, ty);
    });
    drp.fill(0);
    drops.forEach((d, k) => {
      drp[k * 4] = d.x;
      drp[k * 4 + 1] = d.y;
      drp[k * 4 + 2] = d.r;
      drp[k * 4 + 3] = 1;
    });
    const me = at(moundS);
    const mlen = Math.max(0, mound);
    const mr = Math.max(0, mound) > 0.3 ? (9 + spreadPx * 0.32) * Math.min(1, mound / 6) : 0;
    const mtx = me.x + moundDir.x * mlen;
    const mty = me.y + moundDir.y * mlen;

    const still = mode === "idle" && spikes.length === 0 && mr === 0;
    const glKey = still
      ? [w, h, pill.x, pill.y, pill.w, pill.h, lean.toFixed(3)].join("|")
      : "";
    if (!still || glKey !== lastGlKey) {
      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT);
      gl.uniform2f(U.res, glCanvas.width, glCanvas.height);
      gl.uniform1f(U.dpr, dpr);
      gl.uniform4f(U.pill, pill.x, pill.y, pill.w, pill.h);
      gl.uniform4fv(U.pts, pts);
      gl.uniform4fv(U.box, box);
      gl.uniform1f(U.count, mains.length);
      gl.uniform4fv(U.spk, spk);
      gl.uniform4fv(U.spkR, spkR);
      gl.uniform4fv(U.drop, drp);
      gl.uniform4f(U.mound, me.x - me.nx * 6, me.y - me.ny * 6, mtx, mty);
      gl.uniform2f(U.moundR, mr, mr * 0.45);
      gl.uniform1f(U.lean, lean);
      gl.uniform3f(U.base, goo[0], goo[1], goo[2]);
      gl.uniform3f(U.shine, shine[0], shine[1], shine[2]);
      gl.uniform1f(U.rim, 1);
      gl.uniform1f(U.glint, 1);
      gl.uniform1f(U.shadow, 0.2);
      const pad = 34;
      const x0 = Math.max(0, minX - pad);
      const x1 = Math.min(w, maxX + pad);
      const y0 = Math.max(0, minY - pad);
      const y1 = Math.min(h, maxY + pad + 10);
      const X = (v: number) => (v / w) * 2 - 1;
      const Y = (v: number) => 1 - (v / h) * 2;
      quadData.set([X(x0), Y(y0), X(x1), Y(y0), X(x0), Y(y1), X(x1), Y(y1)]);
      gl.bufferData(gl.ARRAY_BUFFER, quadData, gl.DYNAMIC_DRAW);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    }
    lastGlKey = glKey;

    hx.setTransform(dpr, 0, 0, dpr, 0, 0);
    hx.clearRect(0, 0, w, h);
    hx.lineCap = "round";
    hx.lineJoin = "round";
    if (list.length && (holding || mode === "snap")) {
      hx.strokeStyle = cssRgb(mixRgb(goo, throat, 0.03), 0.6);
      hx.lineWidth = 0.7;
      for (const st of list) {
        if (!st.hair) continue;
        hx.beginPath();
        hx.moveTo(st.x[0], st.y[0]);
        for (let i = 1; i < NP - 1; i++)
          hx.quadraticCurveTo(st.x[i], st.y[i], (st.x[i] + st.x[i + 1]) / 2, (st.y[i] + st.y[i + 1]) / 2);
        hx.lineTo(st.x[NP - 1], st.y[NP - 1]);
        hx.stroke();
      }
    }
    if (holding && list.length) {
      hx.strokeStyle = cssRgb(mixRgb(goo, throat, 0.005));
      for (const st of list) {
        const gp = { x: hand.x + st.grip[0], y: hand.y + st.grip[1] };
        const gap = Math.hypot(st.ex - gp.x, st.ey - gp.y);
        const on = Math.max(0, Math.min(1, 1 - gap / 14));
        if (on <= 0) continue;
        hx.globalAlpha = on;
        for (let i = NP - 4; i < NP - 1; i++) {
          const f = i / (NP - 1);
          hx.lineWidth = Math.max(0.6, st.width * (3.0 - 1.9 * f) * thin * 2) * (st.hair ? 0.45 : 1);
          const last = i === NP - 2;
          hx.beginPath();
          hx.moveTo(st.x[i], st.y[i]);
          hx.quadraticCurveTo(st.x[i], st.y[i], last ? st.x[NP - 1] : (st.x[i] + st.x[i + 1]) / 2, last ? st.y[NP - 1] : (st.y[i] + st.y[i + 1]) / 2);
          hx.stroke();
        }
        hx.globalAlpha = 1;
      }
    }
  };

  const frame = (now: number) => {
    raf = requestAnimationFrame(frame);
    if (document.hidden) return;
    draw(now);
  };
  const ro = new ResizeObserver(fit);
  ro.observe(host);
  ro.observe(btn);
  fit();
  raf = requestAnimationFrame(frame);

  window.addEventListener(
    "pagehide",
    () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
      host.removeEventListener("pointermove", onMove);
      host.removeEventListener("pointerdown", onDown);
      host.removeEventListener("pointerleave", onLeave);
      window.removeEventListener("pointerup", onUp);
      window.removeEventListener("pointercancel", onUp);
      btn.removeEventListener("keydown", onKeyDown);
      btn.removeEventListener("keyup", onKeyUp);
      btn.removeEventListener("blur", onKeyUp);
    },
    { once: true },
  );
  void GRAIN_URL;
}
