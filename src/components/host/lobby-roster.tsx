"use client";

import { useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { UserX, Users } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { cn, formatScore, initials } from "@/lib/utils";
import { LIMITS } from "@/lib/constants";
import type { RosterEntry } from "@/lib/types";

export interface LobbyRosterProps {
  /** Authoritative DB roster (kicked players already excluded). */
  entries: RosterEntry[];
  /** Snapshot participant count, independent of presence. */
  participantCount: number;
  onKick?: (entry: RosterEntry) => void;
  kickingId?: string | null;
  /** Kicks are pointless once the room is finished. */
  disabled?: boolean;
}

export function LobbyRoster({
  entries,
  participantCount,
  onKick,
  kickingId = null,
  disabled = false,
}: LobbyRosterProps) {
  const reduced = useReducedMotion();
  const [confirm, setConfirm] = useState<RosterEntry | null>(null);

  const shown = entries.slice(0, LIMITS.rosterPreview);
  const extra = entries.length - shown.length;
  const canKick = Boolean(onKick) && !disabled;

  function confirmKick() {
    const entry = confirm;
    setConfirm(null);
    if (entry && onKick) onKick(entry);
  }

  return (
    <div className="surface rounded-card p-5">
      <div className="flex items-center justify-between">
        <h3 className="inline-flex items-center gap-2 text-sm font-semibold text-mist-100">
          <Users className="h-4 w-4 text-flux-400" />
          Players
        </h3>
        <span className="mono-code rounded-full bg-arena-950/70 px-3 py-1 text-sm text-flux-400">
          {participantCount}
        </span>
      </div>

      {entries.length === 0 ? (
        <p className="mt-4 rounded-2xl border border-dashed border-mist-100/15 p-6 text-center text-sm text-mist-400">
          Waiting for players — share the invite.
        </p>
      ) : (
        <ul className="mt-4 grid grid-cols-1 gap-2">
          <AnimatePresence initial={false}>
            {shown.map((entry) => {
              const isKicking = kickingId === entry.participantId;
              return (
                <motion.li
                  key={entry.participantId}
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
                  <span className="relative flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-flux-400/15 text-xs font-semibold text-flux-400">
                    {initials(entry.displayName)}
                    <span
                      aria-hidden
                      className={cn(
                        "absolute -right-0.5 -bottom-0.5 h-2.5 w-2.5 rounded-full border-2 border-arena-950",
                        entry.online ? "bg-flux-400" : "bg-mist-100/30",
                      )}
                    />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm text-mist-100">{entry.displayName}</span>
                    <span className="block text-[0.65rem] text-mist-400">
                      {entry.online ? "Online" : "Away"}
                      {entry.score > 0 ? ` · ${formatScore(entry.score)} pts` : ""}
                    </span>
                  </span>
                  {canKick ? (
                    <button
                      type="button"
                      onClick={() => setConfirm(entry)}
                      disabled={isKicking}
                      aria-label={`Remove ${entry.displayName} from this room`}
                      title="Remove from this room"
                      className="rounded-full p-2 text-mist-400 transition-colors hover:bg-coral-500/10 hover:text-coral-500 disabled:opacity-40"
                    >
                      <UserX className="h-4 w-4" />
                    </button>
                  ) : null}
                </motion.li>
              );
            })}
          </AnimatePresence>
        </ul>
      )}

      {extra > 0 ? (
        <p className="mt-3 text-center text-xs text-mist-400">+{extra} more in the room</p>
      ) : null}

      <Dialog
        open={confirm !== null}
        onClose={() => setConfirm(null)}
        title="Remove this player?"
        description={
          confirm
            ? `${confirm.displayName} will be removed from this room and can't rejoin it. Their ban does not affect any other room.`
            : undefined
        }
        footer={
          <>
            <Button variant="ghost" onClick={() => setConfirm(null)}>
              Cancel
            </Button>
            <Button variant="danger" onClick={confirmKick}>
              <UserX className="h-4 w-4" />
              Remove player
            </Button>
          </>
        }
      />
    </div>
  );
}
