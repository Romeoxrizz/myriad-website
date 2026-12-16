/**
 * A Windy Day: the uploaded PLY sequence (land mask, wind tracers, rain)
 * packed by scripts/build-windy.mjs and drawn as a WebGL2 point cloud.
 * The poster image inside the host stays visible until the first frame is
 * ready, and remains as the fallback for reduced motion or missing WebGL.
 */

const VERT = /* glsl */ `#version 300 es
precision highp float;
precision highp int;
layout(location = 0) in vec3 aPos;
uniform float uScale, uPacked, uFov, uCam, uAspect, uYaw, uPitch, uSize, uDpr, uHeight;
uniform vec3 uColA, uColB;
uniform float uBright;
out vec3 vCol;

void main() {
  int xi = int(floor(aPos.x + 0.5));
  int bucket = 0;
  float x = aPos.x;
  if (uPacked > 0.5) {
    bucket = xi & 15;
    x = float(xi - (xi & 15));
  }
  vec3 p = vec3(x, aPos.y, aPos.z) / uScale;

  float cy = cos(uYaw), sy = sin(uYaw);
  p = vec3(cy * p.x + sy * p.z, p.y, -sy * p.x + cy * p.z);
  float cp = cos(uPitch), sp = sin(uPitch);
  p = vec3(p.x, cp * p.y - sp * p.z, sp * p.y + cp * p.z);

  float w = uCam - p.z;
  gl_Position = vec4(uFov * p.x / uAspect, uFov * p.y, 0.0, w);
  gl_PointSize = clamp(uSize * uDpr * (uCam / max(w, 0.2)) * (uHeight / 520.0), 1.0, 9.0);

  float k = float(bucket) / 15.0;
  vCol = mix(uColA, uColB, k) * uBright;
}`;

const FRAG = /* glsl */ `#version 300 es
precision highp float;
in vec3 vCol;
out vec4 o;
void main() {
  vec2 c = gl_PointCoord - 0.5;
  float r = length(c);
  if (r > 0.5) discard;
  float a = smoothstep(0.5, 0.08, r);
  o = vec4(vCol * a, a);
}`;

const BG = [239 / 255, 231 / 255, 218 / 255] as const;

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

