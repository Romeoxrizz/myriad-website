/**
 * Starts every visual effect that is present on the current page.
 * Each effect is loaded with a dynamic import only when its element exists and
 * the device can use it, so a page never downloads code it cannot run.
 */

const FINE = "(hover: hover) and (pointer: fine)";
const REDUCE = "(prefers-reduced-motion: reduce)";

export function initEffects() {
  const reduce = window.matchMedia(REDUCE).matches;
  const fine = window.matchMedia(FINE).matches;

  // ---- lightning cursor (desktop pointers only) ----
  if (fine && !reduce) {
    void import("./effects/cursor").then((m) => m.initLightningCursor());
  }

  // ---- Framer text rotator (home hero) ----
  if (!reduce) {
    document.querySelectorAll<HTMLElement>("[data-text-rotator]").forEach((el) => {
      let words: string[] = [];
      try {
        const parsed: unknown = JSON.parse(el.dataset.words ?? "[]");
        if (Array.isArray(parsed)) words = parsed.map(String).filter(Boolean);
      } catch {
        return;
      }
      const effect = el.dataset.effect as
        | "blur"
        | "fade"
        | "mask"
        | "slide"
        | "zoom"
        | "flip"
        | "drop"
        | "wave"
        | "typewriter"
        | "scramble"
        | undefined;
      const isTextEffect = effect === "typewriter" || effect === "scramble";
      if (words.length < 2 && !isTextEffect) return;
      const hold = Number(el.dataset.hold);
      const stagger = Number(el.dataset.stagger);
      const options = {
        words,
        ...(effect ? { effect } : {}),
        ...(hold > 0 ? { hold } : {}),
        ...(stagger > 0 ? { stagger } : {}),
        ...(el.dataset.loop === "false" ? { loop: false } : {}),
      };
      void import("./effects/text-rotator").then((m) => m.initTextRotator(el, options));
    });
  }

  // ---- WebGL MYRIAD wordmark ----
  const wordmarks = Array.from(document.querySelectorAll<HTMLElement>("[data-wordmark]"));
  if (wordmarks.length) {
    if (reduce) {
      wordmarks.forEach((el) => el.classList.add("wm-static"));
    } else {
      void import("./effects/wordmark").then((m) => wordmarks.forEach((el) => m.initWordmark(el)));
    }
  }

  // ---- plush tile (contact page and the visual stages) ----
  const plush = Array.from(document.querySelectorAll<HTMLElement>("[data-plush]"));
  if (plush.length && !reduce) {
    void import("./effects/plush").then((m) => {
      const start = (el: HTMLElement) => {
        if (el.dataset.plushStarted) return;
        el.dataset.plushStarted = "1";
        const brand = el.dataset.brand === "logo" ? "logo" : "glyph";
        const scale = Number(el.dataset.scale);
        const options: Parameters<typeof m.initPlushTile>[1] = {
          ...(brand === "logo" && el.dataset.logoSrc ? { brand, logoSrc: el.dataset.logoSrc } : {}),
          ...(el.dataset.logoColor ? { logoColor: el.dataset.logoColor } : {}),
          ...(el.dataset.fur ? { furColor: el.dataset.fur } : {}),
          ...(el.dataset.bg ? { background: el.dataset.bg } : {}),
          ...(scale > 0 ? { scale } : {}),
          ...(el.dataset.transparent === "true" ? { transparent: true } : {}),
          ...(el.dataset.shape === "circle" ? { shape: "circle" as const } : {}),
        };
        m.initPlushTile(el, options);
      };
      lazyStart(plush, start);
    });
  }

  // ---- particle mark (Visuals hero) ----
  const marks = Array.from(document.querySelectorAll<HTMLElement>("[data-particle-mark]"));
  if (marks.length) {
    if (reduce) marks.forEach((el) => el.classList.add("is-static"));
    else void import("./effects/particle-mark").then((m) => marks.forEach((el) => m.initParticleMark(el)));
  }

  // ---- A Windy Day point cloud (Visuals page) ----
  const windies = Array.from(document.querySelectorAll<HTMLElement>("[data-windy]"));
  if (windies.length) {
    if (reduce) windies.forEach((el) => el.classList.add("is-static"));
    else {
      void import("./effects/windy").then((m) => {
        lazyStart(windies, (el) => {
          if (el.dataset.windyStarted) return;
          el.dataset.windyStarted = "1";
          m.initWindy(el);
        });
      });
    }
  }

  // ---- particle orb (founder tile) ----
  const orbs = Array.from(document.querySelectorAll<HTMLElement>("[data-orb]"));
  if (orbs.length) {
    void import("./effects/orb").then((m) => orbs.forEach((el) => m.initParticleOrb(el)));
  }

  // ---- Paperline poster (blog) ----
  const papers = Array.from(document.querySelectorAll<HTMLElement>("[data-paper]"));
  if (papers.length) {
    void import("./effects/paper").then((m) => papers.forEach((el) => m.initPaperline(el)));
  }

  // ---- goo buttons ([data-venom] stages and every .btn) ----
  const venomSlots = Array.from(document.querySelectorAll<HTMLElement>("[data-venom]"));
  if (reduce) {
    // No goo animation for reduced motion: swap the stage for a plain button.
    venomSlots.forEach((el) => {
      const a = document.createElement("a");
      const label = el.dataset.label ?? "Start a project";
      a.className = "btn btn-primary";
      a.href = el.dataset.href ?? `${import.meta.env.BASE_URL}custom`;
      a.textContent = label;
      a.title = el.title || label;
      a.setAttribute("aria-label", label);
      el.replaceWith(a);
    });
  } else if (fine) {
    // Secondary (.btn-ghost) buttons keep their flat outline style: the goo
    // layer is for primary and hero buttons and each one costs a WebGL context,
    // which the home page needs for the 3D stage, plush tile and particle mark.
    const buttons = Array.from(document.querySelectorAll<HTMLElement>("a.btn, button.btn")).filter(
      (el) =>
        !el.classList.contains("btn-ghost") &&
        !el.classList.contains("fv-fallback") &&
        !el.closest("[data-framer-venom]"),
    );
    if (venomSlots.length || buttons.length) {
      void import("./effects/venom").then((venom) => {
        venomSlots.forEach((el) => {
          const shape = el.dataset.shape === "circle" ? "circle" : "pill";
          const height = Number(el.dataset.height);
          venom.initVenomButton(el, { shape, height: height > 0 ? height : undefined });
        });
        buttons.forEach((el) => venomifyOne(el, venom.initVenomButton));
      });
    }
  }

  // ---- Framer Venom Button (3D hand + goo tendrils, home contact CTA) ----
  if (fine && !reduce) {
    const hosts = Array.from(document.querySelectorAll<HTMLElement>("[data-framer-venom]"));
    if (hosts.length) {
      void import("./effects/framer-venom").then((m) => hosts.forEach((el) => m.initFramerVenom(el)));
    }
  }
}

