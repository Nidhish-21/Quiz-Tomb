"use client";

import { useEffect } from "react";
import { motion, useReducedMotion } from "framer-motion";
import { Medal, RotateCcw } from "lucide-react";
import { firePodiumCelebration } from "@/components/motion/confetti";
import { cn, formatScore, ordinal } from "@/lib/utils";
import type { LeaderboardEntry } from "@/lib/types";

export interface FinalPodiumProps {
  podium: LeaderboardEntry[];
  leaderboard: LeaderboardEntry[];
  me: { displayName: string; score: number; rank: number } | null;
  onPlayAgain: () => void;
}

const MEDALS = ["text-[#fbbf24]", "text-[#cbd5e1]", "text-[#d99a5b]"];

export function FinalPodium({ podium, leaderboard, me, onPlayAgain }: FinalPodiumProps) {
  const reduced = useReducedMotion();
  const order = [podium[1], podium[0], podium[2]];
  const heights = ["h-28", "h-36", "h-20"];

  // Canvas confetti on the final podium (reduced-motion safe).
  useEffect(() => {
    firePodiumCelebration();
  }, []);

  return (
    <div className="relative overflow-hidden py-6">
      {/* CSS confetti (reduced-motion safe) */}
      <div aria-hidden className="pointer-events-none absolute inset-0 overflow-hidden">
        {Array.from({ length: 18 }).map((_, index) => (
          <span
            key={index}
            className="confetti-piece"
            style={{
              left: `${(index * 97) % 100}%`,
              background: index % 3 === 0 ? "#fbbf24" : index % 3 === 1 ? "#cbd5e1" : "#f8fafc",
              animationDelay: `${(index % 6) * 0.35}s`,
            }}
          />
        ))}
      </div>

      <div className="relative text-center">
        <p className="mono-code text-sm tracking-[0.3em] text-flux-400/80">FINAL PODIUM</p>
        <h2 className="font-display mt-2 text-3xl">Great game!</h2>

        <div className="mt-8 flex items-end justify-center gap-3 sm:gap-5">
          {order.map((entry, position) => {
            const place = position === 1 ? 1 : position === 0 ? 2 : 3;
            return (
              <motion.div
                key={place}
                initial={reduced ? false : { opacity: 0, y: 14 }}
                animate={{ opacity: 1, y: 0 }}
                transition={
                  reduced
                    ? { duration: 0.001 }
                    : { delay: 0.08 * position, type: "spring", stiffness: 320, damping: 24 }
                }
                className="flex w-24 flex-col items-center sm:w-28"
              >
                <Medal className={cn("h-6 w-6", MEDALS[place - 1])} />
                <span className="mono-code mt-1 text-lg font-bold">{entry ? ordinal(place) : "—"}</span>
                <p className="mt-1 line-clamp-1 max-w-full text-sm font-medium text-mist-100">
                  {entry?.name ?? "—"}
                </p>
                <p className="text-xs text-mist-400">{entry ? formatScore(entry.score) : "0"}</p>
                <motion.div
                  className={cn(
                    "mt-2 w-full rounded-t-xl border border-mist-100/15",
                    place === 1 ? "bg-flux-400/25" : "bg-arena-800/70",
                    heights[position],
                  )}
                  initial={reduced ? false : { scaleY: 0 }}
                  animate={{ scaleY: 1 }}
                  transition={
                    reduced
                      ? { duration: 0.001 }
                      : { delay: 0.12 + 0.09 * position, type: "spring", stiffness: 260, damping: 22 }
                  }
                  style={{ transformOrigin: "bottom" }}
                />
              </motion.div>
            );
          })}
        </div>

        {me ? (
          <p className="mt-6 text-sm text-mist-400">
            You finished <span className="font-semibold text-mist-100">{ordinal(me.rank)}</span> with{" "}
            <span className="font-semibold text-flux-400">{formatScore(me.score)}</span> points.
          </p>
        ) : null}

        {leaderboard.length > 3 ? (
          <div className="mx-auto mt-6 max-w-md text-left">
            <h3 className="text-xs tracking-[0.18em] text-mist-400 uppercase">Final standings</h3>
            <ol className="mt-3 space-y-1.5">
              {leaderboard.map((entry, index) => (
                <motion.li
                  key={entry.name}
                  layout={!reduced}
                  initial={reduced ? false : { opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={
                    reduced
                      ? { duration: 0.001 }
                      : { delay: 0.05 * index, type: "spring", stiffness: 380, damping: 30 }
                  }
                  className={cn(
                    "flex items-center justify-between rounded-xl px-3 py-2 text-sm",
                    me && entry.name === me.displayName ? "bg-flux-400/10 text-flux-400" : "text-mist-400",
                  )}
                >
                  <span className="flex items-center gap-2">
                    <span className="mono-code w-6 text-right">{entry.rank}</span>
                    {entry.name}
                  </span>
                  <span className="font-semibold">{formatScore(entry.score)}</span>
                </motion.li>
              ))}
            </ol>
          </div>
        ) : null}

        <button
          type="button"
          onClick={onPlayAgain}
          className="btn-sheen mt-8 inline-flex h-12 items-center gap-2 rounded-full bg-gradient-flux px-6 text-sm font-semibold text-white shadow-glow-flux"
        >
          <RotateCcw className="h-4 w-4" />
          Play again
        </button>
      </div>
    </div>
  );
}