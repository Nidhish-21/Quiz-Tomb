"use client";

import { ordinal } from "@/lib/utils";
import { cn } from "@/lib/utils";

export interface PlayerRankProps {
  rank: number;
  participantCount: number;
  className?: string;
}

export function PlayerRank({ rank, participantCount, className }: PlayerRankProps) {
  const valid = Number.isFinite(rank) && rank > 0;
  return (
    <span className={cn("text-sm text-mist-400", className)}>
      {valid
        ? `You're ${ordinal(rank)}${participantCount > 0 ? ` of ${participantCount}` : ""}`
        : "Ranking…"}
    </span>
  );
}