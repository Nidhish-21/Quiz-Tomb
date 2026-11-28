"use client";

import { Check } from "lucide-react";
import { cn, formatScore } from "@/lib/utils";
import { LIMITS } from "@/lib/constants";

export interface AnswerBreakdownProps {
  counts: [number, number, number, number];
  correctIndex: number | null;
  options: [string, string, string, string];
  answered: number;
}

/** Per-option answer bars for the host at reveal (SPEC §11.9 / §10.4). */
export function AnswerBreakdown({ counts, correctIndex, options, answered }: AnswerBreakdownProps) {
  const max = Math.max(1, ...counts);
  return (
    <div className="space-y-2">
      {counts.map((count, index) => {
        const isCorrect = correctIndex === index;
        return (
          <div key={index} className="flex items-center gap-3">
            <span
              className={cn(
                "mono-code flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border text-xs font-semibold",
                isCorrect ? "border-lime-400 text-lime-400" : "border-mist-100/20 text-mist-400",
              )}
            >
              {isCorrect ? <Check className="h-3.5 w-3.5" /> : LIMITS.optionLabels[index]}
            </span>
            <div className="min-w-0 flex-1">
              <div className="flex items-center justify-between text-xs">
                <span className="truncate text-mist-400">{options[index]}</span>
                <span className={cn("ml-2 font-semibold", isCorrect ? "text-lime-400" : "text-mist-400")}>
                  {formatScore(count)}
                </span>
              </div>
              <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-arena-950/80">
                <div
                  className={cn("h-full rounded-full", isCorrect ? "bg-lime-400" : "bg-mist-400/50")}
                  style={{ width: `${(count / max) * 100}%` }}
                />
              </div>
            </div>
          </div>
        );
      })}
      <p className="pt-1 text-xs text-mist-400">
        {answered} {answered === 1 ? "answer" : "answers"} recorded
      </p>
    </div>
  );
}