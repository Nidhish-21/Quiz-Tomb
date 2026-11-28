"use client";

import { cn } from "@/lib/utils";

export interface CountdownBarProps {
  remainingMs: number;
  totalMs: number;
}

export function CountdownBar({ remainingMs, totalMs }: CountdownBarProps) {
  const seconds = Math.ceil(remainingMs / 1000);
  const fraction = totalMs > 0 ? Math.max(0, Math.min(1, remainingMs / totalMs)) : 0;
  const color = seconds <= 5 ? "bg-coral-500" : seconds <= 10 ? "bg-saffron-500" : "bg-lime-400";

  return (
    <div className="relative">
      <div className="h-2 w-full overflow-hidden rounded-full bg-arena-950/80">
        <div
          className={cn("h-full rounded-full origin-left transition-[width] duration-100 ease-linear", color)}
          style={{ width: `${fraction * 100}%` }}
        />
      </div>
      <span
        aria-hidden
        className={cn(
          "mono-code absolute -top-1 right-0 text-xs font-semibold tabular-nums",
          seconds <= 5 ? "text-coral-500" : seconds <= 10 ? "text-saffron-500" : "text-lime-400",
        )}
      >
        {seconds}s
      </span>
    </div>
  );
}