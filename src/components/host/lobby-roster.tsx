"use client";

import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { Users } from "lucide-react";
import { initials } from "@/lib/utils";
import { LIMITS } from "@/lib/constants";
import type { PresenceMeta } from "@/lib/types";

export interface LobbyRosterProps {
  players: PresenceMeta[];
  /** True participant count from the room, independent of presence. */
  trueCount: number;
}

export function LobbyRoster({ players, trueCount }: LobbyRosterProps) {
  const reduced = useReducedMotion();
  const roster = players.filter((player) => player.role !== "host");
  const shown = roster.slice(0, LIMITS.rosterPreview);
  const extra = roster.length - shown.length;

  return (
    <div className="surface rounded-card p-5">
      <div className="flex items-center justify-between">
        <h3 className="inline-flex items-center gap-2 text-sm font-semibold text-mist-100">
          <Users className="h-4 w-4 text-flux-400" />
          Players
        </h3>
        <span className="mono-code rounded-full bg-arena-950/70 px-3 py-1 text-sm text-flux-400">
          {trueCount}
        </span>
      </div>

      {roster.length === 0 ? (
        <p className="mt-4 rounded-2xl border border-dashed border-mist-100/15 p-6 text-center text-sm text-mist-400">
          Waiting for players — share the invite.
        </p>
      ) : (
        <ul className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-1">
          <AnimatePresence initial={false}>
            {shown.map((player) => (
              <motion.li
                key={player.participantId ?? player.joinedAt}
                layout={!reduced}
                initial={reduced ? false : { opacity: 0, y: 10, scale: 0.96 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={reduced ? { opacity: 0 } : { opacity: 0, scale: 0.94 }}
                transition={
                  reduced
                    ? { duration: 0.001 }
                    : { type: "spring", stiffness: 420, damping: 26 }
                }
                className="flex items-center gap-3 rounded-xl border border-mist-100/10 bg-arena-950/40 px-3 py-2"
              >
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-flux-400/15 text-xs font-semibold text-flux-400">
                  {initials(player.name ?? "?")}
                </span>
                <span className="truncate text-sm text-mist-100">{player.name ?? "Player"}</span>
              </motion.li>
            ))}
          </AnimatePresence>
        </ul>
      )}

      {extra > 0 ? (
        <p className="mt-3 text-center text-xs text-mist-400">+{extra} more in the room</p>
      ) : null}
    </div>
  );
}