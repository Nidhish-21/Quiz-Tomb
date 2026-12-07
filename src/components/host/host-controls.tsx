"use client";

import { Flag, Play, Trophy } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { RoomStatus } from "@/lib/types";

export interface HostControlsProps {
  status: RoomStatus;
  currentIndex: number;
  totalQuestions: number;
  busy: boolean;
  onStart: () => void;
  onForceReveal: () => void;
  onShowLeaderboard: () => void;
  onNext: () => void;
  onFinish: () => void;
  onClose: () => void;
}

/** Phase-dependent host controls (SPEC §11.9 / §7). */
export function HostControls({
  status,
  currentIndex,
  totalQuestions,
  busy,
  onStart,
  onForceReveal,
  onShowLeaderboard,
  onNext,
  onFinish,
  onClose,
}: HostControlsProps) {
  const isLastQuestion = currentIndex + 1 >= totalQuestions;

  let primary: { label: string; onClick: () => void; icon: React.ReactNode } | null = null;
  let secondary: { label: string; onClick: () => void; variant?: "secondary" | "outline" | "saffron" } | null = null;

  if (status === "lobby") {
    primary = { label: "Start quiz", onClick: onStart, icon: <Play className="h-5 w-5" /> };
  } else if (status === "question") {
    primary = { label: "Reveal answers", onClick: onForceReveal, icon: <Flag className="h-5 w-5" /> };
    // Skip straight to the next question (no reveal) — hidden on the last one.
    if (!isLastQuestion) {
      secondary = { label: "Skip to next question", onClick: onNext };
    }
  } else if (status === "reveal") {
    primary = isLastQuestion
      ? { label: "Show final podium", onClick: onFinish, icon: <Trophy className="h-5 w-5" /> }
      : { label: "Next question", onClick: onNext, icon: <Play className="h-5 w-5" /> };
    secondary = { label: "Show leaderboard", onClick: onShowLeaderboard, variant: "secondary" };
  } else if (status === "leaderboard") {
    primary = isLastQuestion
      ? { label: "Show final podium", onClick: onFinish, icon: <Trophy className="h-5 w-5" /> }
      : { label: "Next question", onClick: onNext, icon: <Play className="h-5 w-5" /> };
  }

  return (
    <div className="flex flex-col gap-3">
      {primary ? (
        <Button
          size="lg"
          onClick={primary.onClick}
          loading={busy}
          className="w-full justify-center"
        >
          {primary.icon}
          {primary.label}
        </Button>
      ) : (
        <p className="surface rounded-full px-5 py-3 text-center text-sm text-mist-400">
          This quiz has finished.
        </p>
      )}

      <div className="flex items-center gap-3">
        {secondary ? (
          <Button
            variant={secondary.variant ?? "secondary"}
            onClick={secondary.onClick}
            loading={busy}
            className="flex-1 justify-center"
          >
            {secondary.label}
          </Button>
        ) : null}
        <Button variant="ghost" onClick={onClose} loading={busy} className={secondary ? "flex-1" : "w-full"}>
          Close room
        </Button>
      </div>
    </div>
  );
}