/**
 * Starts heavier WebGL pieces only when they approach the viewport, so a page
 * with several stages never builds them all at once.
 */
function lazyStart(elements: HTMLElement[], start: (el: HTMLElement) => void) {
  if (!("IntersectionObserver" in window)) {
    elements.forEach(start);
    return;
  }
  const io = new IntersectionObserver(
    (entries) => {
      entries.forEach((entry) => {
        if (!entry.isIntersecting) return;
        io.unobserve(entry.target);
        start(entry.target as HTMLElement);
      });
    },
    { rootMargin: "260px 0px" },
  );
  elements.forEach((el) => io.observe(el));
}

type VenomInit = (el: HTMLElement, options?: { label?: string; href?: string; height?: number; shape?: "pill" | "circle"; submit?: boolean; target?: string }) => void;

/**
 * Gives one button added after load (the form's "Email us directly" link) the
 * gooey pill. Idempotent; touch and reduced motion are a no-op.
 */
export async function venomifyButton(el: HTMLElement): Promise<boolean> {
  if (el.classList.contains("fv-fallback")) return false;
  if (!window.matchMedia(FINE).matches) return false;
  if (window.matchMedia(REDUCE).matches) return false;
  if (el.dataset.venomified) return false;
  const venom = await import("./effects/venom");
  if (el.dataset.venomified || !el.isConnected) return false;
  venomifyOne(el, venom.initVenomButton);
  return true;
}

