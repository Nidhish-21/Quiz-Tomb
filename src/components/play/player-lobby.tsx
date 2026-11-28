"use client";

import { Radio, Users } from "lucide-react";
import { CATEGORY_LABELS } from "@/lib/constants";
import type { SportCategory } from "@/lib/types";

export interface PlayerLobbyProps {
  quizTitle: string;
  category: SportCategory;
  displayName: string;
  participantCount: number;
  connected: boolean;
}

export function PlayerLobby({
  quizTitle,
  category,
  displayName,
  participantCount,
  connected,
}: PlayerLobbyProps) {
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
    </div>
  );
}