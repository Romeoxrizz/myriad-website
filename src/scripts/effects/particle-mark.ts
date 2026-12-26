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
  float a = (1.0 - smoothstep(0.14, 0.5, r)) * vAlpha;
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

      const sampled = sampleMark(img, 5000);
      if (sampled.nx.length < 20) return;
      const mCount = sampled.nx.length;
      const total = mCount;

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
        px[i] = nx[i];
        py[i] = ny[i];
        vx[i] = 0;
        vy[i] = 0;
        ph[i] = rand() * Math.PI * 2;
        seed[i] = rand();
        size[i] = 0.95 + rand() * 0.55;
        tone[i] = rand() < 0.18 ? 1 : 0;
        alpha[i] = 0.8 + rand() * 0.18;
      }
      const buf = new Float32Array(total * 5);

      let cssW = Math.max(1, host.clientWidth);
      let cssH = Math.max(1, host.clientHeight);
      let pixelRatio = 1;
      let aspect = cssW / cssH;
      let fit = Math.min(0.94, aspect * 0.94);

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
        fit = Math.min(0.94, aspect * 0.94);
      };
      applySize();
      for (let i = 0; i < mCount; i++) {
        px[i] = nx[i] * fit;
        py[i] = ny[i] * fit;
      }

      const ptr = { x: 0, y: 0, active: false };
      let scrollProgress = 0;
      const chapterStates = Array.from(host.querySelectorAll<HTMLElement>("[data-particle-chapter]")).map((el) => ({
        el,
        from: Number(el.dataset.from ?? 0),
        to: Number(el.dataset.to ?? 1),
      }));
      const applyChapters = () => {
        for (const chapter of chapterStates) {
          chapter.el.classList.toggle("is-active", scrollProgress >= chapter.from && scrollProgress < chapter.to);
        }
      };
      const readProgress = () => {
        const rect = host.getBoundingClientRect();
        const vh = window.innerHeight || 1;
        const start = rect.top - vh * 0.8;
        const end = rect.bottom + vh * 0.3;
        const raw = (window.scrollY - start) / Math.max(1, end - start);
        scrollProgress = Math.min(1, Math.max(0, raw));
        applyChapters();
      };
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
          const k = 1 + 1.2 * Math.max(0, 1 - d / 0.65);
          const jx = (rand() * 2 - 1) * 0.2;
          const jy = (rand() * 2 - 1) * 0.2;
          vx[i] += (dx / d) * 1.5 * k + jx;
          vy[i] += (dy / d) * 1.5 * k + jy;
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
        if (visible) {
          readProgress();
          wake();
        }
      });
      io.observe(host);

      const onScroll = () => readProgress();
      window.addEventListener("scroll", onScroll, { passive: true });
      window.addEventListener("resize", readProgress);
      readProgress();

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
        const R = 0.22;
        const R2 = R * R;
        const t = scrollProgress * scrollProgress;
        const angle = t * Math.PI * 0.9;
        const spread = 1 + t * 0.35;
        const cos = Math.cos(angle);
        const sin = Math.sin(angle);
        for (let i = 0; i < mCount; i++) {
          const tx = (nx[i] * cos - ny[i] * sin) * fit * spread;
          const ty = (nx[i] * sin + ny[i] * cos) * fit * spread;
          let fx = (tx - px[i]) * 27;
          let fy = (ty - py[i]) * 27;
          const p = ph[i];
          const amp = 0.06 + gust * 0.18;
          fx += Math.sin(py[i] * 3.1 + time * 0.62 + p) * amp;
          fy += Math.cos(px[i] * 2.6 - time * 0.54 + p) * amp;
          if (gust > 0) {
            fx += -py[i] * gust * 0.35;
            fy += px[i] * gust * 0.35;
          }
          if (ptr.active) {
            const dx = px[i] - ptr.x;
            const dy = py[i] - ptr.y;
            const d2 = dx * dx + dy * dy;
            if (d2 < R2) {
              const d = Math.sqrt(d2) + 1e-4;
              const k = 1 - d / R;
              fx += (dx / d) * k * k * 10 - (dy / d) * k * 2;
              fy += (dy / d) * k * k * 10 + (dx / d) * k * 2;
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
      readProgress();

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
          window.removeEventListener("scroll", onScroll);
          window.removeEventListener("resize", readProgress);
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
