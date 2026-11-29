import { HelpCircle, Radio, Timer, Trophy } from "lucide-react";
import { CATEGORY_LABELS, COVER_GRADIENTS } from "@/lib/constants";
import { cn } from "@/lib/utils";
import { Badge } from "@/components/ui/badge";
import type { Quiz } from "@/lib/types";
import { StartRoomButton } from "./start-room-button";

export interface QuizHeroProps {
  quiz: Quiz;
  totalSeconds?: number;
}

export function QuizHero({ quiz, totalSeconds = 0 }: QuizHeroProps) {
  const cover = COVER_GRADIENTS[quiz.coverTheme] ?? COVER_GRADIENTS.court_green;
  const minutes = totalSeconds > 0 ? Math.ceil(totalSeconds / 60) : Math.ceil(quiz.questionCount * 1.1);

  return (
    <section className={cn("relative overflow-hidden rounded-card", cover)}>
      <div aria-hidden className="absolute inset-0 cover-veil" />
      <div aria-hidden className="court-lines" />
      <div
        aria-hidden
        className="court-arc top-[-140px] left-[-60px] h-[420px] w-[420px] opacity-60"
      />

      <div className="relative p-6 sm:p-10">
        <div className="flex flex-wrap items-center gap-2">
          <Badge tone="flux">{CATEGORY_LABELS[quiz.category]}</Badge>
          {quiz.visibility === "unlisted" ? <Badge tone="neutral">Unlisted</Badge> : null}
          <Badge tone="neutral" className="bg-arena-950/60">
            <Radio className="h-3 w-3" />
            Live host quiz
          </Badge>
        </div>

        <h1 className="mt-5 font-display text-4xl leading-[0.95] font-semibold sm:text-6xl">
          {quiz.title}
        </h1>
        <p className="mt-4 max-w-2xl text-sm leading-relaxed text-mist-100/85 sm:text-base">
          {quiz.description || "A fast live quiz with a final podium."}
        </p>

        <div className="mt-7 flex flex-wrap items-center gap-3">
          <StartRoomButton slug={quiz.slug} />
          <div className="flex flex-wrap items-center gap-4 text-xs text-mist-100/80">
            <span className="inline-flex items-center gap-1.5">
              <HelpCircle className="h-3.5 w-3.5" />
              {quiz.questionCount} questions
            </span>
            <span className="inline-flex items-center gap-1.5">
              <Timer className="h-3.5 w-3.5" />
              ~{minutes} min
            </span>
            <span className="inline-flex items-center gap-1.5">
              <Trophy className="h-3.5 w-3.5" />
              Live podium
            </span>
          </div>
        </div>
      </div>
    </section>
  );
}