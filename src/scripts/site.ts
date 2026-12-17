import type Lenis from "lenis";

let lenis: Lenis | null = null;

export function getLenis() {
  return lenis;
}

const reduceMotion = () =>
  window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/** Smooth scrolling plus the small interaction layer used on every page. */
export function initSite() {
  if (window.location.hash === "#search-title") {
    requestAnimationFrame(() => {
      document.getElementById("site-search-input")?.focus({ preventScroll: true });
    });
  }

  // ---- smooth scroll (desktop pointer only; phones keep native scroll) ----
  const finePointer = window.matchMedia("(hover: hover) and (pointer: fine)").matches;
  if (!reduceMotion() && finePointer) {
    // Loaded on demand: phones and reduced-motion keep native scroll and never
    // download the smooth-scroll library.
    void import("lenis").then(({ default: LenisCtor }) => {
      const smooth = new LenisCtor({ lerp: 0.09, wheelMultiplier: 0.95, smoothWheel: true });
      lenis = smooth;
      // exposed so the 3D stage and in-page tools can share one scroll source
      (window as unknown as { myriadLenis?: Lenis }).myriadLenis = smooth;
      const raf = (time: number) => {
        smooth.raf(time);
        requestAnimationFrame(raf);
      };
      requestAnimationFrame(raf);

      // in-page anchors keep working with Lenis
      document.querySelectorAll<HTMLAnchorElement>('a[href^="#"]').forEach((a) => {
        a.addEventListener("click", (e) => {
          const id = a.getAttribute("href");
          if (!id || id === "#") return;
          const target = document.querySelector(id);
          if (!target) return;
          e.preventDefault();
          smooth.scrollTo(target as HTMLElement, { offset: -80 });
        });
      });
    });
  }

  // ---- header state ----
  const header = document.getElementById("site-header");
  const onScroll = () => {
    header?.classList.toggle("scrolled", window.scrollY > 12);
  };
  onScroll();
  window.addEventListener("scroll", onScroll, { passive: true });

  // ---- mobile menu ----
  const toggle = document.getElementById("menu-toggle");
  const menu = document.getElementById("mobile-menu");
  let trap: ((e: KeyboardEvent) => void) | null = null;

  const focusable = () =>
    menu
      ? Array.from(menu.querySelectorAll<HTMLElement>('a, button:not([disabled])')).filter(
          (el) => el.offsetParent !== null,
        )
      : [];

  // Scroll lock while the menu is open. A fixed body keeps the sticky header
  // in place (body overflow: hidden breaks position: sticky and lets the
  // header scroll away on a page that was already scrolled).
  let lockedY = 0;
  const lockScroll = () => {
    lockedY = window.scrollY;
    const b = document.body.style;
    b.position = "fixed";
    b.top = `-${lockedY}px`;
    b.left = "0";
    b.right = "0";
    b.width = "100%";
    lenis?.stop();
  };
  const unlockScroll = () => {
    const b = document.body.style;
    b.position = "";
    b.top = "";
    b.left = "";
    b.right = "";
    b.width = "";
    window.scrollTo({ top: lockedY, left: 0, behavior: "instant" });
    lenis?.resize?.();
    lenis?.start();
    lenis?.scrollTo(lockedY, { immediate: true });
  };

  const closeMenu = () => {
    if (!menu || !toggle || menu.hidden) return;
    if (trap) {
      document.removeEventListener("keydown", trap);
      trap = null;
    }
    menu.hidden = true;
    toggle.setAttribute("aria-expanded", "false");
    toggle.setAttribute("aria-label", "Open menu");
    unlockScroll();
    toggle.focus({ preventScroll: true });
  };

  const openMenu = () => {
    if (!menu || !toggle || !menu.hidden) return;
    menu.hidden = false;
    toggle.setAttribute("aria-expanded", "true");
    toggle.setAttribute("aria-label", "Close menu");
    lockScroll();
    const items = focusable();
    (items[0] ?? menu).focus({ preventScroll: true });

    trap = (e) => {
      if (e.key === "Escape") {
        e.preventDefault();
        closeMenu();
        return;
      }
      if (e.key !== "Tab") return;
      const list = focusable();
      if (!list.length) return;
      const first = list[0];
      const last = list[list.length - 1];
      const active = document.activeElement;
      if (e.shiftKey) {
        if (active === first || !menu.contains(active)) {
          e.preventDefault();
          last.focus();
        }
      } else if (active === last || !menu.contains(active)) {
        e.preventDefault();
        first.focus();
      }
    };
    document.addEventListener("keydown", trap);
  };

  toggle?.addEventListener("click", () => (menu?.hidden ? openMenu() : closeMenu()));
  menu?.querySelectorAll("a").forEach((a) => a.addEventListener("click", closeMenu));
  window.addEventListener("resize", () => {
    // matches the 1040px mobile-menu breakpoint in Header.astro: above it the
    // hamburger is hidden and the desktop nav takes over
    if (window.innerWidth > 1040) closeMenu();
  });

  // ---- reveal on scroll ----
  const reveals = document.querySelectorAll<HTMLElement>("[data-reveal]");
  if (reveals.length) {
    if (!("IntersectionObserver" in window) || reduceMotion()) {
      reveals.forEach((el) => el.classList.add("in"));
    } else {
      const io = new IntersectionObserver(
        (entries) => {
          entries.forEach((entry) => {
            if (entry.isIntersecting) {
              entry.target.classList.add("in");
              io.unobserve(entry.target);
            }
          });
        },
        { rootMargin: "0px 0px -12% 0px", threshold: 0.08 },
      );
      reveals.forEach((el) => io.observe(el));
    }
  }

  // ---- pointer light on panels + card tilt (desktop only) ----
  if (window.matchMedia("(hover: hover) and (pointer: fine)").matches && !reduceMotion()) {
    document.querySelectorAll<HTMLElement>(".panel").forEach((panel) => {
      panel.addEventListener("pointermove", (e) => {
        const r = panel.getBoundingClientRect();
        panel.style.setProperty("--mx", `${((e.clientX - r.left) / r.width) * 100}%`);
        panel.style.setProperty("--my", `${((e.clientY - r.top) / r.height) * 100}%`);
      });
    });

    document.querySelectorAll<HTMLElement>("[data-tilt]").forEach((card) => {
      const max = 7;
      card.addEventListener("pointermove", (e) => {
        const r = card.getBoundingClientRect();
        const x = (e.clientX - r.left) / r.width - 0.5;
        const y = (e.clientY - r.top) / r.height - 0.5;
        card.style.transform = `perspective(900px) rotateY(${x * max}deg) rotateX(${-y * max}deg) translateZ(0)`;
      });
      card.addEventListener("pointerleave", () => {
        card.style.transform = "";
      });
    });

    // ---- magnetic buttons ----
    document.querySelectorAll<HTMLElement>(".btn").forEach((btn) => {
      btn.addEventListener("pointermove", (e) => {
        const r = btn.getBoundingClientRect();
        const x = (e.clientX - r.left - r.width / 2) / (r.width / 2);
        const y = (e.clientY - r.top - r.height / 2) / (r.height / 2);
        btn.style.transform = `translate(${x * 4}px, ${y * 3}px)`;
      });
      btn.addEventListener("pointerleave", () => {
        btn.style.transform = "";
      });
    });
  }

  // ---- search / filter widgets ([data-filter-root]: home + ventures "Search what we do") ----
  document.querySelectorAll<HTMLElement>("[data-filter-root]").forEach((root) => {
    const input = root.querySelector<HTMLInputElement>("[data-filter-input]");
    const empty = root.querySelector<HTMLElement>("[data-filter-empty]");
    const items = Array.from(root.querySelectorAll<HTMLElement>("[data-filter-item]"));
    const chips = Array.from(root.querySelectorAll<HTMLButtonElement>("[data-filter-chip]"));
    let activeChip = "all";

    const apply = () => {
      const q = (input?.value ?? "").trim().toLowerCase();
      // Match every word in any order ("local agent" finds "Local AI agents").
      const tokens = q.split(/\s+/).filter(Boolean);
      let shown = 0;
      items.forEach((item) => {
        const text = (item.dataset.filterText ?? item.textContent ?? "").toLowerCase();
        const status = item.dataset.filterItem ?? "";
        const matchText = tokens.length === 0 || tokens.every((token) => text.includes(token));
        const matchChip = activeChip === "all" || status === activeChip;
        const show = matchText && matchChip;
        item.hidden = !show;
        if (show) shown++;
      });
      if (empty) empty.hidden = shown !== 0;
    };

    input?.addEventListener("input", apply);
    chips.forEach((chip) => {
      chip.addEventListener("click", () => {
        activeChip = chip.dataset.filterChip ?? "all";
        chips.forEach((c) => {
          c.classList.toggle("on", c === chip);
          c.setAttribute("aria-pressed", String(c === chip));
        });
        apply();
      });
    });
    root.querySelector("[data-filter-reset]")?.addEventListener("click", () => {
      if (input) input.value = "";
      activeChip = "all";
      chips.forEach((c) => {
        const on = c.dataset.filterChip === "all";
        c.classList.toggle("on", on);
        c.setAttribute("aria-pressed", String(on));
      });
      apply();
    });
    apply();
  });
}
