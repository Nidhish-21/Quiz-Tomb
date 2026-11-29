"use client";

import Image from "next/image";
import { Timer } from "lucide-react";
import { safeImageUrl } from "@/lib/utils";
import { Badge } from "@/components/ui/badge";
import { AnswerBreakdown } from "./answer-breakdown";

export interface QuestionPreviewProps {
  prompt: string;
  imageUrl: string | null;
  options: [string, string, string, string];
  pointsMultiplier: 1 | 2;
  questionNumber: number;
  totalQuestions: number;
  answered: number;
  participants: number;
  remainingSeconds: number;
  revealed: boolean;
  correctIndex: number | null;
  explanation: string | null;
  breakdown: [number, number, number, number] | null;
}

/** Host question panel: live prompt, answered counter, per-option tally at reveal. */
export function QuestionPreview({
  prompt,
  imageUrl,
  options,
  pointsMultiplier,
  questionNumber,
  totalQuestions,
  answered,
  participants,
  remainingSeconds,
  revealed,
  correctIndex,
  explanation,
  breakdown,
}: QuestionPreviewProps) {
  const image = safeImageUrl(imageUrl);

  return (
    <div className="surface rounded-card p-5">
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-mist-400">
        <span className="mono-code text-flux-400/80">
          QUESTION {questionNumber}/{totalQuestions}
        </span>
        <span className="flex items-center gap-3">
          {pointsMultiplier === 2 ? <span className="text-saffron-500">×2 points</span> : null}
          <span className="inline-flex items-center gap-1.5">
            <Timer className="h-3.5 w-3.5" />
            {revealed ? "Revealed" : `${remainingSeconds}s left`}
          </span>
        </span>
      </div>

      <h2 className="font-display mt-3 text-lg leading-snug font-semibold text-balance">{prompt}</h2>

      {image ? (
        <div className="relative mt-3 aspect-[4/3] max-h-40 w-full overflow-hidden rounded-xl border border-mist-100/10 bg-arena-950/60">
          <Image src={image} alt="Question" fill sizes="(max-width: 1024px) 100vw, 420px" className="object-contain" />
        </div>
      ) : null}

      {!revealed ? (
        <div className="mt-4 flex items-center gap-3">
          <div className="h-2 flex-1 overflow-hidden rounded-full bg-arena-950/80">
            <div
              className="h-full rounded-full bg-flux-400 transition-[width] duration-500"
              style={{ width: `${participants > 0 ? (answered / participants) * 100 : 0}%` }}
            />
          </div>
          <span className="mono-code text-xs text-mist-400">
            answered {answered} of {participants}
          </span>
        </div>
      ) : (
        <div className="mt-4 space-y-3">
          <div className="flex items-center gap-2">
            <Badge tone="flux">
              Answer: {String.fromCharCode(65 + (correctIndex ?? 0))}
            </Badge>
            <span className="text-sm text-mist-100">{options[correctIndex ?? 0]}</span>
          </div>
          {breakdown ? (
            <AnswerBreakdown counts={breakdown} correctIndex={correctIndex} options={options} answered={answered} />
          ) : null}
          {explanation ? (
            <div className="rounded-xl border border-mist-100/10 bg-arena-950/50 p-3 text-sm leading-relaxed text-mist-400">
              {explanation}
            </div>
          ) : null}
        </div>
      )}
    </div>
  );
}