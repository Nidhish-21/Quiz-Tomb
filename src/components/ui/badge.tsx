import * as React from "react";
import { cn } from "@/lib/utils";

const tones = {
  lime: "border-lime-400/40 bg-lime-400/15 text-lime-400",
  saffron: "border-saffron-500/40 bg-saffron-500/15 text-saffron-500",
  coral: "border-coral-500/40 bg-coral-500/15 text-coral-500",
  neutral: "border-mist-100/20 bg-mist-100/10 text-mist-400",
} as const;

export type BadgeTone = keyof typeof tones;

export interface BadgeProps extends React.HTMLAttributes<HTMLSpanElement> {
  tone?: BadgeTone;
  dot?: boolean;
  size?: "sm" | "md";
}

export function Badge({
  className,
  tone = "neutral",
  dot = false,
  size = "sm",
  children,
  ...props
}: BadgeProps) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full border font-medium whitespace-nowrap",
        tones[tone],
        size === "sm" ? "px-2.5 py-0.5 text-[0.7rem]" : "px-3 py-1 text-xs",
        className,
      )}
      {...props}
    >
      {dot ? <span aria-hidden className="h-1.5 w-1.5 rounded-full bg-current" /> : null}
      {children}
    </span>
  );
}

export interface ProgressProps {
  value: number;
  max?: number;
  className?: string;
  barClassName?: string;
  label?: string;
}

export function Progress({ value, max = 100, className, barClassName, label }: ProgressProps) {
  const pct = max <= 0 ? 0 : Math.min(100, Math.max(0, (value / max) * 100));
  return (
    <div
      className={cn("h-2 w-full overflow-hidden rounded-full bg-arena-950/80", className)}
      role="progressbar"
      aria-valuenow={Math.round(pct)}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-label={label}
    >
      <div
        className={cn("h-full rounded-full bg-lime-400 transition-[width] duration-500", barClassName)}
        style={{ width: `${pct}%` }}
      />
    </div>
  );
}