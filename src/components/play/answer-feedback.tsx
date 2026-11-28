"use client";

import { CircleCheck, CircleX, Flame } from "lucide-react";
import { cn, formatScore } from "@/lib/utils";

export interface AnswerFeedbackProps {
  isCorrect: boolean;
  pointsAwarded: number;
  streak: number;
}

export function AnswerFeedback({ isCorrect, pointsAwarded, streak }: AnswerFeedbackProps) {
  return (
    <div
      className={cn(
        "inline-flex items-center gap-2 rounded-full border px-3 py-1.5 text-sm font-semibold",
        isCorrect
          ? "border-lime-400/50 bg-lime-400/15 text-lime-400"
          : "border-coral-500/50 bg-coral-500/15 text-coral-500",
      )}
    >
      {isCorrect ? <CircleCheck className="h-4 w-4" /> : <CircleX className="h-4 w-4" />}
      <span>{isCorrect ? `Correct! +${formatScore(pointsAwarded)}` : "Not this time."}</span>
      {isCorrect && streak > 1 ? (
        <span className="inline-flex items-center gap-1 text-saffron-500">
          <Flame className="h-3.5 w-3.5" />
          {streak} in a row
        </span>
      ) : null}
    </div>
  );
}