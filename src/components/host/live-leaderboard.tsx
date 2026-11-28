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

  return (
    <div className="surface rounded-card p-5">
      <h3 className="inline-flex items-center gap-2 text-sm font-semibold text-mist-100">
        <span className="text-lime-400">★</span> Leaderboard
      </h3>
      <ol className="mt-4 space-y-1.5">
        {leaderboard.map((entry) => (
          <motion.li
            key={entry.rank}
            layout
            transition={{ duration: reduced ? 0 : 0.25 }}
            className={cn(
              "flex items-center justify-between rounded-xl px-3 py-2 text-sm",
              moverName && entry.name === moverName
                ? "bg-saffron-500/15 text-saffron-500"
                : "bg-arena-950/40 text-mist-400",
            )}
          >
            <span className="flex items-center gap-2.5">
              <span className="mono-code w-5 text-right font-semibold">{entry.rank}</span>
              <span className="text-mist-100">{entry.name}</span>
              {moverName && entry.name === moverName ? (
                <ArrowUpRight className="h-3.5 w-3.5" />
              ) : null}
            </span>
            <span className="flex items-center gap-3">
              <span className="text-xs text-mist-400/80">{formatScore(entry.correctCount)}✓</span>
              <span className="font-semibold text-mist-100">{formatScore(entry.score)}</span>
            </span>
          </motion.li>
        ))}
      </ol>
    </div>
  );
}