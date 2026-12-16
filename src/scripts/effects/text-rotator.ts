/**
 * Vanilla port of the Framer "Animated Text Rotator" (AnimatedTextRotator_vf).
 * Source module: AnimatedTextRotator-vf-JL9C8s@OhyYXRLeYqpLezkQp1Qg
 *
 * Keeps the same options and timing: words, effect, direction, distance,
 * scaleFrom, flipAxis, blur, ease, bounce, duration, exitDuration, stagger,
 * order, hold, loop, pauseOnHover, caret, splitBy. The React / framer-motion
 * wrapper is replaced by the Web Animations API, so no framework is loaded.
 */

export type RotatorEffect =
  | "blur"
  | "fade"
  | "mask"
  | "slide"
  | "zoom"
  | "flip"
  | "drop"
  | "wave"
  | "typewriter"
  | "scramble";

type Direction = "up" | "down" | "left" | "right";
type Order = "start" | "end" | "center" | "random";
type SplitBy = "auto" | "character" | "word";
type Ease = "easeOut" | "easeInOut" | "easeIn" | "linear" | "backOut" | "spring";

export type RotatorOptions = {
  words: string[];
  effect?: RotatorEffect;
  direction?: Direction;
  distance?: number;
  scaleFrom?: number;
  flipAxis?: "x" | "y";
  blur?: number;
  ease?: Ease;
  bounce?: number;
  duration?: number;
  exitDuration?: number;
  stagger?: number;
  order?: Order;
  hold?: number;
  caret?: boolean;
  splitBy?: SplitBy;
  loop?: boolean;
  pauseOnHover?: boolean;
};

const ARABIC_SCRIPT = /[\u0600-\u06FF\u0750-\u077F\u08A0-\u08FF\uFB50-\uFDFF\uFE70-\uFEFF]/;
const POOLS = {
  lower: "abcdefghijklmnopqrstuvwxyz",
  upper: "ABCDEFGHIJKLMNOPQRSTUVWXYZ",
  digits: "0123456789",
  arabic: "ابتثجحخدذرزسشصضطظعغفقكلمنهوي",
  devanagari: "अआइईउऊएओकखगघचछजझटठडढणतथदधनपफबभमयरलवशषसह",
};
const DIR: Record<Direction, [number, number]> = {
  up: [0, 1],
  down: [0, -1],
  left: [1, 0],
  right: [-1, 0],
};
const EASE: Record<string, string> = {
  easeOut: "cubic-bezier(0.16, 1, 0.3, 1)",
  easeInOut: "cubic-bezier(0.65, 0, 0.35, 1)",
  easeIn: "cubic-bezier(0.55, 0, 1, 0.45)",
  linear: "linear",
  backOut: "cubic-bezier(0.34, 1.56, 0.64, 1)",
};

function springEase(bounce: number): string {
  return `cubic-bezier(0.2, ${1 + bounce}, 0.3, 1)`;
}

function split(text: string, by: SplitBy): string[] {
  const mode = by === "auto" ? (ARABIC_SCRIPT.test(text) ? "word" : "character") : by;
  if (mode === "word") return text.split(/(\s+)/).filter(Boolean);
  const Seg = Intl.Segmenter;
  if (Seg) {
    return Array.from(new Seg(undefined, { granularity: "grapheme" }).segment(text), (s) => s.segment);
  }
  return Array.from(text);
}

function getRanks(n: number, order: Order, seed: number): number[] {
  const idx = Array.from({ length: n }, (_, i) => i);
  if (order === "start") return idx;
  if (order === "end") return idx.map((i) => n - 1 - i);
  if (order === "center") {
    const c = (n - 1) / 2;
    return idx.map((i) => Math.abs(i - c));
  }
  let s = seed + 7;
  const rnd = () => {
    s = (s * 16807) % 2147483647;
    return s / 2147483647;
  };
  const shuffled = [...idx];
  for (let i = n - 1; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1));
    [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
  }
  const rank = new Array<number>(n);
  shuffled.forEach((original, position) => (rank[original] = position));
  return rank;
}

const pick = (s: string | string[]): string =>
  Array.isArray(s) ? s[Math.floor(Math.random() * s.length)] : s.charAt(Math.floor(Math.random() * s.length));

