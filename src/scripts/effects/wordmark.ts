/**
 * Vector wordmark: the MYRIAD name drawn as a dotted vector wordmark, with a
 * handle rig that frames the pointer and a shine that follows it.
 * A port of the Originkit "Vector Wordmark" to plain TypeScript and WebGL.
 */

const MAX_DPR = 2;
const REF_WIDTH = 1200;
const MAX_TEX = 4096;
const HANDLES = 3;
const CELL_ASPECT = 0.6;
const DRIFT_X = 0.08;
const DRIFT_Y = 0.04;
const DRIFT_RATE = 1.3;
const DRIFT_RATE_Y = 1.3 * 1.3;
const SWEEP_RATE = 0.28;
const SWEEP_BAND = 0.28;
const RESNAP = 0.2;
const DAMP_REF = 20;
const LABEL_MAX = 0.3;
const DOT_DIAMETER = 4 / 440;
const DOT_PITCH = 12 / 440;

const VERT = `
attribute vec2 aPos;
varying vec2 vUv;
void main() {
    vUv = aPos * 0.5 + 0.5;
    gl_Position = vec4(aPos, 0.0, 1.0);
}`;

const FRAG = `
precision highp float;

uniform sampler2D uMap;
uniform vec2 uRes;
uniform vec2 uAtlas;
uniform vec2 uPtr;
uniform float uReach;
uniform vec3 uText;
uniform vec3 uShade;
uniform vec4 uAccent;
uniform vec2 uV0;
uniform vec2 uV1;
uniform vec2 uV2;
uniform float uHalf;

varying vec2 vUv;

float hash(vec2 p) {
    return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453);
}

vec2 blurRG(vec2 uv, float e) {
    vec4 sum = vec4(0.0);
    for (int i = 0; i < 6; i++) {
        float fi = float(i);
        float th = radians(fi / 6.0 * 360.0);
        vec2 dir = vec2(cos(th), sin(th));
        vec2 off = dir * (hash(vec2(fi, uv.x + uv.y)) + e);
        sum += texture2D(uMap, uv + off * e);
    }
    return (sum / 6.0).rg;
}

vec2 segment(vec2 p, vec2 a, vec2 b) {
    vec2 ab = b - a;
    vec2 ap = p - a;
    float t = clamp(dot(ap, ab) / max(dot(ab, ab), 1e-8), 0.0, 1.0);
    return vec2(length(ap - ab * t), t);
}

float stroke(float d, float lw, float px) {
    return 1.0 - smoothstep(lw, lw + px, d);
}

float dashedLine(vec2 p, vec2 a, vec2 b, float lw, float px) {
    vec2 s = segment(p, a, b);
    float dash = step(0.5, fract(s.y * length(b - a) * 100.0));
    return stroke(s.x, lw, px) * dash;
}

float boxEdge(vec2 p, vec2 c, float h, float lw, float px) {
    vec2 q = abs(p - c) - vec2(h);
    float d = length(max(q, 0.0)) + min(max(q.x, q.y), 0.0);
    return stroke(abs(d), lw, px);
}

void main() {
    float aspect = uRes.x / uRes.y;

    vec2 E = (vUv * uRes - (uRes - uAtlas) * 0.5) / uAtlas;
    float inside = step(0.0, E.x) * step(E.x, 1.0) * step(0.0, E.y) * step(E.y, 1.0);
    vec2 safeUv = clamp(E, 0.0, 1.0);

    float b = clamp(1.0 - E.y * 3.5, 0.0, 1.0) * 0.008;
    vec2 soft = blurRG(safeUv, b);
    vec2 sharp = blurRG(safeUv, b * 0.1);

    float d = length((vUv - uPtr) / vec2(1.0, aspect));
    float k = 1.0 - pow(smoothstep(0.0, max(uReach, 1e-4), d), 3.0);

    float mask = mix(soft.r, sharp.g, k) * inside;
    vec3 fill = mix(uShade, uText, smoothstep(0.0, 1.0, E.y));

    vec2 P = vec2(vUv.x * aspect, vUv.y);
    float px = 1.0 / uRes.y;
    float lw = px * 0.2;
    float lines = max(
        max(dashedLine(P, uV0, uV1, lw, px), dashedLine(P, uV1, uV2, lw, px)),
        dashedLine(P, uV2, uV0, lw, px)
    );
    float boxes = max(
        max(boxEdge(P, uV0, uHalf, lw, px), boxEdge(P, uV1, uHalf, lw, px)),
        boxEdge(P, uV2, uHalf, lw, px)
    );
    float A = max(lines, boxes) * uAccent.a * (1.0 - vUv.y);

    vec4 card = vec4(fill * mask, mask);
    vec4 comp = vec4(uAccent.rgb * A, A) + card * (1.0 - A);

    gl_FragColor = comp * pow(clamp(E.y, 0.0, 1.0), 0.7);
}`;

