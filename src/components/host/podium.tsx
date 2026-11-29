"use client";

import { useEffect } from "react";
import { motion, useReducedMotion } from "framer-motion";
import { Medal } from "lucide-react";
import { firePodiumCelebration } from "@/components/motion/confetti";
import { Button } from "@/components/ui/button";
import { cn, formatScore } from "@/lib/utils";
import type { LeaderboardEntry } from "@/lib/types";

export interface PodiumProps {
  podium: LeaderboardEntry[];
  leaderboard: LeaderboardEntry[];
  totalQuestions: number;
  participantCount: number;
  busy: boolean;
  onClose: () => void;
}

const MEDAL_CLASSES = ["text-saffron-500", "text-mist-100", "text-[#e0884a]"];
const HEIGHTS = ["h-28", "h-36", "h-20"];

export function Podium({ podium, leaderboard, totalQuestions, participantCount, busy, onClose }: PodiumProps) {
  const reduced = useReducedMotion();
  const order = [podium[1], podium[0], podium[2]];

  // Canvas confetti when the podium appears (reduced-motion safe).
  useEffect(() => {
    firePodiumCelebration();
  }, []);

  return (
    <div className="surface-raised relative overflow-hidden rounded-card p-6 text-center">
      <div aria-hidden className="pointer-events-none absolute inset-0 overflow-hidden">
        {Array.from({ length: 24 }).map((_, index) => (
          <span
            key={index}
            className="confetti-piece"
            style={{
              left: `${(index * 89) % 100}%`,
              background: index % 3 === 0 ? "#b6f36a" : index % 3 === 1 ? "#ff8a3d" : "#eaf4ee",
              animationDelay: `${(index % 6) * 0.3}s`,
            }}
          />
        ))}
      </div>

      <div className="relative">
        <p className="mono-code text-sm tracking-[0.3em] text-lime-400/80">FINAL PODIUM</p>
        <p className="mt-2 text-sm text-mist-400">
          {participantCount} {participantCount === 1 ? "player" : "players"} · {totalQuestions} questions
        </p>

        <div className="mt-8 flex items-end justify-center gap-3 sm:gap-5">
          {order.map((entry, position) => {
            const place = position === 1 ? 1 : position === 0 ? 2 : 3;
            return (
              <motion.div
                key={place}
                initial={reduced ? false : { opacity: 0, y: 16 }}
                animate={{ opacity: 1, y: 0 }}
                transition={
                  reduced
                    ? { duration: 0.001 }
                    : { delay: 0.08 * position, type: "spring", stiffness: 300, damping: 24 }
                }
                className="flex w-24 flex-col items-center sm:w-28"
              >
                <Medal className={cn("h-6 w-6", MEDAL_CLASSES[place - 1])} />
                <span className="mono-code mt-1 text-lg font-bold text-mist-100">{place}</span>
                <p className="mt-1 line-clamp-1 max-w-full text-sm font-medium text-mist-100">
                  {entry?.name ?? "—"}
                </p>
                <p className="font-display text-lg text-lime-400">{entry ? formatScore(entry.score) : "0"}</p>
                <motion.div
                  className={cn(
                    "mt-2 w-full rounded-t-xl",
                    place === 1 ? "bg-lime-400/30" : "bg-arena-800/70",
                    HEIGHTS[position],
                  )}
                  initial={reduced ? false : { scaleY: 0 }}
                  animate={{ scaleY: 1 }}
                  transition={
                    reduced
                      ? { duration: 0.001 }
                      : { delay: 0.14 + 0.09 * position, type: "spring", stiffness: 260, damping: 22 }
                  }
                  style={{ transformOrigin: "bottom" }}
                />
              </motion.div>
            );
          })}
        </div>

        {leaderboard.length > 3 ? (
          <div className="mx-auto mt-6 max-w-md text-left">
            <h3 className="text-xs tracking-[0.18em] text-mist-400 uppercase">Full standings</h3>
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
                      : { delay: 0.04 * index, type: "spring", stiffness: 360, damping: 30 }
                  }
                  className="flex items-center justify-between rounded-xl bg-arena-950/40 px-3 py-2 text-sm"
                >
                  <span className="mono-code w-6 text-right text-mist-400">{entry.rank}</span>
                  <span className="flex-1 px-3 text-mist-100">{entry.name}</span>
                  <span className="font-semibold text-mist-100">{formatScore(entry.score)}</span>
                </motion.li>
              ))}
            </ol>
          </div>
        ) : null}

        <Button variant="secondary" size="lg" onClick={onClose} loading={busy} className="mt-8">
          Close room
        </Button>
      </div>
    </div>
  );
}