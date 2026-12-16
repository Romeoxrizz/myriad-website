/**
 * THE MYRIAD GENESIS ENGINE
 * A single WebGL canvas that follows the visitor's scroll progress through
 * three master keyframes: Genesis -> The Universe -> The Descent.
 * Scroll is read from Lenis (or window when Lenis is off) inside one rAF loop.
 */
import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { getLenis } from "./site";

type Portal = {
  group: THREE.Group;
  slug: string;
  label: string;
  ring: THREE.Mesh;
  disc: THREE.Mesh;
  glow: THREE.Sprite;
  discUniforms: { uTime: { value: number }; uActive: { value: number }; uColor: { value: THREE.Color } };
  base: number;
  baseY: number;
  baseX: number;
};

const clamp = (v: number, a: number, b: number) => (v < a ? a : v > b ? b : v);
const seg = (p: number, a: number, b: number) => clamp((p - a) / (b - a), 0, 1);

/** Monotone cubic Hermite through 3 keys at u = 0, MID, 1 (continuous speed at MID). */
const MID = 0.5;
function key(k: [number, number, number] | null, u: number) {
  if (!k) return 0;
  const [a, b, c] = k;
  const h0 = MID;
  const h1 = 1 - MID;
  const d0 = (b - a) / h0;
  const d1 = (c - b) / h1;
  const m1 = d0 * d1 > 0 ? (h0 + h1) / (h0 / d0 + h1 / d1) : 0;
  let p0: number, p1: number, m0: number, m2: number, h: number, t: number;
  if (u <= MID) {
    p0 = a;
    p1 = b;
    m0 = 0;
    m2 = m1;
    h = h0;
    t = u / h0;
  } else {
    p0 = b;
    p1 = c;
    m0 = m1;
    m2 = 0;
    h = h1;
    t = (u - MID) / h1;
  }
  const t2 = t * t;
  const t3 = t2 * t;
  return (
    (2 * t3 - 3 * t2 + 1) * p0 +
    (t3 - 2 * t2 + t) * h * m0 +
    (-2 * t3 + 3 * t2) * p1 +
    (t3 - t2) * h * m2
  );
}

const coreVertex = /* glsl */ `
  uniform float uTime;
  varying vec3 vNormal;
  varying vec3 vView;
  float hash(vec3 p){ return fract(sin(dot(p, vec3(127.1, 311.7, 74.7))) * 43758.5453); }
  float noise(vec3 p){
    vec3 i = floor(p); vec3 f = fract(p); f = f * f * (3.0 - 2.0 * f);
    float n000 = hash(i), n100 = hash(i + vec3(1,0,0));
    float n010 = hash(i + vec3(0,1,0)), n110 = hash(i + vec3(1,1,0));
    float n001 = hash(i + vec3(0,0,1)), n101 = hash(i + vec3(1,0,1));
    float n011 = hash(i + vec3(0,1,1)), n111 = hash(i + vec3(1,1,1));
    return mix(mix(mix(n000,n100,f.x), mix(n010,n110,f.x), f.y),
               mix(mix(n001,n101,f.x), mix(n011,n111,f.x), f.y), f.z);
  }
  void main(){
    vec3 p = position;
    float n = noise(p * 2.1 + vec3(0.0, 0.0, uTime * 0.28));
    p += normal * (n - 0.5) * 0.13;
    vNormal = normalize(normalMatrix * normal);
    vec4 mv = modelViewMatrix * vec4(p, 1.0);
    vView = mv.xyz;
    gl_Position = projectionMatrix * mv;
  }
`;

const coreFragment = /* glsl */ `
  uniform float uTime;
  uniform vec3 uColorA;
  uniform vec3 uColorB;
  uniform vec3 uEdge;
  varying vec3 vNormal;
  varying vec3 vView;
  void main(){
    vec3 viewDir = normalize(-vView);
    float fres = pow(1.0 - max(dot(vNormal, viewDir), 0.0), 2.4);
    float band = 0.5 + 0.5 * sin(vView.y * 5.0 + uTime * 1.1);
    float veins = 0.5 + 0.5 * sin(vView.x * 9.0 - vView.z * 7.0 + uTime * 0.8);
    vec3 col = mix(uColorA, uColorB, band * 0.75);
    col += uEdge * fres * 1.5;
    col += uEdge * pow(veins, 6.0) * 0.35;
    gl_FragColor = vec4(col, 1.0);
  }
`;