type FontSpec = { family: string; weight: string; size: number; letterSpacing: string };
type Atlas = { canvas: HTMLCanvasElement; cssW: number; cssH: number };

const clamp = (x: number, a: number, b: number) => (x < a ? a : x > b ? b : x);
const fract = (x: number) => x - Math.floor(x);

type RGBA = [number, number, number, number];

function parseColor(input: string | undefined, fallback: RGBA): RGBA {
  if (!input) return fallback;
  let s = input.trim();
  if (s.slice(0, 4).toLowerCase() === "var(") {
    const comma = s.indexOf(",");
    const close = s.lastIndexOf(")");
    if (comma < 0 || close < comma) return fallback;
    s = s.slice(comma + 1, close).trim();
  }
  if (s[0] === "#") {
    let h = s.slice(1);
    if (h.length === 3 || h.length === 4) {
      let x = "";
      for (const c of h) x += c + c;
      h = x;
    }
    if (h.length === 6) h += "ff";
    if (h.length !== 8 || /[^0-9a-f]/i.test(h)) return fallback;
    return [
      parseInt(h.slice(0, 2), 16) / 255,
      parseInt(h.slice(2, 4), 16) / 255,
      parseInt(h.slice(4, 6), 16) / 255,
      parseInt(h.slice(6, 8), 16) / 255,
    ];
  }
  const m = s.match(/^(rgba?|hsla?)\(([^)]*)\)$/i);
  if (!m) return fallback;
  const parts = m[2].split(/[\s,/]+/).filter((p) => p.length > 0);
  if (parts.length < 3) return fallback;
  const num = (t: string, scale: number) => {
    const v = parseFloat(t);
    if (!Number.isFinite(v)) return 0;
    return t.indexOf("%") >= 0 ? (v / 100) * scale : v;
  };
  const alpha = parts.length > 3 ? clamp(num(parts[3], 1), 0, 1) : 1;
  if (m[1].toLowerCase().slice(0, 3) === "rgb") {
    return [
      clamp(num(parts[0], 255) / 255, 0, 1),
      clamp(num(parts[1], 255) / 255, 0, 1),
      clamp(num(parts[2], 255) / 255, 0, 1),
      alpha,
    ];
  }
  const hh = fract(parseFloat(parts[0]) / 360);
  const sat = clamp(num(parts[1], 1), 0, 1);
  const li = clamp(num(parts[2], 1), 0, 1);
  const q = li < 0.5 ? li * (1 + sat) : li + sat - li * sat;
  const p = 2 * li - q;
  const chan = (t: number) => {
    const u = fract(t);
    if (u < 1 / 6) return p + (q - p) * 6 * u;
    if (u < 1 / 2) return q;
    if (u < 2 / 3) return p + (q - p) * (2 / 3 - u) * 6;
    return p;
  };
  return [chan(hh + 1 / 3), chan(hh), chan(hh - 1 / 3), alpha];
}

