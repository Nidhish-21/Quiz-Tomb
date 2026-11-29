"use client";

import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { Radio, Users } from "lucide-react";
import { CATEGORY_LABELS, LIMITS } from "@/lib/constants";
import { initials } from "@/lib/utils";
import type { SportCategory } from "@/lib/types";
import type { PresenceMeta } from "@/lib/types";

export interface PlayerLobbyProps {
  quizTitle: string;
  category: SportCategory;
  displayName: string;
  participantCount: number;
  connected: boolean;
  /** Live presence roster, used for the join pills. */
  players?: PresenceMeta[];
}

export function PlayerLobby({
  quizTitle,
  category,
  displayName,
  participantCount,
  connected,
  players = [],
}: PlayerLobbyProps) {
  const reduced = useReducedMotion();
  const roster = players.filter((player) => player.role !== "host").slice(0, LIMITS.rosterPreview);

  return (
    <div className="surface w-full max-w-md p-6 text-center">
      <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-lime-400/15">
        <span className="animate-pulse-ring flex h-6 w-6 rounded-full bg-lime-400" />
      </div>

      <p className="mt-5 text-sm text-mist-400">{CATEGORY_LABELS[category]}</p>
      <h1 className="font-display mt-1 text-2xl font-semibold text-balance">{quizTitle}</h1>

      <p className="mt-4 text-lg text-mist-100">
        You&apos;re in, <span className="font-semibold text-lime-400">{displayName}</span>.
      </p>
      <p className="mt-1 text-sm text-mist-400">Waiting for the host to start.</p>

      <div className="mt-6 flex items-center justify-center gap-5 text-sm text-mist-400">
        <span className="inline-flex items-center gap-1.5">
          <Users className="h-4 w-4" />
          {participantCount} {participantCount === 1 ? "player" : "players"}
        </span>
        <span className="inline-flex items-center gap-1.5">
          <Radio className={connected ? "h-4 w-4 text-lime-400" : "h-4 w-4 text-mist-400"} />
          {connected ? "Connected" : "Connecting…"}
        </span>
      </div>

      {/* Join pills: every arrival springs in, departures fade out. */}
      {roster.length > 0 ? (
        <ul className="mt-6 flex flex-wrap items-center justify-center gap-2">
          <AnimatePresence initial={false}>
            {roster.map((player) => (
              <motion.li
                key={player.participantId ?? player.joinedAt}
                layout
                initial={reduced ? { opacity: 0 } : { opacity: 0, scale: 0.8, y: 6 }}
                animate={{ opacity: 1, scale: 1, y: 0 }}
                exit={reduced ? { opacity: 0 } : { opacity: 0, scale: 0.85 }}
                transition={
                  reduced
                    ? { duration: 0.001 }
                    : { type: "spring", stiffness: 420, damping: 26 }
                }
                className="inline-flex items-center gap-2 rounded-full border border-mist-100/10 bg-arena-950/50 py-1 pr-3 pl-1"
              >
                <span className="flex h-7 w-7 items-center justify-center rounded-full bg-lime-400/15 text-[0.65rem] font-semibold text-lime-400">
                  {initials(player.name ?? "?")}
                </span>
                <span className="max-w-28 truncate text-xs text-mist-100">{player.name ?? "Player"}</span>
              </motion.li>
            ))}
          </AnimatePresence>
        </ul>
      ) : null}
    </div>
  );
}