const portalVertex = /* glsl */ `
  varying vec2 vUv;
  void main(){
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const portalFragment = /* glsl */ `
  uniform float uTime;
  uniform float uActive;
  uniform vec3 uColor;
  varying vec2 vUv;
  void main(){
    vec2 p = vUv - 0.5;
    float r = length(p) * 2.0;
    float a = atan(p.y, p.x);
    float swirl = 0.5 + 0.5 * sin(a * 5.0 + r * 9.0 - uTime * 2.2);
    float rings = 0.5 + 0.5 * sin(r * 18.0 - uTime * 3.0);
    float body = smoothstep(1.0, 0.15, r);
    vec3 col = mix(uColor * 0.18, uColor, swirl * 0.75 + rings * 0.25);
    col += uColor * pow(1.0 - r, 4.0) * 1.4;
    float alpha = body * (0.32 + 0.3 * uActive) + (0.25 + 0.4 * uActive) * pow(1.0 - r, 6.0);
    gl_FragColor = vec4(col * (1.0 + uActive * 0.9), alpha);
  }
`;

const particleVertex = /* glsl */ `
  attribute float aSize;
  attribute float aSeed;
  uniform float uTime;
  uniform float uScroll;
  uniform float uPixelRatio;
  varying float vFade;
  void main(){
    vec3 p = position;
    p.y += sin(uTime * 0.35 + aSeed * 6.2831) * 0.55;
    p.x += cos(uTime * 0.24 + aSeed * 4.0) * 0.45;
    p.z += uScroll * (2.5 + aSeed * 5.0);
    vec4 mv = modelViewMatrix * vec4(p, 1.0);
    gl_Position = projectionMatrix * mv;
    float dist = -mv.z;
    vFade = smoothstep(38.0, 6.0, dist) * (0.35 + 0.65 * aSeed);
    gl_PointSize = aSize * uPixelRatio * (26.0 / max(dist, 0.001));
  }
`;

const particleFragment = /* glsl */ `
  uniform vec3 uColor;
  varying float vFade;
  void main(){
    float d = length(gl_PointCoord - 0.5);
    if (d > 0.5) discard;
    float a = smoothstep(0.5, 0.0, d) * vFade;
    gl_FragColor = vec4(uColor, a);
  }