function compileShader(gl: WebGLRenderingContext, vs: string, fs: string) {
  const make = (type: number, src: string) => {
    const sh = gl.createShader(type);
    if (!sh) return null;
    gl.shaderSource(sh, src);
    gl.compileShader(sh);
    return sh;
  };
  const p = gl.createProgram();
  const a = make(gl.VERTEX_SHADER, vs);
  const b = make(gl.FRAGMENT_SHADER, fs);
  if (!p || !a || !b) return null;
  gl.attachShader(p, a);
  gl.attachShader(p, b);
  gl.bindAttribLocation(p, 0, "aPos");
  gl.linkProgram(p);
  gl.deleteShader(a);
  gl.deleteShader(b);
  if (!gl.getProgramParameter(p, gl.LINK_STATUS)) {
    gl.deleteProgram(p);
    return null;
  }
  return p;
}

function fontString(f: FontSpec, px: number) {
  return `500 ${px}px ${f.family}`;
}

function buildAtlas(text: string, f: FontSpec, drawFontPx: number, dpr: number): Atlas | null {
  const probe = document.createElement("canvas").getContext("2d");
  if (!probe) return null;

  const setFont = (ctx: CanvasRenderingContext2D, px: number) => {
    ctx.font = fontString(f, px);
    try {
      if ("letterSpacing" in ctx) (ctx as unknown as { letterSpacing: string }).letterSpacing = f.letterSpacing;
    } catch {
      /* engine without canvas letter-spacing: glyphs still measure */
    }
  };

  const measure = (px: number) => {
    setFont(probe, px);
    const m = probe.measureText(text);
    return {
      w: Math.max(1, m.width),
      asc: m.actualBoundingBoxAscent || px * 0.8,
      desc: m.actualBoundingBoxDescent || px * 0.22,
    };
  };

  let fpx = Math.max(8, drawFontPx * dpr);
  let m = measure(fpx);
  let pad = fpx * 0.12;
  const over = Math.max((m.w + pad * 2) / MAX_TEX, (m.asc + m.desc + pad * 2) / MAX_TEX);
  if (over > 1) {
    fpx = Math.max(8, fpx / over);
    m = measure(fpx);
    pad = fpx * 0.12;
  }

  const w = Math.max(1, Math.ceil(m.w + pad * 2));
  const h = Math.max(1, Math.ceil(m.asc + m.desc + pad * 2));
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;

  ctx.fillStyle = "#000000";
  ctx.fillRect(0, 0, w, h);
  setFont(ctx, fpx);
  ctx.textBaseline = "alphabetic";
  ctx.textAlign = "left";
  ctx.globalCompositeOperation = "lighter";

  ctx.fillStyle = "#ff0000";
  ctx.fillText(text, pad, pad + m.asc);

  const block = m.asc + m.desc;
  ctx.strokeStyle = "#00ff00";
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  ctx.lineWidth = Math.max(1, block * DOT_DIAMETER);
  ctx.setLineDash([0, Math.max(2, block * DOT_PITCH)]);
  ctx.strokeText(text, pad, pad + m.asc);

  const cssPerPx = drawFontPx / fpx;
  return { canvas, cssW: w * cssPerPx, cssH: h * cssPerPx };
}

export type WordmarkOptions = {
  text?: string;
  textColor?: string;
  shade?: string;
  accent?: string;
  fontSize?: number;
  handleSize?: number;
  handleSpread?: number;
};

