"use client";

import confetti from "canvas-confetti";
import { useReducedMotion } from "framer-motion";

const COLORS = ["#b6f36a", "#ff8a3d", "#eaf4ee", "#2b93b8"];

export interface CelebrateOptions {
  /** Horizontal origin of the burst (0–1, default 0.5 = center). */
  originX?: number;
  originY?: number;
  /** Base particle count per burst. */
  count?: number;
}

/**
 * Fire a confetti burst from the bottom of the viewport.
 *
 * Silently does nothing when the visitor prefers reduced motion — the podium
 * still rises, it just doesn't throw particles.
 */
export function fireCelebration({ originX = 0.5, originY = 0.85, count = 90 }: CelebrateOptions = {}): void {
  if (typeof window === "undefined") return;
  void confetti({
    particleCount: count,
    spread: 78,
    startVelocity: 46,
    decay: 0.92,
    gravity: 0.9,
    ticks: 220,
    colors: COLORS,
    origin: { x: originX, y: originY },
    disableForReducedMotion: true,
  });
}

/** Two side bursts — used for the final podium. */
export function firePodiumCelebration(): void {
  if (typeof window === "undefined") return;
  fireCelebration({ originX: 0.18, originY: 0.9, count: 70 });
  window.setTimeout(() => fireCelebration({ originX: 0.82, originY: 0.9, count: 70 }), 180);
}

/**
 * Hook form: returns a fire function that no-ops under `prefers-reduced-motion`
 * even if the canvas-confetti option is unavailable.
 */
export function useCelebration() {
  const reduced = useReducedMotion();
  return (options?: CelebrateOptions) => {
    if (reduced) return;
    fireCelebration(options);
  };
}