"use client";

import type { ReactNode } from "react";
import { motion, useReducedMotion, type Variants } from "framer-motion";

/** Signature easing used across the product (cubic-bezier(0.16, 1, 0.3, 1)). */
const EASE = [0.16, 1, 0.3, 1] as const;

const scrollRevealVariants: Variants = {
  hidden: { opacity: 0, y: 24 },
  visible: { opacity: 1, y: 0, transition: { duration: 0.6, ease: EASE } },
};

const scrollRevealReducedVariants: Variants = {
  hidden: { opacity: 0 },
  visible: { opacity: 1, transition: { duration: 0.001 } },
};

export interface ScrollRevealProps {
  children: ReactNode;
  className?: string;
  /** Seconds of delay before the reveal starts. */
  delay?: number;
  /** How much of the element must be visible before revealing (0–1). */
  amount?: number;
}

/**
 * Scroll-triggered fade + rise. Reveals once (`viewport.once`) when 15% of the
 * element enters the viewport, then stays put. Honours `prefers-reduced-motion`
 * so the content still appears (instant fade) without any transform.
 */
export function ScrollReveal({
  children,
  className,
  delay = 0,
  amount = 0.15,
}: ScrollRevealProps) {
  const reduced = useReducedMotion();
  return (
    <motion.div
      className={className}
      initial="hidden"
      whileInView="visible"
      viewport={{ once: true, amount }}
      variants={reduced ? scrollRevealReducedVariants : scrollRevealVariants}
      transition={reduced ? undefined : { delay }}
    >
      {children}
    </motion.div>
  );
}