export function initWordmark(host: HTMLElement, options: WordmarkOptions = {}): void {
  const text = options.text ?? host.dataset.text ?? "MYRIAD";
  const fontSpec: FontSpec = {
    family: '"Space Grotesk", Inter, system-ui, sans-serif',
    weight: "500",
    size: options.fontSize ?? 200,
    letterSpacing: "-0.02em",
  };
  const textColor = options.textColor ?? "#292b29";
  const shade = options.shade ?? "#6f6559";
  const accentRGBA = parseColor(options.accent ?? "rgba(84, 122, 117, 0.36)", [0.329, 0.478, 0.459, 0.36]);
  const handleSize = options.handleSize ?? 64;
  const handleSpread = options.handleSpread ?? 16;
  const labelColor = `rgb(${Math.round(accentRGBA[0] * 255)}, ${Math.round(accentRGBA[1] * 255)}, ${Math.round(accentRGBA[2] * 255)})`;

  const canvas = document.createElement("canvas");
  canvas.setAttribute("aria-hidden", "true");
  canvas.style.cssText = "position:absolute;inset:0;width:100%;height:100%;display:block";
  host.appendChild(canvas);

  const labels: HTMLDivElement[] = [];
  for (let i = 0; i < HANDLES; i++) {
    const el = document.createElement("div");
    el.className = "wm-label";
    el.setAttribute("aria-hidden", "true");
    el.style.color = labelColor;
    host.appendChild(el);
    labels.push(el);
  }

  const attrs: WebGLContextAttributes = {
    alpha: true,
    antialias: false,
    depth: false,
    stencil: false,
    premultipliedAlpha: true,
    powerPreference: "high-performance",
  };
  const glCtx = (canvas.getContext("webgl2", attrs) ?? canvas.getContext("webgl", attrs)) as WebGLRenderingContext | null;
  if (!glCtx) {
    host.classList.add("no-webgl");
    return;
  }
  const gl: WebGLRenderingContext = glCtx;
  const isGL2 = typeof WebGL2RenderingContext !== "undefined" && gl instanceof WebGL2RenderingContext;

  const prog = compileShader(gl, VERT, FRAG);
  if (!prog) {
    host.classList.add("no-webgl");
    return;
  }

  host.classList.add("wm-on");

  const U = (name: string) => gl.getUniformLocation(prog, name);
  const uni = {
    map: U("uMap"),
    res: U("uRes"),
    atlas: U("uAtlas"),
    ptr: U("uPtr"),
    reach: U("uReach"),
    text: U("uText"),
    shade: U("uShade"),
    accent: U("uAccent"),
    v0: U("uV0"),
    v1: U("uV1"),
    v2: U("uV2"),
    half: U("uHalf"),
  };

  const quad = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, quad);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0);
  gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
  gl.disable(gl.BLEND);

  const tex = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, tex);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([0, 0, 0, 255]));
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);

  let alive = true;
  let boxW = Math.max(1, host.offsetWidth);
  let boxH = Math.max(1, host.offsetHeight);
  let boxDirty = true;
  let dpr = 1;
  let bufW = 0;
  let bufH = 0;
  let atlasRatioW = 1;
  let atlasRatioH = 1;
  let atlasKey = "";

  const drawFontPx = () => fontSpec.size * (boxW / REF_WIDTH);

  function resize() {
    boxW = Math.max(1, host.offsetWidth);
    boxH = Math.max(1, host.offsetHeight);
    dpr = Math.min(MAX_DPR, window.devicePixelRatio || 1);
    const w = Math.max(1, Math.round(boxW * dpr));
    const h = Math.max(1, Math.round(boxH * dpr));
    if (w === bufW && h === bufH) return;
    bufW = w;
    bufH = h;
    canvas.width = w;
    canvas.height = h;
  }

  function rebuildAtlas() {
    const px = Math.max(8, drawFontPx());
    const atlas = buildAtlas(text, fontSpec, px, dpr);
    if (!atlas) return;
    atlasRatioW = Math.max(1e-4, atlas.cssW / px);
    atlasRatioH = Math.max(1e-4, atlas.cssH / px);
    if (document.fonts) {
      try {
        const probe = fontString(fontSpec, 64);
        if (!document.fonts.check(probe)) {
          const again = () => {
            if (alive) atlasKey = "";
          };
          document.fonts.load(probe, text).then(again, again);
        }
      } catch {
        /* engine without FontFaceSet */
      }
    }
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, atlas.canvas);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
    const cw = atlas.canvas.width;
    const ch = atlas.canvas.height;
    const pot = (cw & (cw - 1)) === 0 && (ch & (ch - 1)) === 0;
    if (isGL2 || pot) {
      gl.generateMipmap(gl.TEXTURE_2D);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    } else {
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    }
  }

  const target = { x: -0.5, y: 0.5 };
  const eased = { x: -0.5, y: 0.5 };
  const cells = Array.from({ length: HANDLES }, () => ({ x: -0.5, y: 0.5 }));
  const verts = Array.from({ length: HANDLES }, () => ({ x: -0.5, y: 0.5 }));
  let hasPointer = false;
  let sweepClock = 0;
  let driftT = 0;
  const limitedPointer =
    window.matchMedia("(pointer: coarse)").matches ||
    window.matchMedia("(max-width: 760px)").matches;
  const pointerResponse = limitedPointer ? 0.25 : 0.45;
  const sweepRange = limitedPointer ? 0.16 : 0.28;

  function snap(x: number, y: number, cw: number, ch: number) {
    const cx = Math.floor(x / cw);
    const cy = Math.floor(y / ch);
    const found: { x: number; y: number; d: number }[] = [];
    for (let i = -1; i <= 1; i++) {
      for (let j = -1; j <= 1; j++) {
        const px = (cx + i + 0.5) * cw;
        const py = (cy + j + 0.5) * ch;
        found.push({ x: px, y: py, d: Math.hypot(px - x, py - y) });
      }
    }
    found.sort((a, b) => a.d - b.d);
    for (let i = 0; i < HANDLES; i++) {
      cells[i].x = found[i + 1].x;
      cells[i].y = found[i + 1].y;
    }
  }

  const onMove = (e: PointerEvent) => {
    hasPointer = true;
    const r = host.getBoundingClientRect();
    if (r.width <= 0 || r.height <= 0) return;
    const x = (e.clientX - r.left) / r.width;
    const y = 1 - (e.clientY - r.top) / r.height;
    // Touch pointers can jump across the screen as the page scrolls. Keep the
    // shine and handle rig responsive, but soften its travel around the center.
    target.x = 0.5 + (x - 0.5) * pointerResponse;
    target.y = 0.5 + (y - 0.5) * pointerResponse;
  };
  const onLeave = () => {
    hasPointer = false;
    target.x = -0.5;
    eased.x = -0.5;
    sweepClock = RESNAP;
  };
  host.addEventListener("pointermove", onMove);
  host.addEventListener("pointerleave", onLeave);

  let raf = 0;
  let last = 0;

  function sync() {
    if (boxDirty) {
      boxDirty = false;
      resize();
    }
    const key = [
      text,
      fontSpec.family,
      fontSpec.weight,
      fontSpec.letterSpacing,
      dpr,
      Math.ceil(Math.max(8, drawFontPx()) / 64),
    ].join("|");
    if (key !== atlasKey) {
      atlasKey = key;
      rebuildAtlas();
    }
  }

  function step(dt: number) {
    const cw = Math.max(0.01, handleSpread / 100);
    const ch = cw * CELL_ASPECT;
    const aspect = boxW / boxH;

    if (!hasPointer) {
      const band = (atlasRatioH * Math.max(8, drawFontPx())) / boxH;
      target.x += dt * (limitedPointer ? 0.18 : SWEEP_RATE);
      target.y = (1 - band) / 2 + SWEEP_BAND * band;
      if (target.x > 0.5 + sweepRange) {
        target.x = 0.5 - sweepRange;
        eased.x = target.x;
      }
      sweepClock += dt;
      if (sweepClock >= RESNAP) {
        sweepClock = 0;
        snap(target.x * aspect, target.y, cw, ch);
      }
    } else {
      snap(target.x * aspect, target.y, cw, ch);
    }

    const damp = clamp((60 / 100) * DAMP_REF * dt, 0, 1);
    eased.x += (target.x - eased.x) * damp;
    eased.y += (target.y - eased.y) * damp;

    driftT += dt;
    for (let i = 0; i < HANDLES; i++) {
      const c = cells[i];
      const sx = Math.round(c.x / cw - 0.5);
      const sy = Math.round(c.y / ch - 0.5);
      const h1 = fract(Math.sin(sx * 127.1 + sy * 311.7) * 43758.5453);
      const h2 = fract(Math.sin(sx * 269.5 + sy * 183.3) * 43758.5453);
      verts[i].x = c.x + DRIFT_X * cw * Math.sin(driftT * DRIFT_RATE + h1 * Math.PI * 2);
      verts[i].y = c.y + DRIFT_Y * ch * Math.sin(driftT * DRIFT_RATE_Y + h2 * Math.PI * 2);
    }
  }

  function writeLabels() {
    const aspect = boxW / boxH;
    const half = handleSize / 2;
    for (let i = 0; i < HANDLES; i++) {
      const el = labels[i];
      const bx = verts[i].x / aspect;
      const by = verts[i].y;
      el.style.transform = `translate(${bx * boxW - half}px, ${(1 - by) * boxH - half}px)`;
      el.style.opacity = String(LABEL_MAX);
      el.textContent = `${Math.round(clamp(bx * 100, 0, 100))}, ${Math.round(clamp(by * 100, 0, 100))}`;
    }
  }

  function draw() {
    const tc = parseColor(textColor, [0.161, 0.169, 0.161, 1]);
    const sc = parseColor(shade, [0.435, 0.396, 0.349, 1]);

    gl.viewport(0, 0, bufW, bufH);
    gl.useProgram(prog);
    gl.uniform1i(uni.map, 0);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.uniform2f(uni.res, boxW, boxH);
    const px = Math.max(8, drawFontPx());
    gl.uniform2f(uni.atlas, atlasRatioW * px, atlasRatioH * px);
    gl.uniform2f(uni.ptr, eased.x, eased.y);
    gl.uniform1f(uni.reach, Math.max(1, boxW * 0.16) / boxW);
    gl.uniform3f(uni.text, tc[0], tc[1], tc[2]);
    gl.uniform3f(uni.shade, sc[0], sc[1], sc[2]);
    gl.uniform4f(uni.accent, accentRGBA[0], accentRGBA[1], accentRGBA[2], accentRGBA[3]);
    gl.uniform2f(uni.v0, verts[0].x, verts[0].y);
    gl.uniform2f(uni.v1, verts[1].x, verts[1].y);
    gl.uniform2f(uni.v2, verts[2].x, verts[2].y);
    gl.uniform1f(uni.half, handleSize / 2 / boxH);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  }

  const frame = (now: number) => {
    raf = requestAnimationFrame(frame);
    const dt = last ? Math.min(0.1, (now - last) / 1000) : 0;
    last = now;
    sync();
    step(dt);
    writeLabels();
    draw();
  };
  raf = requestAnimationFrame(frame);

  const ro = new ResizeObserver(() => {
    boxDirty = true;
  });
  ro.observe(host);

  const onVis = () => {
    if (document.hidden) {
      cancelAnimationFrame(raf);
      raf = 0;
    } else if (!raf) {
      last = 0;
      raf = requestAnimationFrame(frame);
    }
  };
  document.addEventListener("visibilitychange", onVis);

  if (document.fonts) {
    document.fonts.ready.then(
      () => {
        if (alive) atlasKey = "";
      },
      () => {},
    );
  }

  window.addEventListener(
    "pagehide",
    () => {
      alive = false;
      cancelAnimationFrame(raf);
      ro.disconnect();
      host.removeEventListener("pointermove", onMove);
      host.removeEventListener("pointerleave", onLeave);
      document.removeEventListener("visibilitychange", onVis);
    },
    { once: true },
  );
}