export function initWindy(host: HTMLElement): void {
  const src = host.dataset.src;
  if (!src) return;
  let disposed = false;

  const boot = async () => {
    try {
      const res = await fetch(src, { cache: "force-cache" });
      if (!res.ok) return;
      const buffer = await res.arrayBuffer();
      if (disposed || buffer.byteLength < 16) return;
      const dv = new DataView(buffer);
      if (
        dv.getUint8(0) !== 0x4d || dv.getUint8(1) !== 0x59 ||
        dv.getUint8(2) !== 0x57 || dv.getUint8(3) !== 0x31
      ) return;

      const landCount = dv.getUint16(4, true);
      const windCount = dv.getUint16(6, true);
      const rainCount = dv.getUint16(8, true);
      const windFrames = dv.getUint16(10, true);
      const rainFrames = dv.getUint16(12, true);
      const total = landCount * 3 + rainFrames * rainCount * 3 + windFrames * windCount * 3;
      if (!total || buffer.byteLength < 16 + total * 2) return;

      const pts = new Int16Array(buffer, 16, total);
      const rainStart = landCount * 3;
      const windStart = rainStart + rainFrames * rainCount * 3;
      const stride = 3;

      const canvas = document.createElement("canvas");
      canvas.setAttribute("aria-hidden", "true");
      host.appendChild(canvas);
      const ctx = canvas.getContext("webgl2", {
        alpha: false,
        antialias: false,
        depth: false,
        stencil: false,
        premultipliedAlpha: false,
        powerPreference: "low-power",
      });
      if (!ctx) {
        canvas.remove();
        host.classList.add("no-webgl");
        return;
      }
      const gl: GL = ctx;

      const program = makeProgram(gl);
      const U = (name: string) => gl.getUniformLocation(program, name);
      const uni = {
        scale: U("uScale"),
        packed: U("uPacked"),
        fov: U("uFov"),
        cam: U("uCam"),
        aspect: U("uAspect"),
        yaw: U("uYaw"),
        pitch: U("uPitch"),
        size: U("uSize"),
        dpr: U("uDpr"),
        height: U("uHeight"),
        colA: U("uColA"),
        colB: U("uColB"),
        bright: U("uBright"),
      };

      const vao = gl.createVertexArray();
      const vbo = gl.createBuffer();
      gl.bindVertexArray(vao);
      gl.bindBuffer(gl.ARRAY_BUFFER, vbo);
      gl.bufferData(gl.ARRAY_BUFFER, pts, gl.STATIC_DRAW);
      gl.enableVertexAttribArray(0);
      gl.vertexAttribPointer(0, 3, gl.SHORT, false, stride * 2, 0);
      gl.bindVertexArray(null);

      gl.disable(gl.DEPTH_TEST);
      gl.disable(gl.CULL_FACE);
      gl.enable(gl.BLEND);
      gl.blendFuncSeparate(gl.ONE, gl.ONE, gl.ZERO, gl.ONE);
      gl.clearColor(BG[0], BG[1], BG[2], 1);

      const LAND_A = [0.34, 0.38, 0.33] as const;
      const LAND_B = LAND_A;
      const RAIN_A = [0.329, 0.478, 0.459] as const;
      const RAIN_B = [0.16, 0.17, 0.16] as const;
      const WIND_A = [0.329, 0.478, 0.459] as const;
      const WIND_B = [0.2, 0.19, 0.17] as const;

      let cssW = Math.max(1, host.clientWidth);
      let cssH = Math.max(1, host.clientHeight);
      let pixelRatio = 1;

      const applySize = () => {
        const dpr = Math.min(window.devicePixelRatio || 1, 2);
        const budget = Math.min(1, Math.sqrt(1_800_000 / Math.max(1, cssW * cssH * dpr * dpr)));
        const k = dpr * budget;
        const w = Math.max(1, Math.round(cssW * k));
        const h = Math.max(1, Math.round(cssH * k));
        if (canvas.width !== w) canvas.width = w;
        if (canvas.height !== h) canvas.height = h;
        pixelRatio = h / cssH;
      };
      applySize();

      const fov = (28 * Math.PI) / 180;
      const f = 1 / Math.tan(fov / 2);
      const basePitch = -0.28;
      let yaw = 0.55;
      let autoYaw = 0.55;
      let pitch = basePitch;
      let targetYaw = yaw;
      let targetPitch = basePitch;
      let ptrX = 0;
      let ptrY = 0;
      let time = 10 / 30;
      let frame = 10;

      const drawLayer = (
        offset: number,
        count: number,
        packed: boolean,
        size: number,
        ca: readonly number[],
        cb: readonly number[],
        bright: number,
      ) => {
        gl.uniform1f(uni.packed, packed ? 1 : 0);
        gl.uniform1f(uni.size, size);
        gl.uniform3f(uni.colA, ca[0], ca[1], ca[2]);
        gl.uniform3f(uni.colB, cb[0], cb[1], cb[2]);
        gl.uniform1f(uni.bright, bright);
        gl.vertexAttribPointer(0, 3, gl.SHORT, false, stride * 2, offset * 2);
        gl.drawArrays(gl.POINTS, 0, count);
      };

      const render = (fIdx: number) => {
        const aspect = canvas.width / canvas.height;
        const cam = (f * 1.16) / (0.86 * Math.min(1, aspect));
        gl.viewport(0, 0, canvas.width, canvas.height);
        gl.clear(gl.COLOR_BUFFER_BIT);
        gl.useProgram(program);
        gl.uniform1f(uni.scale, 12000);
        gl.uniform1f(uni.fov, f);
        gl.uniform1f(uni.cam, cam);
        gl.uniform1f(uni.aspect, aspect);
        gl.uniform1f(uni.yaw, yaw);
        gl.uniform1f(uni.pitch, pitch);
        gl.uniform1f(uni.dpr, pixelRatio);
        gl.uniform1f(uni.height, cssH);
        gl.bindVertexArray(vao);
        gl.bindBuffer(gl.ARRAY_BUFFER, vbo);

        drawLayer(0, landCount, false, 1.35, LAND_A, LAND_B, 0.5);

        const rF = fIdx % rainFrames;
        drawLayer(
          rainStart + rF * rainCount * 3,
          rainCount,
          true,
          1.75,
          RAIN_A,
          RAIN_B,
          0.4,
        );

        const wF = fIdx % windFrames;
        drawLayer(
          windStart + wF * windCount * 3,
          windCount,
          true,
          2.25,
          WIND_A,
          WIND_B,
          0.46,
        );
        gl.bindVertexArray(null);
      };

      // ---- visibility / motion controls ----
      const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
      let reduceNow = mq.matches;
      let userPaused = false;
      let visible = true;
      let playing = !reduceNow;
      let scheduled = false;
      let last = 0;
      let raf = 0;

      const shell = host.closest<HTMLElement>(".windy-shell");
      const toggle = shell?.querySelector<HTMLButtonElement>("[data-windy-toggle]") ?? null;

      const syncToggle = () => {
        if (!toggle) return;
        toggle.hidden = false;
        toggle.disabled = reduceNow;
        toggle.textContent = playing ? "Pause motion" : "Play motion";
        toggle.setAttribute(
          "aria-label",
          playing ? "Pause the A Windy Day animation" : "Play the A Windy Day animation",
        );
      };

      const wake = () => {
        if (disposed || scheduled || !playing) return;
        scheduled = true;
        raf = requestAnimationFrame(loop);
      };

      const loop = (now: number) => {
        scheduled = false;
        if (disposed || !playing) return;
        if (!visible || document.hidden) {
          last = 0;
          return;
        }
        if (!last) last = now - 16;
        if (now - last < 30) {
          wake();
          return;
        }
        const dt = Math.min(0.05, (now - last) / 1000);
        last = now;
        time += dt;
        frame = Math.floor(time * 30);
        autoYaw += dt * 0.12;
        targetYaw = autoYaw + ptrX * 0.45;
        targetPitch = basePitch + ptrY * 0.28;
        const k = 1 - Math.exp(-dt * 3.2);
        yaw += (targetYaw - yaw) * k;
        pitch += (targetPitch - pitch) * k;
        render(frame);
        wake();
      };

      const redraw = () => {
        render(frame);
      };

      const resizeObs = new ResizeObserver((entries) => {
        const r = entries[0].contentRect;
        cssW = Math.max(1, r.width);
        cssH = Math.max(1, r.height);
        applySize();
        redraw();
        wake();
      });
      resizeObs.observe(host);

      const io = new IntersectionObserver((entries) => {
        visible = entries[entries.length - 1].isIntersecting;
        if (visible) wake();
      });
      io.observe(host);

      const setPointer = (e: PointerEvent) => {
        const r = host.getBoundingClientRect();
        ptrX = Math.max(-1, Math.min(1, ((e.clientX - r.left) / Math.max(1, r.width) - 0.5) * 2));
        ptrY = Math.max(-1, Math.min(1, ((e.clientY - r.top) / Math.max(1, r.height) - 0.5) * 2));
      };
      const onMove = (e: PointerEvent) => {
        if (!playing) return;
        if (e.pointerType === "mouse" || e.buttons > 0 || e.pointerType === "touch") setPointer(e);
      };
      const onLeave = () => {
        ptrX = 0;
        ptrY = 0;
      };
      host.addEventListener("pointermove", onMove, { passive: true });
      host.addEventListener("pointerdown", onMove, { passive: true });
      host.addEventListener("pointerleave", onLeave);
      host.addEventListener("pointercancel", onLeave);

      const syncMotion = () => {
        playing = !userPaused && !reduceNow;
        if (!playing) {
          cancelAnimationFrame(raf);
          scheduled = false;
          last = 0;
        }
        syncToggle();
        wake();
      };

      if (toggle) {
        toggle.addEventListener("click", () => {
          if (reduceNow) return;
          userPaused = !userPaused;
          syncMotion();
        });
      }
      const onMq = () => {
        reduceNow = mq.matches;
        syncMotion();
      };
      mq.addEventListener("change", onMq);

      const onLost = (e: Event) => {
        e.preventDefault();
        disposed = true;
        cancelAnimationFrame(raf);
        resizeObs.disconnect();
        io.disconnect();
        canvas.remove();
        host.classList.remove("is-live");
      };
      canvas.addEventListener("webglcontextlost", onLost);

      window.addEventListener(
        "pagehide",
        () => {
          disposed = true;
          cancelAnimationFrame(raf);
          resizeObs.disconnect();
          io.disconnect();
          mq.removeEventListener("change", onMq);
          host.removeEventListener("pointermove", onMove);
          host.removeEventListener("pointerdown", onMove);
          host.removeEventListener("pointerleave", onLeave);
          host.removeEventListener("pointercancel", onLeave);
        },
        { once: true },
      );

      syncToggle();
      render(frame);
      host.classList.add("is-live");
      wake();
    } catch {
      host.classList.add("no-webgl");
    }
  };

  void boot();
}
