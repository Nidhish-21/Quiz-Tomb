"use client";

import { useEffect } from "react";
import Lenis from "lenis";

/**
 * Mounts a Lenis smooth-scroll instance on the document.
 *
 * - Honours `prefers-reduced-motion`: exits early so the browser's native
 *   scroll behaviour is untouched for visitors who asked for reduced motion.
 * - `autoRaf: true` drives Lenis's own requestAnimationFrame loop so scroll
 *   momentum is smooth and independent of React render cycles.
 * - Destroys the instance on unmount so it never outlives the page.
 */
export default function SmoothScrollProvider({ children }: { children: React.ReactNode }) {
  useEffect(() => {
    if (typeof window === "undefined") return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

    const lenis = new Lenis({
      autoRaf: true,
      duration: 1.15,
      smoothWheel: true,
      wheelMultiplier: 1,
      touchMultiplier: 1.5,
    });

    return () => {
      lenis.destroy();
    };
  }, []);

  return <>{children}</>;
}
