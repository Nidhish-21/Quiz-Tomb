"use client";

import Image from "next/image";
import { OptionButton, type OptionState } from "./option-button";
import { AnswerFeedback } from "./answer-feedback";
import { safeImageUrl } from "@/lib/utils";
import { LIMITS } from "@/lib/constants";
import type { SubmitAnswerResult } from "@/lib/types";

export interface QuestionCardProps {
  questionNumber: number;
  totalQuestions: number;
  prompt: string;
  imageUrl: string | null;
  options: [string, string, string, string];
  timerSeconds: number;
  pointsMultiplier: 1 | 2;
  correctIndex: number | null;
  explanation: string | null;
  breakdown: [number, number, number, number] | null;
  revealed: boolean;
  chosenIndex: number | null;
  timeUp: boolean;
  submitting: boolean;
  feedback: SubmitAnswerResult | null;
  onSelect: (index: 0 | 1 | 2 | 3) => void;
  timer: React.ReactNode;
}

function optionState(
  index: number,
  revealed: boolean,
  correctIndex: number | null,
  chosenIndex: number | null,
): OptionState {
  if (revealed && correctIndex !== null) {
    if (index === correctIndex) return "correct";
    if (index === chosenIndex) return "wrong";
    return "dim";
  }
  if (chosenIndex === index) return "chosen";
  return "disabled";
}

export function QuestionCard({
  questionNumber,
  totalQuestions,
  prompt,
  imageUrl,
  options,
  timerSeconds,
  pointsMultiplier,
  correctIndex,
  explanation,
  breakdown,
  revealed,
  chosenIndex,
  timeUp,
  submitting,
  feedback,
  onSelect,
  timer,
}: QuestionCardProps) {
  const image = safeImageUrl(imageUrl);
  const locked = chosenIndex !== null || revealed || timeUp;

  return (
    <div className="w-full max-w-lg">
      {timer}

      <div className="surface mt-4 p-5">
        <div className="flex items-center justify-between text-xs text-mist-400">
          <span className="mono-code text-flux-400/80">
            QUESTION {questionNumber}/{totalQuestions}
          </span>
          <span className="inline-flex items-center gap-2">
            {pointsMultiplier === 2 ? <span className="text-saffron-500">×2 points</span> : null}
            <span>{timerSeconds}s</span>
          </span>
        </div>

        <h1 className="font-display mt-3 text-xl leading-snug font-semibold text-balance">{prompt}</h1>

        {image ? (
          <div className="relative mt-4 aspect-[4/3] max-h-40vh w-full overflow-hidden rounded-2xl border border-mist-100/10 bg-arena-950/60">
            <Image src={image} alt="Question" fill sizes="(max-width: 768px) 100vw, 512px" className="object-contain" />
          </div>
        ) : null}

        <div role="radiogroup" aria-label="Answer options" className="mt-4 grid gap-2.5 sm:grid-cols-2">
          {options.map((option, index) => (
            <OptionButton
              key={index}
              letter={LIMITS.optionLabels[index] ?? "?"}
              text={option}
              state={locked ? optionState(index, revealed, correctIndex, chosenIndex) : "idle"}
              disabled={locked || submitting}
              onClick={() => onSelect(index as 0 | 1 | 2 | 3)}
            />
          ))}
        </div>

        {/* Instant feedback while the answer stays secret (until reveal). */}
        {feedback && !revealed ? (
          <div className="mt-4">
            <AnswerFeedback
              isCorrect={feedback.isCorrect}
              pointsAwarded={feedback.pointsAwarded}
              streak={feedback.streak}
            />
          </div>
        ) : null}

        {timeUp && chosenIndex === null && !revealed ? (
          <p className="mt-4 text-center text-sm text-saffron-500">Time&apos;s up — waiting for the host.</p>
        ) : null}

        {revealed && explanation ? (
          <div className="mt-4 rounded-2xl border border-mist-100/10 bg-arena-950/50 p-4">
            <p className="text-xs tracking-[0.18em] text-mist-400 uppercase">Answer</p>
            <p className="mt-1 text-sm leading-relaxed text-mist-100">{explanation}</p>
            {breakdown ? (
              <div className="mt-3 grid grid-cols-4 gap-2">
                {breakdown.map((count, index) => {
                  const max = Math.max(1, ...breakdown);
                  return (
                    <div key={index} className="text-center">
                      <div className="flex h-16 items-end justify-center">
                        <div
                          className={
                            revealed && correctIndex === index ? "w-full rounded bg-flux-400/70" : "w-full rounded bg-arena-800"
                          }
                          style={{ height: `${(count / max) * 100}%`, minHeight: count > 0 ? 6 : 2 }}
                        />
                      </div>
                      <span className="mono-code mt-1 block text-[0.65rem] text-mist-400">
                        {LIMITS.optionLabels[index]}
                      </span>
                    </div>
                  );
                })}
              </div>
            ) : null}
          </div>
        ) : null}
      </div>
    </div>
  );
}