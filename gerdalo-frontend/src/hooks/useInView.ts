"use client";

import { useEffect, useRef, useState } from "react";

/**
 * Tracks whether an element is in view. Uses IntersectionObserver when JS is available.
 * Defaults to true so content is visible without JS (crawlers and no-JS users).
 * Respects prefers-reduced-motion: when set, content stays visible (no hide-before-animate).
 *
 * When `once` is true, `inView` stays true after the first intersection
 * so scroll back up does NOT re-trigger entrance animations.
 */
export function useInView(threshold = 0.08, once = false) {
  // Keep SSR and first client render deterministic to avoid hydration mismatches.
  const [inView, setInView] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const prefersReducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (prefersReducedMotion) {
      setInView(true);
      return;
    }

    const el = ref.current;
    if (!el) return;

    const obs = new IntersectionObserver(([e]) => {
      if (once) {
        setInView((prev) => prev || e.isIntersecting);
      } else {
        setInView(e.isIntersecting);
      }
    }, { threshold, rootMargin: "0px 0px -40px 0px" });
    obs.observe(el);
    return () => obs.disconnect();
  }, [threshold, once]);

  return { ref, inView };
}
