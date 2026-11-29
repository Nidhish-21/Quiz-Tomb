"use client";

import { motion, useReducedMotion } from "framer-motion";
import { ArrowUpRight } from "lucide-react";
import { cn, formatScore } from "@/lib/utils";
import type { LeaderboardEntry } from "@/lib/types";

export interface LiveLeaderboardProps {
  leaderboard: LeaderboardEntry[];
  /** Name of the biggest mover vs. the previous board, if known. */
  moverName?: string | null;
}

export function LiveLeaderboard({ leaderboard, moverName }: LiveLeaderboardProps) {
  const reduced = useReducedMotion();
  if (leaderboard.length === 0) return null;

  const topScore = Math.max(1, ...leaderboard.map((entry) => entry.score));

  return (
    <div className="surface rounded-card p-5">
      <h3 className="inline-flex items-center gap-2 text-sm font-semibold text-mist-100">
        <span className="text-lime-400">★</span> Leaderboard
      </h3>
      <ol className="mt-4 space-y-1.5">
        {leaderboard.map((entry) => {
          const isMover = moverName !== null && moverName !== undefined && entry.name === moverName;
          return (
            <motion.li
              // Keyed by name (not rank) so rows physically swap places.
              key={entry.name}
              layout={!reduced}
              transition={
                reduced
                  ? { duration: 0.001 }
                  : { type: "spring", stiffness: 340, damping: 28 }
              }
              className={cn(
                "relative flex items-center justify-between overflow-hidden rounded-xl px-3 py-2 text-sm",
                isMover ? "bg-saffron-500/15 text-saffron-500" : "bg-arena-950/40 text-mist-400",
              )}
            >
              <motion.span
                aria-hidden
                className={cn(
                  "absolute inset-y-0 left-0 rounded-xl",
                  isMover ? "bg-saffron-500/15" : "bg-mist-100/5",
                )}
                initial={false}
                animate={{ width: `${(entry.score / topScore) * 100}%` }}
                transition={reduced ? { duration: 0.001 } : { duration: 0.45, ease: [0.16, 1, 0.3, 1] }}
              />
              <span className="relative flex items-center gap-2.5">
                <span className="mono-code w-5 text-right font-semibold">{entry.rank}</span>
                <span className="text-mist-100">{entry.name}</span>
                {isMover ? <ArrowUpRight className="h-3.5 w-3.5" /> : null}
              </span>
              <span className="relative flex items-center gap-3">
                <span className="text-xs text-mist-400/80">{formatScore(entry.correctCount)}✓</span>
                <span className="font-semibold text-mist-100">{formatScore(entry.score)}</span>
              </span>
            </motion.li>
          );
        })}
      </ol>
    </div>
  );
}