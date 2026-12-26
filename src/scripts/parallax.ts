/**
 * Scroll-linked parallax for large home-page blocks.
 *
 * Uses the standalone `translate` property (not `transform`) so it never
 * fights the scroll-reveal transform, and so the two can compose freely.
 * Disabled under prefers-reduced-motion.
 */
export function initParallax() {
  const items = Array.from(document.querySelectorAll<HTMLElement>("[data-parallax]"));
  if (!items.length) return;
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

  const maxOffset = 110;
  let ticking = false;

  const update = () => {
    ticking = false;
    const vh = window.innerHeight;

    for (const el of items) {
      const speed = Number.parseFloat(el.dataset.speed ?? "0.1");
      if (!Number.isFinite(speed) || speed === 0) {
        el.style.translate = "none";
        continue;
      }

      const rect = el.getBoundingClientRect();
      const center = rect.top + rect.height / 2;
      const offset = (vh / 2 - center) * speed;
      const clamped = Math.max(-maxOffset, Math.min(maxOffset, offset));
      el.style.translate = `0 ${clamped.toFixed(1)}px`;
    }
  };

  const onScrollOrResize = () => {
    if (ticking) return;
    ticking = true;
    requestAnimationFrame(update);
  };

  update();
  window.addEventListener("scroll", onScrollOrResize, { passive: true });
  window.addEventListener("resize", onScrollOrResize, { passive: true });

  // Respect an OS-level motion preference change without a reload.
  const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
  const onMotionChange = (e: MediaQueryListEvent) => {
    if (e.matches) items.forEach((el) => (el.style.translate = "none"));
    else update();
  };
  motion.addEventListener("change", onMotionChange);

  // Fonts can shift box heights after the first pass.
  if (document.fonts?.ready) {
    document.fonts.ready.then(update).catch(() => {});
  }
}