`;

function glowTexture() {
  const size = 128;
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;
  const g = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  g.addColorStop(0, "rgba(255,255,255,0.95)");
  g.addColorStop(0.3, "rgba(255,255,255,0.42)");
  g.addColorStop(1, "rgba(255,255,255,0)");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function initGenesis() {
  const wrap = document.querySelector<HTMLElement>("[data-stage-wrap]");
  const canvas = document.getElementById("genesis-canvas") as HTMLCanvasElement | null;
  if (!wrap || !canvas) return;
  const stage: HTMLElement = wrap;

  const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const small = window.matchMedia("(max-width: 820px)").matches;

  let renderer: THREE.WebGLRenderer;
  try {
    renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: !small,
      alpha: true,
      powerPreference: "high-performance",
    });
  } catch {
    canvas.style.display = "none";
    document.documentElement.classList.add("no-webgl");
    return;
  }

  const scene = new THREE.Scene();
  scene.fog = new THREE.FogExp2(0xefe7da, 0.045);
  const camera = new THREE.PerspectiveCamera(48, 1, 0.1, 120);

  const dprCap = small ? 1 : 1.75;
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, dprCap));
  renderer.setClearColor(0x000000, 0);

  // The downloaded Orrery uses PBR materials; light the model in this shared
  // scene while leaving the shader and unlit MYRIAD elements unchanged.
  const orreryFill = new THREE.HemisphereLight(0xffffff, 0x6f6559, 2.1);
  scene.add(orreryFill);
  const orreryKey = new THREE.DirectionalLight(0xffffff, 3.2);
  orreryKey.position.set(-3.5, 5.5, 6);
  scene.add(orreryKey);

  // ---------- core ----------
  const coreUniforms = {
    uTime: { value: 0 },
    uColorA: { value: new THREE.Color("#292b29") },
    uColorB: { value: new THREE.Color("#547a75") },
    uEdge: { value: new THREE.Color("#a8b5a0") },
  };
  const core = new THREE.Mesh(
    new THREE.IcosahedronGeometry(1.35, 5),
    new THREE.ShaderMaterial({
      vertexShader: coreVertex,
      fragmentShader: coreFragment,
      uniforms: coreUniforms,
    }),
  );
  scene.add(core);
  let orreryModel: THREE.Object3D | null = null;

  const coreShell = new THREE.Mesh(
    new THREE.IcosahedronGeometry(1.72, 1),
    new THREE.MeshBasicMaterial({
      color: 0x547a75,
      wireframe: true,
      transparent: true,
      opacity: 0.34,
    }),
  );
  scene.add(coreShell);

  // The local Orrery replaces the former third-party globe viewer while
  // sharing this page's existing WebGL context.
  const orreryLoader = new GLTFLoader();
  orreryLoader.load(`${import.meta.env.BASE_URL}models/orrery.glb`, (gltf) => {
    const model = gltf.scene;
    model.updateMatrixWorld(true);
    const bounds = new THREE.Box3().setFromObject(model);
    const center = bounds.getCenter(new THREE.Vector3());
    const size = bounds.getSize(new THREE.Vector3());
    const scale = 3.35 / Math.max(size.x, size.y, size.z);
    model.scale.setScalar(scale);
    model.position.copy(center).multiplyScalar(-scale);
    model.rotation.y = -0.18;
    scene.add(model);
    orreryModel = model;
    core.visible = false;
    coreShell.visible = false;
    renderer.render(scene, camera);
  });

  const halo = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: glowTexture(),
      color: 0xa8b5a0,
      transparent: true,
      depthWrite: false,
      opacity: 0.55,
    }),
  );
  halo.scale.setScalar(9);
  scene.add(halo);

  // ---------- orbital rings ----------
  const ringGroup = new THREE.Group();
  const ringGeo = new THREE.TorusGeometry(4.4, 0.008, 8, 220);
  for (let i = 0; i < 3; i++) {
    const ring = new THREE.Mesh(
      ringGeo,
      new THREE.MeshBasicMaterial({
        color: 0x547a75,
        transparent: true,
        opacity: 0.45,
      }),
    );
    ring.rotation.x = Math.PI / 2 + (i - 1) * 0.42;
    ring.rotation.y = (i - 1) * 0.3;
    ringGroup.add(ring);
  }
  scene.add(ringGroup);

  // ---------- portal system ----------
  const portals: Portal[] = [];
  const portalData = [
    { slug: "websites", label: "Websites", color: "#547A75" },
    { slug: "web-apps", label: "Web apps", color: "#292B29" },
    { slug: "3d-motion", label: "3D & motion", color: "#547A75" },
    { slug: "ai-tools", label: "AI tools", color: "#6F6559" },
    { slug: "brand", label: "Brand", color: "#292B29" },
    { slug: "products", label: "Products", color: "#547A75" },
  ];

  const discGeo = new THREE.CircleGeometry(1.15, 48);
  const torusGeo = new THREE.TorusGeometry(1.2, 0.018, 10, 96);

  portalData.forEach((data, i) => {
    const angle = (i / portalData.length) * Math.PI * 2 - Math.PI / 2;
    const radius = small ? 5.4 : 6.4;
    const group = new THREE.Group();
    group.position.set(Math.cos(angle) * radius, Math.sin(angle) * radius * 0.55, Math.sin(angle * 2) * 1.4);

    const color = new THREE.Color(data.color);
    const discUniforms = {
      uTime: { value: 0 },
      uActive: { value: 0 },
      uColor: { value: color },
    };
    const disc = new THREE.Mesh(
      discGeo,
      new THREE.ShaderMaterial({
        vertexShader: portalVertex,
        fragmentShader: portalFragment,
        uniforms: discUniforms,
        transparent: true,
        depthWrite: false,
        side: THREE.DoubleSide,
      }),
    );
    const ring = new THREE.Mesh(
      torusGeo,
      new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.7 }),
    );
    const glow = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: glowTexture(),
        color,
        transparent: true,
        depthWrite: false,
        opacity: 0.55,
      }),
    );
    glow.scale.setScalar(4.2);

    group.add(disc, ring, glow);
    group.rotation.z = angle + Math.PI / 2;
    group.userData.slug = data.slug;
    group.userData.label = data.label;
    scene.add(group);

    portals.push({
      group,
      slug: data.slug,
      label: data.label,
      ring,
      disc,
      glow,
      discUniforms,
      base: 0,
      baseY: group.position.y,
      baseX: group.position.x,
    });
  });

  // ---------- particles ----------
  const count = small ? 900 : 2800;
  const positions = new Float32Array(count * 3);
  const sizes = new Float32Array(count);
  const seeds = new Float32Array(count);
  for (let i = 0; i < count; i++) {
    const r = 4 + Math.random() * 20;
    const theta = Math.random() * Math.PI * 2;
    positions[i * 3] = Math.cos(theta) * r;
    positions[i * 3 + 1] = (Math.random() - 0.5) * 22;
    positions[i * 3 + 2] = Math.sin(theta) * r - 6;
    sizes[i] = 0.6 + Math.random() * 1.9;
    seeds[i] = Math.random();
  }
  const particleGeo = new THREE.BufferGeometry();
  particleGeo.setAttribute("position", new THREE.BufferAttribute(positions, 3));
  particleGeo.setAttribute("aSize", new THREE.BufferAttribute(sizes, 1));
  particleGeo.setAttribute("aSeed", new THREE.BufferAttribute(seeds, 1));
  const particleUniforms = {
    uTime: { value: 0 },
    uScroll: { value: 0 },
    uPixelRatio: { value: renderer.getPixelRatio() },
    uColor: { value: new THREE.Color("#6f6559") },
  };
  const particles = new THREE.Points(
    particleGeo,
    new THREE.ShaderMaterial({
      vertexShader: particleVertex,
      fragmentShader: particleFragment,
      uniforms: particleUniforms,
      transparent: true,
      depthWrite: false,
    }),
  );
  scene.add(particles);

  // ---------- layout / size ----------
  let width = 1;
  let height = 1;
  let lastW = 0;
  let lastH = 0;
  const resize = () => {
    width = stage.clientWidth || window.innerWidth;
    height = window.innerHeight;
    // A phone rotating keeps the same canvas size but a taller viewport:
    // only rebuild the renderer when the stage box itself changes.
    if (width === lastW && height === lastH) return;
    lastW = width;
    lastH = height;
    renderer.setSize(width, height, false);
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
    particleUniforms.uPixelRatio.value = renderer.getPixelRatio();
    render();
  };
  window.addEventListener("resize", resize);

  // ---------- DOM hooks ----------
  const copy = document.getElementById("hero-copy");
  const pills = Array.from(document.querySelectorAll<HTMLElement>("[data-chapter]"));
  const rail = document.querySelector<HTMLElement>("[data-progress]");
  const label = document.getElementById("portal-label");
  const labelText = document.getElementById("portal-label-text");

  let progress = 0;
  let hovered: Portal | null = null;
  const pointer = new THREE.Vector2(-10, -10);
  const raycaster = new THREE.Raycaster();

  const pick = () => {
    if (!portals.length) return null;
    raycaster.setFromCamera(pointer, camera);
    const hits = raycaster.intersectObjects(portals.map((p) => p.group), true);
    if (!hits.length) return null;
    let obj: THREE.Object3D | null = hits[0].object;
    while (obj && !obj.userData.slug) obj = obj.parent;
    const slug = obj?.userData.slug as string | undefined;
    return portals.find((p) => p.slug === slug) ?? null;
  };

  canvas.addEventListener("pointermove", (e) => {
    const r = canvas.getBoundingClientRect();
    pointer.x = ((e.clientX - r.left) / r.width) * 2 - 1;
    pointer.y = -((e.clientY - r.top) / r.height) * 2 + 1;
    const found = pick();
    if (found !== hovered) {
      hovered = found;
      canvas.style.cursor = found ? "pointer" : "default";
      if (label && labelText) {
        label.classList.toggle("on", !!found);
        if (found) {
          labelText.textContent = found.label;
          label.dataset.slug = found.slug;
        }
      }
    }
    if (hovered && label) {
      label.style.left = `${e.clientX - canvas.getBoundingClientRect().left}px`;
      label.style.top = `${e.clientY - canvas.getBoundingClientRect().top}px`;
    }
  });

  canvas.addEventListener("pointerleave", () => {
    hovered = null;
    canvas.style.cursor = "default";
    label?.classList.remove("on");
  });

  canvas.addEventListener("click", () => {
    if (hovered) window.location.href = `${import.meta.env.BASE_URL}ventures#${hovered.slug}`;
  });

  // ---------- render ----------
  const camPos = {
    x: [0, 0, 0] as [number, number, number],
    y: [1.1, 2.6, 0.1] as [number, number, number],
    z: [6.4, 15.4, 2.1] as [number, number, number],
  };
  const look = {
    x: [0, 0, 0] as [number, number, number],
    y: [0, 0.2, 0] as [number, number, number],
  };

  let time = 0;

  function render() {
    const p = progress;
    const u = seg(p, 0.02, 0.98);

    camera.position.set(
      key(camPos.x, u),
      key(camPos.y, u),
      key(camPos.z, u),
    );
    camera.lookAt(key(look.x, u), key(look.y, u), 0);
    camera.rotation.z = (u - 0.5) * 0.05;

    // core reacts: it opens on the descent and settles after
    const open = seg(u, 0.6, 0.95);
    core.scale.setScalar(1 + open * 0.35);
    coreShell.scale.setScalar(1 + open * 0.5);
    coreShell.rotation.y += 0.0015;
    coreShell.rotation.x += 0.0008;
    if (orreryModel && !reduce) orreryModel.rotation.y += 0.0012;
    halo.material.opacity = 0.55 + open * 0.45;
    halo.scale.setScalar(9 - open * 2.4);

    // portals appear with the universe chapter
    const portalFade = seg(u, 0.24, 0.52);
    portals.forEach((portal, i) => {
      portal.base += ((portal === hovered ? 1 : 0) - portal.base) * 0.09;
      portal.discUniforms.uActive.value = portal.base;
      portal.discUniforms.uTime.value = time;
      (portal.ring.material as THREE.MeshBasicMaterial).opacity =
        (0.3 + portal.base * 0.6) * portalFade;
      (portal.glow.material as THREE.SpriteMaterial).opacity =
        (0.28 + portal.base * 0.6) * portalFade;
      portal.group.scale.setScalar(0.78 + portalFade * 0.26 + portal.base * 0.18);
      portal.group.visible = portalFade > 0.01;
      portal.group.position.y =
        portal.baseY + Math.sin(time * 0.55 + i) * 0.18 * portalFade;
      portal.group.position.x = portal.baseX + Math.cos(time * 0.4 + i) * 0.12 * portalFade;
    });

    ringGroup.rotation.y = u * 1.1 + time * 0.015;
    ringGroup.rotation.x = 0.22 + u * 0.36;
    ringGroup.children.forEach((child) => {
      ((child as THREE.Mesh).material as THREE.MeshBasicMaterial).opacity =
        0.12 + portalFade * 0.34;
    });

    particleUniforms.uScroll.value = u * 1.4;
  }

  function updateUniforms(t: number) {
    coreUniforms.uTime.value = t;
    particleUniforms.uTime.value = t;
  }

  function syncDom() {
    const u = seg(progress, 0.02, 0.98);
    if (copy) {
      const fade = 1 - seg(u, 0.02, 0.3);
      copy.style.opacity = String(fade);
      copy.style.transform = `translateY(${-u * 60}px)`;
      copy.style.filter = `blur(${(1 - fade) * 4}px)`;
    }
    if (rail) rail.style.width = `${(progress * 100).toFixed(1)}%`;
    const activeIndex = u < 0.3 ? 0 : u < 0.62 ? 1 : 2;
    pills.forEach((pill, i) => pill.classList.toggle("on", i === activeIndex));
  }

  function scrollProgress() {
    const lenis = getLenis();
    const y = lenis ? lenis.scroll : window.scrollY;
    const max = stage.offsetHeight - window.innerHeight;
    if (max <= 0) return 0;
    return clamp((y - stage.offsetTop) / max, 0, 1);
  }

  let rafId = 0;
  let visible = true;
  const io = new IntersectionObserver((entries) => {
    visible = entries[0]?.isIntersecting ?? true;
  });
  io.observe(stage);

  document.addEventListener("visibilitychange", () => {
    visible = !document.hidden;
  });

  function loop() {
    rafId = requestAnimationFrame(loop);
    if (!visible) return;
    progress = scrollProgress();
    time += 1 / 60;
    updateUniforms(time);
    render();
    syncDom();
    renderer.render(scene, camera);
  }

  const staticFrame = () => {
    progress = scrollProgress();
    updateUniforms(2);
    render();
    syncDom();
    renderer.render(scene, camera);
  };

  resize();

  if (reduce || !("requestAnimationFrame" in window)) {
    window.addEventListener("scroll", staticFrame, { passive: true });
    staticFrame();
  } else {
    loop();
  }

  // fallback if WebGL context is lost
  canvas.addEventListener("webglcontextlost", (e) => {
    e.preventDefault();
    cancelAnimationFrame(rafId);
    document.documentElement.classList.add("no-webgl");
  });
}