function venomifyOne(el: HTMLElement, initVenomButton: VenomInit) {
  const label = (el.textContent ?? "").replace(/\s+/g, " ").trim();
  const w = el.offsetWidth;
  const h = el.offsetHeight;
  // Hidden elements (the closed mobile menu) measure 0. Fall back to the
  // rendered mobile-cta size so the stage is built at the right size and
  // refits via ResizeObserver when the menu opens.
  const mw = w || (el.classList.contains("mobile-cta") ? 170 : 0);
  const mh = h || (el.classList.contains("mobile-cta") ? 46 : 0);
  if (!label || !mw || !mh) return;

  const isHeader = !!el.closest(".site-header");
  const isSubmit = el instanceof HTMLButtonElement && el.type === "submit";
  const href = el instanceof HTMLAnchorElement ? el.getAttribute("href") ?? "" : "";
  if (!isSubmit && !href) return;
  const target = el instanceof HTMLAnchorElement ? el.getAttribute("target") ?? undefined : undefined;

  // Inside the sticky header the stage must stay within the 72px bar, so it
  // gets a small bleed and is clipped instead of spilling over the page.
  // Everywhere else the stage gets a generous bleed so the goo has room to
  // stretch instead of being cut at the slot edge, like the round hero button.
  const padX = isHeader ? 12 : 48;
  const padY = isHeader ? 6 : 34;

  // Keep the original margin (e.g. margin-top:28px) so spacing does not move:
  // the slot takes it, and the negative bleed margin cancels the pad visually.
  const margin = window.getComputedStyle(el).margin;

  const slot = document.createElement("div");
  slot.className = isHeader ? "venom-slot venom-inline venom-clip" : "venom-slot venom-inline";
  slot.style.width = `${mw + padX * 2}px`;
  slot.style.height = `${mh + padY * 2 + 24}px`;
  slot.title = el.title || label;
  slot.style.margin = margin;
  slot.style.marginTop = `calc(${marginTopOf(margin)} - ${padY}px)`;
  slot.style.marginBottom = `calc(${marginBottomOf(margin)} - ${padY}px)`;
  slot.style.marginLeft = `calc(${marginLeftOf(margin)} - ${padX}px)`;
  slot.style.marginRight = `calc(${marginRightOf(margin)} - ${padX}px)`;
  el.dataset.venomified = "1";
  slot.dataset.venomified = "1";
  slot.dataset.venomify = "1";
  el.replaceWith(slot);
  initVenomButton(slot, {
    label,
    href: href || `${import.meta.env.BASE_URL}custom`,
    height: mh,
    submit: isSubmit,
    target: target === "_blank" ? "_blank" : undefined,
  });
}

function marginTopOf(margin: string): string {
  const p = margin.split(/\s+/).filter(Boolean);
  return p[0] ?? "0px";
}
function marginBottomOf(margin: string): string {
  const p = margin.split(/\s+/).filter(Boolean);
  return p.length >= 3 ? p[2] : (p[0] ?? "0px");
}
function marginLeftOf(margin: string): string {
  const p = margin.split(/\s+/).filter(Boolean);
  return p.length === 4 ? p[3] : p.length >= 2 ? p[1] : (p[0] ?? "0px");
}
function marginRightOf(margin: string): string {
  return marginLeftOf(margin);
}
