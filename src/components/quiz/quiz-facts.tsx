import { CATEGORY_LABELS, COVER_THEMES, LIMITS } from "@/lib/constants";
import { cn } from "@/lib/utils";
import type { CoverTheme, Quiz, SportCategory } from "@/lib/types";

export function CoverBadge({ theme, className }: { theme: CoverTheme; className?: string }) {
  const label = COVER_THEMES.find((item) => item.value === theme)?.label ?? theme;
  return (
    <span
      className={cn(
        "inline-flex items-center gap-2 rounded-full border border-mist-100/20 bg-arena-950/60 px-3 py-1 text-xs text-mist-400",
        className,
      )}
    >
      <span
        aria-hidden
        className="h-2.5 w-2.5 rounded-full"
        style={{ background: COVER_THEMES.find((item) => item.value === theme)?.swatch }}
      />
      {label}
    </span>
  );
}

export interface QuizFactsProps {
  quiz: Quiz;
  totalSeconds?: number;
  className?: string;
}

export function QuizFacts({ quiz, totalSeconds = 0, className }: QuizFactsProps) {
  const minutes = totalSeconds > 0 ? Math.ceil(totalSeconds / 60) : Math.ceil(quiz.questionCount * 1.1);
  const facts = [
    { label: "Category", value: CATEGORY_LABELS[quiz.category] },
    { label: "Questions", value: String(quiz.questionCount) },
    { label: "Est. duration", value: `${minutes} min` },
    { label: "Options", value: `${LIMITS.optionLabels.length} choices` },
  ];

  return (
    <dl className={cn("grid grid-cols-2 gap-3 sm:grid-cols-4", className)}>
      {facts.map((fact) => (
        <div key={fact.label} className="surface rounded-2xl px-4 py-3">
          <dt className="text-[0.65rem] tracking-[0.18em] text-mist-400 uppercase">{fact.label}</dt>
          <dd className="font-display mt-1 text-lg font-semibold text-mist-100">{fact.value}</dd>
        </div>
      ))}
    </dl>
  );
}

export function categoryLabel(category: SportCategory): string {
  return CATEGORY_LABELS[category];
}