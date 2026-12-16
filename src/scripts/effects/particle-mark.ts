/**
 * Particle mark: points sampled from the MYRIAD logo settle into the mark,
 * drift on a slow flow field, and scatter away from the pointer before the
 * spring pulls them back together. Plain WebGL2, no libraries.
 *
 * The parent stage keeps a poster image underneath as the fallback for
 * reduced motion or missing WebGL; the canvas fades in over it when live.
 */

const VERT = /* glsl */ `#version 300 es
precision highp float;
layout(location = 0) in vec2 aPos;
layout(location = 1) in vec3 aMeta; // size, tone (0 ink / 1 accent), alpha
uniform float uAspect;
uniform float uDpr;
out vec3 vCol;
out float vAlpha;

void main() {
  gl_Position = vec4(aPos.x / max(uAspect, 0.01), aPos.y, 0.0, 1.0);
  gl_PointSize = clamp(aMeta.x * uDpr * 2.35, 1.0, 11.0);
  vec3 ink = vec3(0.161, 0.169, 0.161);
  vec3 blue = vec3(0.329, 0.478, 0.459);
  vCol = mix(ink, blue, clamp(aMeta.y, 0.0, 1.0));
  vAlpha = aMeta.z;
}`;

const FRAG = /* glsl */ `#version 300 es
precision highp float;
in vec3 vCol;
in float vAlpha;
out vec4 o;

void main() {
  vec2 c = gl_PointCoord - 0.5;
  float r = length(c);
  if (r > 0.5) discard;
  float a = smoothstep(0.5, 0.14, r) * vAlpha;
  o = vec4(vCol * a, a);
}`;

type GL = WebGL2RenderingContext;

function compile(gl: GL, type: number, source: string): WebGLShader {
  const sh = gl.createShader(type);
  if (!sh) throw new Error("shader");
  gl.shaderSource(sh, source);
  gl.compileShader(sh);
  if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
    throw new Error(gl.getShaderInfoLog(sh) || "shader");
  }
  return sh;
}

function makeProgram(gl: GL): WebGLProgram {
  const p = gl.createProgram();
  if (!p) throw new Error("program");
  gl.attachShader(p, compile(gl, gl.VERTEX_SHADER, VERT));
  gl.attachShader(p, compile(gl, gl.FRAGMENT_SHADER, FRAG));
  gl.linkProgram(p);
  if (!gl.getProgramParameter(p, gl.LINK_STATUS)) {
    throw new Error(gl.getProgramInfoLog(p) || "link");
  }
  return p;
}