function randomLike(ch: string, extra: string[]): string {
  if (!ch || !ch.trim()) return ch;
  if (/[,.!?;:،؛؟\-–—'"“”]/.test(ch)) return ch;
  if (/[A-Z]/.test(ch)) return pick(POOLS.upper);
  if (/[a-z]/.test(ch)) return pick(POOLS.lower);
  if (/[0-9]/.test(ch)) return pick(POOLS.digits);
  if (ARABIC_SCRIPT.test(ch)) return pick(POOLS.arabic);
  if (/[\u0900-\u097F]/.test(ch)) return pick(POOLS.devanagari);
  return extra.length ? pick(extra) : ch;
}

/** One frame of the visual state: position, scale, turn, opacity and blur. */
type Visual = {
  opacity?: number;
  blur?: number;
  x?: string;
  y?: string;
  scale?: number;
  rotate?: number;
  rotateX?: number;
  rotateY?: number;
};

function frameOf(v: Visual): Keyframe {
  return {
    opacity: v.opacity ?? 1,
    filter: `blur(${v.blur ?? 0}px)`,
    transform:
      `translate(${v.x ?? "0em"}, ${v.y ?? "0em"}) ` +
      `scale(${v.scale ?? 1}) rotate(${v.rotate ?? 0}deg) ` +
      `rotateX(${v.rotateX ?? 0}deg) rotateY(${v.rotateY ?? 0}deg)`,
  };
}

const DEFAULTS: Required<Omit<RotatorOptions, "words">> = {
  effect: "blur",
  direction: "up",
  distance: 0.6,
  scaleFrom: 0.6,
  flipAxis: "x",
  blur: 8,
  ease: "easeOut",
  bounce: 0.45,
  duration: 0.45,
  exitDuration: 0.35,
  stagger: 0.06,
  order: "start",
  hold: 1.6,
  caret: true,
  splitBy: "auto",
  loop: true,
  pauseOnHover: false,
};

export function initTextRotator(host: HTMLElement, custom: Partial<RotatorOptions> = {}) {
  const opts = { ...DEFAULTS, ...custom };
  const words = (opts.words ?? []).map((w) => String(w)).filter(Boolean);
  if (!words.length) return;

  const eff = opts.effect;
  const isText = eff === "typewriter" || eff === "scramble";
  // A single word can still type in once (typewriter / scramble); the piece
  // effects need at least two words to rotate between.
  if (words.length === 1 && !isText) return;
  const cont = true; // exitStyle: "continue" (Framer default)

  // ---- DOM shell ----------------------------------------------------------
  const sr = document.createElement("span");
  sr.className = "tr-sr";
  sr.setAttribute("aria-live", "polite");
  sr.textContent = words[0];

  const view = document.createElement("span");
  view.className = "tr-view";
  view.setAttribute("aria-hidden", "true");

  host.textContent = "";
  host.classList.add("tr-root");
  host.append(sr, view);
  host.dataset.trReady = "1";

  // ---- timers and pause state --------------------------------------------
  type Timer = { id: number; resolve: (ok: boolean) => void };
  const timers = new Set<Timer>();
  let destroyed = false;
  let runId = 0;
  let hovered = false;
  let inView = true;

  function sleep(ms: number): Promise<boolean> {
    return new Promise((resolve) => {
      if (destroyed) {
        resolve(false);
        return;
      }
      const t: Timer = {
        id: window.setTimeout(() => {
          timers.delete(t);
          resolve(true);
        }, ms),
        resolve,
      };
      timers.add(t);
    });
  }
  function cancelTimers() {
    timers.forEach((t) => {
      window.clearTimeout(t.id);
      t.resolve(false);
    });
    timers.clear();
  }
  async function waitRunnable(): Promise<boolean> {
    while (!destroyed && (hovered || !inView || document.hidden)) {
      if (!(await sleep(120))) return false;
    }
    return !destroyed;
  }

  // ---- text effects: typewriter and scramble ------------------------------
  const textEl = document.createElement("span");
  textEl.className = "tr-text";
  let caretEl: HTMLElement | null = null;

  async function runTypewriter() {
    view.append(textEl);
    if (opts.caret) {
      caretEl = document.createElement("span");
      caretEl.className = "tr-caret";
      view.append(caretEl);
    }
    let i = 0;
    while (!destroyed) {
      if (!(await waitRunnable())) return;
      const w = words[i % words.length];
      sr.textContent = w;
      const target = split(w, "character");
      // Follow the clock, not a fixed count of timer ticks: on a page with a
      // heavy 3D scene the browser can delay timers, and a per-character sleep
      // would stretch the line to many seconds. Each tick reveals all letters
      // that are due by now, so the typing keeps its speed.
      const step = Math.max(0.015, opts.stagger);
      const t0 = performance.now();
      let k = 0;
      while (k < target.length) {
        if (destroyed) return;
        k = Math.min(target.length, Math.floor((performance.now() - t0) / 1000 / step) + 1);
        textEl.textContent = target.slice(0, k).join("");
        if (k >= target.length) break;
        if (!(await sleep(step * 1000))) return;
      }
      if (!opts.loop && i % words.length === words.length - 1) {
        // One-shot typing ends with a still line: drop the blinking cursor.
        caretEl?.remove();
        caretEl = null;
        return;
      }
      if (!(await sleep(opts.hold * 1000))) return;
      const td = performance.now();
      let m = target.length - 1;
      while (m >= 0) {
        if (destroyed) return;
        m = Math.max(-1, target.length - 1 - Math.floor((performance.now() - td) / 1000 / step));
        textEl.textContent = target.slice(0, m + 1).join("");
        if (m < 0) break;
        if (!(await sleep(step * 500))) return;
      }
      if (!(await sleep(150))) return;
      i++;
    }
  }

  async function runScramble() {
    view.append(textEl);
    const extra = Array.from(new Set(split(words.join(""), "character"))).filter((c) => c.trim());
    let i = 0;
    let prev = "";
    while (!destroyed) {
      if (!(await waitRunnable())) return;
      const w = words[i % words.length];
      sr.textContent = w;
      const target = split(w, "character");
      const old = split(prev, "character");
      const total = Math.max(target.length, old.length);
      const rk = getRanks(total, opts.order, i);
      const t0 = performance.now();
      let out = "";
      while (!destroyed) {
        const el = (performance.now() - t0) / 1000;
        let done = true;
        out = "";
        for (let j = 0; j < total; j++) {
          const start = rk[j] * opts.stagger * 0.4;
          const settle = opts.duration * 0.5 + rk[j] * opts.stagger;
          if (el >= settle) {
            out += target[j] ?? "";
          } else {
            done = false;
            const shownBefore = el < start ? (old[j] ?? "") : randomLike(target[j] ?? old[j] ?? "a", extra);
            out += shownBefore;
          }
        }
        textEl.textContent = out;
        if (done) break;
        if (!(await sleep(40))) return;
      }
      prev = w;
      if (!opts.loop && i % words.length === words.length - 1) return;
      if (!(await sleep(opts.hold * 1000))) return;
      i++;
    }
  }

  // ---- piece effects: blur, fade, mask, slide, zoom, flip, drop, wave ----
  const blurPx = eff === "blur" && !isText ? opts.blur : 0;
  const fadesOpacity = eff !== "mask";
  const hiddenBase: Visual = {};
  if (fadesOpacity) hiddenBase.opacity = 0;
  if (blurPx > 0) hiddenBase.blur = blurPx;
  const shownBase: Visual = {};
  if (fadesOpacity) shownBase.opacity = 1;
  if (blurPx > 0) shownBase.blur = 0;

  let enterFrom: Visual = {};
  let exitTo: Visual = {};
  let rest: Visual = {};

  switch (eff) {
    case "slide":
    case "mask": {
      const [sx, sy] = DIR[opts.direction];
      const unit = eff === "mask" ? "%" : "em";
      const mag = eff === "mask" ? 110 : opts.distance;
      const at = (k: number): Visual => ({
        ...(sx ? { x: `${sx * mag * k}${unit}` } : {}),
        ...(sy ? { y: `${sy * mag * k}${unit}` } : {}),
      });
      enterFrom = at(1);
      exitTo = at(cont ? -1 : 1);
      rest = {
        ...(sx ? { x: `0${unit}` } : {}),
        ...(sy ? { y: `0${unit}` } : {}),
      };
      break;
    }
    case "zoom":
      enterFrom = { scale: opts.scaleFrom };
      exitTo = { scale: cont ? 1 + (1 - opts.scaleFrom) : opts.scaleFrom };
      rest = { scale: 1 };
      break;
    case "flip": {
      const key = opts.flipAxis === "x" ? "rotateX" : "rotateY";
      enterFrom = { [key]: 90 };
      exitTo = { [key]: cont ? -90 : 90 };
      rest = { [key]: 0 };
      break;
    }
    case "drop":
      enterFrom = { y: `${-opts.distance}em` };
      exitTo = { y: `${cont ? opts.distance : -opts.distance}em` };
      rest = { y: "0em" };
      break;
    default:
      break;
  }

  const springOK = (opts.ease === "spring" || eff === "drop") && eff !== "wave";
  const easeName: Ease = eff === "drop" ? "spring" : opts.ease;
  const enterEase = springOK ? springEase(opts.bounce) : (EASE[easeName] ?? EASE.easeOut);
  const exitEaseName: Ease =
    easeName === "easeOut" || easeName === "backOut" || easeName === "spring"
      ? "easeIn"
      : easeName === "easeIn"
        ? "easeOut"
        : easeName;
  const exitEase = EASE[exitEaseName] ?? EASE.easeIn;

  type WordNode = { el: HTMLElement; ranks: number[] };
  let current: WordNode | null = null;

  function animatePiece(inner: HTMLElement, i: number, ranks: number[], entering: boolean) {
    const delay = (entering ? ranks[i] * opts.stagger : ranks[i] * opts.stagger * 0.6) * 1000;
    const dur = (entering ? opts.duration : opts.exitDuration) * 1000;
    const easing = entering ? enterEase : exitEase;

    if (eff === "wave") {
      const d = opts.distance;
      const frames: Keyframe[] = entering
        ? [
            {
              ...frameOf({ ...hiddenBase, y: `${d}em`, rotate: 8, opacity: 0 }),
              offset: 0,
              easing: enterEase,
            },
            {
              ...frameOf({ ...shownBase, y: `${-0.5 * d}em`, rotate: -4, opacity: 1 }),
              offset: 0.55,
            },
            { ...frameOf({ ...shownBase, y: "0em", rotate: 0, opacity: 1 }), offset: 1 },
          ]
        : [
            { ...frameOf({ ...shownBase, y: "0em", rotate: 0, opacity: 1 }), offset: 0, easing: exitEase },
            { ...frameOf({ ...shownBase, y: `${-0.5 * d}em`, rotate: -4, opacity: 0.5 }), offset: 0.45 },
            { ...frameOf({ ...hiddenBase, y: `${d}em`, rotate: 8, opacity: 0 }), offset: 1 },
          ];
      inner.animate(frames, { duration: dur, delay, fill: "both" });
      return;
    }

    if (eff === "flip") inner.style.transformStyle = "preserve-3d";
    const fromV = entering ? { ...hiddenBase, ...enterFrom } : { ...shownBase, ...rest };
    const toV = entering ? { ...shownBase, ...rest } : { ...hiddenBase, ...exitTo };
    inner.animate([frameOf(fromV), frameOf(toV)], { duration: dur, delay, easing, fill: "both" });
  }

  function buildWord(word: string, ranks: number[], entering: boolean): WordNode {
    const el = document.createElement("span");
    el.className = "tr-word";
    el.dir = ARABIC_SCRIPT.test(word) || /[\u0590-\u08FF]/.test(word) ? "rtl" : "ltr";
    const pieces = split(word, opts.splitBy);
    pieces.forEach((piece, i) => {
      const inner = document.createElement("span");
      inner.className = "tr-piece";
      inner.textContent = piece;
      let node: HTMLElement = inner;
      if (eff === "mask") {
        const mask = document.createElement("span");
        mask.className = "tr-mask";
        mask.appendChild(inner);
        node = mask;
      }
      el.appendChild(node);
      animatePiece(inner, i, ranks, entering);
    });
    return { el, ranks };
  }

  async function runPieces() {
    let i = 0;
    while (!destroyed) {
      if (!(await waitRunnable())) return;
      const word = words[i % words.length];
      const ranks = getRanks(split(word, opts.splitBy).length, opts.order, i);
      const maxRank = Math.max(0, ...ranks);
      const enterTotal = maxRank * opts.stagger + opts.duration + (springOK ? 0.3 : 0);

      const node = buildWord(word, ranks, true);
      current = node;
      view.append(node.el);
      sr.textContent = word;

      if (!(await sleep((enterTotal + opts.hold) * 1000))) return;
      if (destroyed) return;

      i++;
      if (!opts.loop && i >= words.length) return;

      // exit: same staggered timings as the Framer component
      const pieces = Array.from(node.el.querySelectorAll<HTMLElement>(".tr-piece"));
      pieces.forEach((inner, idx) => animatePiece(inner, idx, ranks, false));
      const exitMs = (maxRank * opts.stagger * 0.6 + opts.exitDuration) * 1000;
      if (!(await sleep(exitMs))) return;
      if (destroyed) return;
      node.el.remove();
      current = null;
    }
  }

  // ---- start --------------------------------------------------------------
  if (opts.pauseOnHover) {
    host.addEventListener("mouseenter", () => (hovered = true));
    host.addEventListener("mouseleave", () => (hovered = false));
  }

  let io: IntersectionObserver | null = null;
  if ("IntersectionObserver" in window) {
    io = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          inView = entry.isIntersecting;
        });
      },
      { threshold: 0.2 },
    );
    io.observe(host);
  }

  const onPageHide = () => destroy();
  window.addEventListener("pagehide", onPageHide);

  function destroy() {
    if (destroyed) return;
    destroyed = true;
    runId++;
    cancelTimers();
    io?.disconnect();
    window.removeEventListener("pagehide", onPageHide);
    void current;
  }

  if (isText) {
    if (eff === "typewriter") void runTypewriter();
    else void runScramble();
  } else {
    void runPieces();
  }

  return { destroy, runId };
}
