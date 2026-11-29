import Link from "next/link";
import { CATEGORIES } from "@/lib/constants";
import { cn } from "@/lib/utils";
import type { SportCategory } from "@/lib/types";

export interface CategoryFilterProps {
  active?: SportCategory;
  counts: Record<SportCategory, number>;
  total: number;
  /** Preserves extra params on other chips' links. */
  extraParams?: Record<string, string>;
}

export function CategoryFilter({
  active,
  counts,
  total,
  extraParams,
}: CategoryFilterProps) {
  const buildHref = (category?: SportCategory) => {
    const params = new URLSearchParams();
    if (extraParams) {
      for (const [key, value] of Object.entries(extraParams)) params.set(key, value);
    }
    if (category) params.set("category", category);
    const query = params.toString();
    return query ? `/quizzes?${query}` : "/quizzes";
  };

  return (
    <div
      role="group"
      aria-label="Filter quizzes by category"
      className="scrollbar-none -mx-4 flex gap-2 overflow-x-auto px-4 pb-2 sm:mx-0 sm:flex-wrap sm:px-0"
    >
      <CategoryChip
        href="/quizzes"
        label="All quizzes"
        count={total}
        active={!active}
      />
      {CATEGORIES.map((category) => (
        <CategoryChip
          key={category.value}
          href={buildHref(category.value)}
          label={category.label}
          count={counts[category.value] ?? 0}
          active={active === category.value}
        />
      ))}
    </div>
  );
}

function CategoryChip({
  href,
  label,
  count,
  active,
}: {
  href: string;
  label: string;
  count: number;
  active: boolean;
}) {
  return (
    <Link
      href={href}
      aria-current={active ? "page" : undefined}
      className={cn(
        "inline-flex shrink-0 items-center gap-2 rounded-full border px-4 py-2 text-sm transition-all duration-200",
        active
          ? "border-flux-400/70 bg-flux-400/15 text-flux-400"
          : "border-mist-100/15 bg-arena-900/60 text-mist-400 hover:border-mist-100/40 hover:text-mist-100",
      )}
    >
      {label}
      <span className={cn("text-xs", active ? "text-flux-400/80" : "text-mist-400/70")}>
        {count}
      </span>
    </Link>
  );
}