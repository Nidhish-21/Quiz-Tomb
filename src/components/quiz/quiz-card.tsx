import Link from "next/link";
import { ArrowUpRight, HelpCircle, Timer } from "lucide-react";
import { CATEGORY_LABELS, COVER_GRADIENTS } from "@/lib/constants";
import { cn, formatScore } from "@/lib/utils";
import type { Quiz } from "@/lib/types";
import { Badge } from "@/components/ui/badge";

export function QuizCard({ quiz, index = 0 }: { quiz: Quiz; index?: number }) {
  const cover = COVER_GRADIENTS[quiz.coverTheme] ?? COVER_GRADIENTS.court_green;

  return (
    <Link
      href={`/quizzes/${quiz.slug}`}
      className={cn("group relative block overflow-hidden rounded-card", "surface")}
      style={{ animationDelay: `${index * 60}ms` }}
    >
      <div className={cn("relative h-36 w-full overflow-hidden", cover)}>
        <div aria-hidden className="absolute inset-0 cover-veil" />
        <div aria-hidden className="court-lines opacity-40" />
        <div className="absolute top-3 left-3">
          <Badge tone="neutral" className="bg-arena-950/70 text-mist-100 backdrop-blur">
            {CATEGORY_LABELS[quiz.category]}
          </Badge>
        </div>
        <p className="mono-code absolute right-3 bottom-3 text-xs text-mist-100/80">
          {formatScore(quiz.questionCount)} Q
        </p>
      </div>

      <div className="p-5">
        <h3 className="font-display text-lg leading-snug font-semibold text-mist-100 transition-colors group-hover:text-lime-400">
          {quiz.title}
        </h3>
        <p className="mt-2 line-clamp-2 text-sm leading-relaxed text-mist-400">
          {quiz.description || "A fast live quiz with a final podium."}
        </p>

        <div className="mt-4 flex items-center justify-between text-xs text-mist-400">
          <span className="inline-flex items-center gap-1.5">
            <Timer className="h-3.5 w-3.5" />
            {estimateMinutes(quiz.questionCount)} min
          </span>
          <span className="inline-flex items-center gap-1.5">
            <HelpCircle className="h-3.5 w-3.5" />
            {quiz.questionCount} questions
          </span>
          <ArrowUpRight className="h-4 w-4 text-mist-400 transition-transform group-hover:-translate-y-0.5 group-hover:text-lime-400" />
        </div>
      </div>
    </Link>
  );
}

export function estimateMinutes(questionCount: number): number {
  return Math.max(2, Math.ceil(questionCount * 0.9));
}

export function QuizCardSkeleton() {
  return (
    <div className="surface overflow-hidden rounded-card">
      <div className="h-36 w-full animate-pulse bg-arena-800/70" />
      <div className="space-y-3 p-5">
        <div className="h-5 w-3/4 animate-pulse rounded bg-arena-800/70" />
        <div className="h-4 w-full animate-pulse rounded bg-arena-800/70" />
        <div className="h-4 w-2/3 animate-pulse rounded bg-arena-800/70" />
      </div>
    </div>
  );
}