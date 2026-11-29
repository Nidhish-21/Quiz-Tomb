"use client";

import type { ReactNode } from "react";
import Link from "next/link";
import {
  engageHeroEnergy,
  releaseHeroEnergy,
} from "@/components/tesseract/hero-energy";
import { cn } from "@/lib/utils";

/* ------------------------------------------------------------------ */
/* Hero foreground interactivity.                                       */
/*                                                                    */
/* The Tesseract runs an interaction pulse whenever a primary CTA or  */
/* the sample-quiz card takes the pointer or the keyboard focus. The  */
/* handlers write to the render-free energy channel (see             */
/* components/tesseract/hero-energy.ts), never to React state, so a  */
/* hover never re-renders the hero.                                  */
/* ------------------------------------------------------------------ */

const pulseProps = {
  onPointerEnter: engageHeroEnergy,
  onPointerLeave: releaseHeroEnergy,
  onFocus: engageHeroEnergy,
  onBlur: releaseHeroEnergy,
};

export type HeroCtaVariant = "primary" | "secondary";

export interface HeroCtaProps {
  href: string;
  variant?: HeroCtaVariant;
  children: ReactNode;
  className?: string;
}

/** Primary / secondary hero CTA that pulses the field behind it. */
export function HeroCta({ href, variant = "primary", children, className }: HeroCtaProps) {
  return (
    <Link
      href={href}
      {...pulseProps}
      className={cn(
        "inline-flex h-13 items-center gap-2 rounded-full px-7 text-base font-semibold",
        "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-flux-400",
        variant === "primary"
          ? "btn-sheen bg-gradient-flux text-white shadow-glow-flux hover:brightness-[1.08]"
          : "border border-mist-100/25 text-mist-100 transition-colors hover:border-flux-400 hover:text-flux-400",
        className,
      )}
    >
      {children}
    </Link>
  );
}

/**
 * Any hoverable hero region that should pulse the field. Wraps its children in
 * a plain element with pointer-events auto, so the hero layout can keep
 * `pointer-events: none` and still have working foreground controls.
 */
export function PulseSurface({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <div {...pulseProps} className={cn("pointer-events-auto", className)}>
      {children}
    </div>
  );
}