function rng(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Sample opaque pixels of the mark into normalised coordinates (y up). */
function sampleMark(img: HTMLImageElement, maxPoints: number): { nx: Float32Array; ny: Float32Array } {
  const W = 200;
  const c = document.createElement("canvas");
  c.width = c.height = W;
  const x = c.getContext("2d", { willReadFrequently: true });
  if (!x) return { nx: new Float32Array(0), ny: new Float32Array(0) };
  const ratio = img.naturalWidth / img.naturalHeight || 1;
  let w = W;
  let h = W / ratio;
  if (h > W) {
    h = W;
    w = W * ratio;
  }
  x.drawImage(img, (W - w) / 2, (W - h) / 2, w, h);
  const data = x.getImageData(0, 0, W, W).data;
  const pts: number[] = [];
  const step = 2;
  for (let py = 0; py < W; py += step) {
    for (let px = 0; px < W; px += step) {
      if (data[(py * W + px) * 4 + 3] < 140) continue;
      pts.push(px + (step - 1) * 0.5, py + (step - 1) * 0.5);
    }
  }
  const count = Math.min(maxPoints, Math.floor(pts.length / 2));
  const order = new Uint32Array(pts.length / 2);
  for (let i = 0; i < order.length; i++) order[i] = i;
  const rand = rng(1907);
  for (let i = order.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    const tmp = order[i];
    order[i] = order[j];
    order[j] = tmp;
  }
  const nx = new Float32Array(count);
  const ny = new Float32Array(count);
  for (let i = 0; i < count; i++) {
    const k = order[i] * 2;
    // logo square sits centred in the 200px box; normalise against the box.
    nx[i] = ((pts[k] + 0.5) / W) * 2 - 1;
    ny[i] = 1 - ((pts[k + 1] + 0.5) / W) * 2;
  }
  return { nx, ny };
}

export function initParticleMark(host: HTMLElement): void {
  const src = host.dataset.src;
  if (!src) return;
  let disposed = false;

  const boot = async () => {
    try {
      const img = new Image();
      img.decoding = "async";
      img.src = src;
      await new Promise<void>((resolve, reject) => {
        if (img.complete && img.naturalWidth) return resolve();
        img.onload = () => resolve();
        img.onerror = () => reject(new Error("logo"));
      });
      if (disposed) return;

      const sampled = sampleMark(img, 1900);
      if (sampled.nx.length < 20) return;
      const ambientN = 820;
      const total = sampled.nx.length + ambientN;

      const canvas = document.createElement("canvas");
      canvas.setAttribute("aria-hidden", "true");
      host.appendChild(canvas);
      const ctx = canvas.getContext("webgl2", {
        alpha: true,
        antialias: false,
        depth: false,
        stencil: false,
        premultipliedAlpha: true,
        powerPreference: "low-power",
      });
      if (!ctx) {
        canvas.remove();
        host.classList.add("no-webgl");
        return;
      }
      const gl: GL = ctx;
      const program = makeProgram(gl);
      const uAspect = gl.getUniformLocation(program, "uAspect");
      const uDpr = gl.getUniformLocation(program, "uDpr");

      const vao = gl.createVertexArray();
      const vbo = gl.createBuffer();
      gl.bindVertexArray(vao);
      gl.bindBuffer(gl.ARRAY_BUFFER, vbo);
      gl.bufferData(gl.ARRAY_BUFFER, total * 5 * 4, gl.DYNAMIC_DRAW);
      gl.enableVertexAttribArray(0);
      gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 20, 0);
      gl.enableVertexAttribArray(1);
      gl.vertexAttribPointer(1, 3, gl.FLOAT, false, 20, 8);
      gl.bindVertexArray(null);

      gl.disable(gl.DEPTH_TEST);
      gl.disable(gl.CULL_FACE);
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
      gl.clearColor(0, 0, 0, 0);

      const rand = rng(82931);
      const mCount = sampled.nx.length;
      const nx = sampled.nx;
      const ny = sampled.ny;
      const px = new Float32Array(mCount);
      const py = new Float32Array(mCount);
      const vx = new Float32Array(mCount);
      const vy = new Float32Array(mCount);
      const ph = new Float32Array(mCount);
      const seed = new Float32Array(mCount);
      const size = new Float32Array(mCount);
      const tone = new Float32Array(mCount);
      const alpha = new Float32Array(mCount);
      for (let i = 0; i < mCount; i++) {
        px[i] = (rand() * 2 - 1) * 1.5;
        py[i] = (rand() * 2 - 1) * 1.05;
        vx[i] = (rand() * 2 - 1) * 0.2;
        vy[i] = (rand() * 2 - 1) * 0.2;
        ph[i] = rand() * Math.PI * 2;
        seed[i] = rand();
        size[i] = 1.35 + rand() * 1.65;
        tone[i] = rand() < 0.2 ? 1 : 0;
        alpha[i] = 0.5 + rand() * 0.46;
      }

      // Ambient dust on slow elliptical orbits that span the whole stage.
      const aRx = new Float32Array(ambientN);
      const aRy = new Float32Array(ambientN);
      const aSpd = new Float32Array(ambientN);
      const aPh = new Float32Array(ambientN);
      const aWob = new Float32Array(ambientN);
      const aSize = new Float32Array(ambientN);
      const aTone = new Float32Array(ambientN);
      const aAlpha = new Float32Array(ambientN);
      for (let i = 0; i < ambientN; i++) {
        const near = rand();
        aRx[i] = 0.34 + near * near * 0.72; // 0.34 .. 1.06 of the half-width
        aRy[i] = 0.3 + rand() * 0.72; // 0.3 .. 1.02 of the half-height
        aSpd[i] = (0.035 + rand() * 0.085) * (rand() < 0.32 ? -1 : 1);
        aPh[i] = rand() * Math.PI * 2;
        aWob[i] = 0.03 + rand() * 0.07;
        aSize[i] = 0.55 + rand() * 0.85;
        aTone[i] = rand() < 0.28 ? 1 : 0;
        aAlpha[i] = 0.2 + rand() * 0.34;
      }

      const buf = new Float32Array(total * 5);

      let cssW = Math.max(1, host.clientWidth);
      let cssH = Math.max(1, host.clientHeight);
      let pixelRatio = 1;
      let aspect = cssW / cssH;
      let fit = Math.min(0.8, aspect * 0.8);

      const applySize = () => {
        const dpr = Math.min(window.devicePixelRatio || 1, 2);
        const budget = Math.min(1, Math.sqrt(1_900_000 / Math.max(1, cssW * cssH * dpr * dpr)));
        const k = dpr * budget;
        const w = Math.max(1, Math.round(cssW * k));
        const h = Math.max(1, Math.round(cssH * k));
        if (canvas.width !== w) canvas.width = w;
        if (canvas.height !== h) canvas.height = h;
        pixelRatio = Math.min(k, 2);
        aspect = cssW / Math.max(1, cssH);
        fit = Math.min(0.8, aspect * 0.8);
      };
      applySize();

      const ptr = { x: 0, y: 0, active: false };
      const setPtr = (e: PointerEvent) => {
        const r = host.getBoundingClientRect();
        const nx2 = ((e.clientX - r.left) / Math.max(1, r.width)) * 2 - 1;
        const ny2 = ((e.clientY - r.top) / Math.max(1, r.height)) * 2 - 1;
        ptr.x = nx2 * aspect;
        ptr.y = -ny2;
        ptr.active = true;
      };
      const onDown = (e: PointerEvent) => {
        setPtr(e);
        // A press scatters the nearby particles outward before they settle.
        for (let i = 0; i < mCount; i++) {
          const dx = px[i] - ptr.x;
          const dy = py[i] - ptr.y;
          const d = Math.hypot(dx, dy) + 1e-3;
          const k = 1 + 2.2 * Math.max(0, 1 - d / 1.1);
          const jx = (rand() * 2 - 1) * 1.6;
          const jy = (rand() * 2 - 1) * 1.6;
          vx[i] += (dx / d) * 5.2 * k + jx;
          vy[i] += (dy / d) * 5.2 * k + jy;
        }
        wake();
      };
      const onMove = (e: PointerEvent) => {
        if (e.pointerType !== "mouse" && e.pressure === 0) return;
        setPtr(e);
        wake();
      };
      const onLeave = () => {
        ptr.active = false;
        wake();
      };
      host.addEventListener("pointerdown", onDown, { passive: true });
      host.addEventListener("pointermove", onMove, { passive: true });
      host.addEventListener("pointerleave", onLeave);
      host.addEventListener("pointercancel", onLeave);
      const onUp = (e: PointerEvent) => {
        if (e.pointerType !== "mouse") onLeave();
      };
      host.addEventListener("pointerup", onUp);

      let visible = true;
      const io = new IntersectionObserver((entries) => {
        visible = entries[entries.length - 1].isIntersecting;
        if (visible) wake();
      });
      io.observe(host);

      const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
      let reduced = mq.matches;
      let live = false;
      let scheduled = false;
      let raf = 0;
      let last = 0;
      let time = 0;
      let age = 0;

      const setLive = (on: boolean) => {
        if (live === on) return;
        live = on;
        host.classList.toggle("is-live", on);
      };

      const draw = () => {
        gl.viewport(0, 0, canvas.width, canvas.height);
        gl.clear(gl.COLOR_BUFFER_BIT);
        gl.useProgram(program);
        gl.uniform1f(uAspect, aspect);
        gl.uniform1f(uDpr, pixelRatio);
        gl.bindVertexArray(vao);
        gl.bindBuffer(gl.ARRAY_BUFFER, vbo);
        gl.bufferSubData(gl.ARRAY_BUFFER, 0, buf);
        gl.drawArrays(gl.POINTS, 0, total);
        gl.bindVertexArray(null);
      };

      const step = (dt: number) => {
        time += dt;
        age += dt;
        const pulseT = time % 7.4;
        const gust = pulseT < 0.95 ? Math.sin((pulseT / 0.95) * Math.PI) : 0;
        const damp = Math.exp(-dt * 4.4);
        const R = 0.34;
        const R2 = R * R;
        for (let i = 0; i < mCount; i++) {
          const tx = nx[i] * fit;
          const ty = ny[i] * fit;
          let fx = (tx - px[i]) * 27;
          let fy = (ty - py[i]) * 27;
          const p = ph[i];
          const amp = 0.42 + gust * 2.4;
          fx += Math.sin(py[i] * 3.1 + time * 0.62 + p) * amp;
          fy += Math.cos(px[i] * 2.6 - time * 0.54 + p) * amp;
          if (gust > 0) {
            fx += -py[i] * gust * 1.7;
            fy += px[i] * gust * 1.7;
          }
          if (ptr.active) {
            const dx = px[i] - ptr.x;
            const dy = py[i] - ptr.y;
            const d2 = dx * dx + dy * dy;
            if (d2 < R2) {
              const d = Math.sqrt(d2) + 1e-4;
              const k = 1 - d / R;
              fx += (dx / d) * k * k * 34 - (dy / d) * k * 5;
              fy += (dy / d) * k * k * 34 + (dx / d) * k * 5;
            }
          }
          vx[i] += fx * dt;
          vy[i] += fy * dt;
          vx[i] *= damp;
          vy[i] *= damp;
          px[i] += vx[i] * dt;
          py[i] += vy[i] * dt;
          const o = i * 5;
          buf[o] = px[i];
          buf[o + 1] = py[i];
          buf[o + 2] = size[i];
          buf[o + 3] = tone[i];
          buf[o + 4] = alpha[i];
        }
        for (let i = 0; i < ambientN; i++) {
          const theta = aPh[i] + time * aSpd[i];
          let ax = Math.cos(theta) * aRx[i] * aspect * 1.02;
          let ay = Math.sin(theta) * aRy[i] * 0.92;
          ax += Math.sin(theta * 2.1 + aPh[i]) * aWob[i];
          ay += Math.cos(theta * 1.7 + aPh[i] * 1.3) * aWob[i];
          let a = aAlpha[i];
          if (ptr.active) {
            const dx = ax - ptr.x;
            const dy = ay - ptr.y;
            const d = Math.hypot(dx, dy) + 1e-3;
            if (d < 0.5) {
              const k = (1 - d / 0.5) * 0.22;
              ax += (dx / d) * k;
              ay += (dy / d) * k;
              a += k * 0.6;
            }
          }
          const o = (mCount + i) * 5;
          buf[o] = ax;
          buf[o + 1] = ay;
          buf[o + 2] = aSize[i];
          buf[o + 3] = aTone[i];
          buf[o + 4] = a;
        }
      };

      function loop(now: number) {
        scheduled = false;
        if (disposed || reduced || !visible || document.hidden || !live) {
          last = 0;
          return;
        }
        if (!last) last = now - 33;
        if (now - last < 30) {
          wake();
          return;
        }
        const dt = Math.min(0.05, Math.max(0.008, (now - last) / 1000));
        last = now;
        step(age < 0.01 ? 0.016 : dt);
        draw();
        wake();
      }

      function wake() {
        if (disposed || reduced || !live || scheduled) return;
        scheduled = true;
        raf = requestAnimationFrame(loop);
      }

      const sync = () => {
        const on = !reduced && !disposed;
        if (!on) {
          cancelAnimationFrame(raf);
          scheduled = false;
          last = 0;
        }
        setLive(on);
        if (on) {
          // Fill the first frame before the canvas fades in over the poster.
          step(0.016);
          draw();
          wake();
        }
      };

      const resizeObs = new ResizeObserver((entries) => {
        const r = entries[0].contentRect;
        cssW = Math.max(1, r.width);
        cssH = Math.max(1, r.height);
        applySize();
        draw();
        wake();
      });
      resizeObs.observe(host);

      const onMq = () => {
        reduced = mq.matches;
        sync();
      };
      mq.addEventListener("change", onMq);

      canvas.addEventListener("webglcontextlost", (e) => {
        e.preventDefault();
        disposed = true;
        cancelAnimationFrame(raf);
        resizeObs.disconnect();
        io.disconnect();
        host.classList.remove("is-live");
        canvas.remove();
      });

      window.addEventListener(
        "pagehide",
        () => {
          disposed = true;
          cancelAnimationFrame(raf);
          resizeObs.disconnect();
          io.disconnect();
          mq.removeEventListener("change", onMq);
          host.removeEventListener("pointerdown", onDown);
          host.removeEventListener("pointermove", onMove);
          host.removeEventListener("pointerleave", onLeave);
          host.removeEventListener("pointercancel", onLeave);
          host.removeEventListener("pointerup", onUp);
        },
        { once: true },
      );

      sync();
    } catch {
      host.classList.add("no-webgl");
    }
  };

  void boot();
}
