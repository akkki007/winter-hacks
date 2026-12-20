import { type CSSProperties, type RefObject, useEffect } from "react";

/**
 * Fade sections up as they scroll into view.
 *
 * Nothing is hidden until this runs, so the server markup is complete and a
 * reader with reduced motion never sees anything move. Whatever is already on
 * screen when it runs is marked shown first, so the first screen never blinks.
 */
export function useReveal(root: RefObject<HTMLElement | null>) {
  useEffect(() => {
    const host = root.current;
    if (!host || typeof IntersectionObserver === "undefined") return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

    const items = Array.from(host.querySelectorAll<HTMLElement>("[data-reveal]"));
    const fold = window.innerHeight * 0.94;
    // Already on screen: shown as is, without replaying an entrance.
    for (const item of items) {
      if (item.getBoundingClientRect().top < fold) item.dataset.shown = "now";
    }
    host.dataset.motion = "on";

    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (!entry.isIntersecting) continue;
          (entry.target as HTMLElement).dataset.shown = "yes";
          observer.unobserve(entry.target);
        }
      },
      { rootMargin: "0px 0px -8% 0px", threshold: 0.08 },
    );
    for (const item of items) {
      if (!item.dataset.shown) observer.observe(item);
    }
    return () => observer.disconnect();
  }, [root]);
}

/** Stagger siblings that reveal together. */
export function order(index: number): CSSProperties {
  return { "--order": index } as CSSProperties;
}
