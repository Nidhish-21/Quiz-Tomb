"use client";

import { Check, X } from "lucide-react";
import { motion, useReducedMotion } from "framer-motion";
import { cn } from "@/lib/utils";

export type OptionState = "idle" | "chosen" | "correct" | "wrong" | "dim" | "disabled";

export interface OptionButtonProps {
  letter: string;
  text: string;
  state?: OptionState;
  disabled?: boolean;
  onClick?: () => void;
}

const STATE_CLASSES: Record<OptionState, string> = {
  idle:
    "border-mist-100/15 bg-arena-900/70 text-mist-100 hover:border-flux-400/60 hover:bg-arena-800/70",
  chosen: "border-saffron-500 bg-saffron-500/20 text-mist-100",
  correct: "border-flux-400 bg-flux-400/20 text-mist-100",
  wrong: "border-coral-500 bg-coral-500/20 text-mist-100",
  dim: "border-mist-100/10 bg-arena-900/40 text-mist-400/60",
  disabled: "border-mist-100/10 bg-arena-900/40 text-mist-400/50",
};

/**
 * Answer option as a tactile spring card: a quick press-down on tap (and a
 * gentle lift on hover for pointers). Reduced motion keeps it perfectly still.
 */
export function OptionButton({
  letter,
  text,
  state = "idle",
  disabled = false,
  onClick,
}: OptionButtonProps) {
  const reduced = useReducedMotion();
  const selected = state === "chosen" || state === "correct" || state === "wrong";
  const locked = disabled || state === "disabled";

  return (
    <motion.button
      type="button"
      role="radio"
      aria-checked={selected}
      disabled={locked}
      onClick={onClick}
      whileTap={reduced || locked ? undefined : { scale: 0.965 }}
      whileHover={reduced || locked ? undefined : { scale: 1.015 }}
      transition={{ type: "spring", stiffness: 480, damping: 24, mass: 0.5 }}
      className={cn(
        "relative flex min-h-14 w-full items-center gap-3 rounded-2xl border px-4 py-3 text-left",
        "transition-colors duration-150",
        STATE_CLASSES[state],
        locked ? "cursor-not-allowed" : "cursor-pointer",
        state === "wrong" && "animate-shake",
      )}
    >
      <span
        className={cn(
          "mono-code flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border text-sm font-semibold",
          state === "correct"
            ? "border-flux-400 text-flux-400"
            : state === "wrong"
              ? "border-coral-500 text-coral-500"
              : "border-mist-100/20 text-mist-400",
        )}
      >
        {state === "correct" ? <Check className="h-4 w-4" /> : state === "wrong" ? <X className="h-4 w-4" /> : letter}
      </span>
      <span className="text-base leading-snug">{text}</span>
    </motion.button>
  );
}