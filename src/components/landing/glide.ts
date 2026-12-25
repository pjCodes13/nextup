/** Eased page scrolling that the visitor can always interrupt. `held` keeps the story on its current scene meanwhile. */
export const story = { held: false };
let stop: (() => void) | null = null;

export function glide(top: () => number, ms: number, done?: () => void) {
  stop?.();
  const from = window.scrollY, t0 = performance.now();
  let raf = 0;
  const end = () => { cancelAnimationFrame(raf); stop = null; story.held = false; ["wheel", "touchstart", "keydown", "pointerdown"].forEach((n) => window.removeEventListener(n, end)); };
  stop = end;
  ["wheel", "touchstart", "keydown", "pointerdown"].forEach((n) => window.addEventListener(n, end, { passive: true }));
  const step = (now: number) => {
    const x = Math.min(1, Math.max(0, (now - t0) / ms)), e = x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;
    window.scrollTo({ top: from + (top() - from) * e, behavior: "instant" });
    if (x < 1) raf = requestAnimationFrame(step); else { end(); done?.(); }
  };
  raf = requestAnimationFrame(step);
}
