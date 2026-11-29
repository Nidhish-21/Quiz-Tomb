"use client";

import type { ReactNode } from "react";
import { motion, useReducedMotion, type Variants } from "framer-motion";
import { cn } from "@/lib/utils";

/**
 * Motion primitives shared by the landing page, the player arena and the host
 * room view.
 *
 * Every primitive honours `prefers-reduced-motion`: the reveal still happens
 * (content must never be invisible), but transforms and springs are dropped so
 * the change is a plain, instant fade.
 */

/** True when the visitor asked for reduced motion. */
export function useMotionEnabled(): boolean {
  return !useReducedMotion();
}

/** Signature easing used across the product (cubic-bezier(0.16, 1, 0.3, 1)). */
const EASE = [0.16, 1, 0.3, 1] as const;

export const fadeUpVariants: Variants = {
  hidden: { opacity: 0, y: 18 },
  visible: { opacity: 1, y: 0, transition: { duration: 0.5, ease: EASE } },
};

export const fadeUpReducedVariants: Variants = {
  hidden: { opacity: 0 },
  visible: { opacity: 1, transition: { duration: 0.001 } },
};

export interface FadeUpProps {
  children: ReactNode;
  className?: string;
  /** Seconds of delay before the reveal starts. */
  delay?: number;
  /** How much of the element must be visible before revealing (0–1). */
  amount?: number;
}

/** Scroll-triggered fade + rise. Reveals once, then stays put. */
export function FadeUp({ children, className, delay = 0, amount = 0.25 }: FadeUpProps) {
  const reduced = useReducedMotion();
  return (
    <motion.div
      className={className}
      initial="hidden"
      whileInView="visible"
      viewport={{ once: true, amount }}
      variants={reduced ? fadeUpReducedVariants : fadeUpVariants}
      transition={reduced ? undefined : { delay }}
    >
      {children}
    </motion.div>
  );
}

export interface StaggerGroupProps {
  children: ReactNode;
  className?: string;
  /** Seconds between each child reveal. */
  stagger?: number;
  delay?: number;
  amount?: number;
}

/** Container that reveals its `StaggerItem` children one after another. */
export function StaggerGroup({
  children,
  className,
  stagger = 0.09,
  delay = 0.04,
  amount = 0.2,
}: StaggerGroupProps) {
  const reduced = useReducedMotion();
  return (
    <motion.div
      className={className}
      initial="hidden"
      whileInView="visible"
      viewport={{ once: true, amount }}
      variants={{
        hidden: {},
        visible: {
          transition: {
            staggerChildren: reduced ? 0 : stagger,
            delayChildren: reduced ? 0 : delay,
          },
        },
      }}
    >
      {children}
    </motion.div>
  );
}

export interface StaggerItemProps {
  children: ReactNode;
  className?: string;
}

/** One row of a `StaggerGroup`. */
export function StaggerItem({ children, className }: StaggerItemProps) {
  const reduced = useReducedMotion();
  return (
    <motion.div
      className={className}
      variants={reduced ? fadeUpReducedVariants : fadeUpVariants}
    >
      {children}
    </motion.div>
  );
}

export interface SpringCardProps {
  children: ReactNode;
  className?: string;
  onClick?: () => void;
  /** Rendered as a button when true (keyboard + a11y friendly). */
  asButton?: boolean;
  disabled?: boolean;
  ariaLabel?: string;
  hoverLift?: boolean;
}

/**
 * Tactile card: a soft spring lift on hover and a press-down on tap.
 * Reduced motion removes both so the card stays perfectly still.
 */
export function SpringCard({
  children,
  className,
  onClick,
  asButton = false,
  disabled = false,
  ariaLabel,
  hoverLift = true,
}: SpringCardProps) {
  const reduced = useReducedMotion();
  const spring = { type: "spring" as const, stiffness: 420, damping: 28, mass: 0.6 };

  const shared = {
    className: cn("text-left", className),
    whileHover: reduced || disabled || !hoverLift ? undefined : { y: -3, scale: 1.012 },
    whileTap: reduced || disabled ? undefined : { scale: 0.975 },
    transition: spring,
  };

  if (asButton) {
    return (
      <motion.button
        type="button"
        onClick={onClick}
        disabled={disabled}
        aria-label={ariaLabel}
        {...shared}
      >
        {children}
      </motion.button>
    );
  }

  return (
    <motion.div onClick={onClick} {...shared}>
      {children}
    </motion.div>
  );
}