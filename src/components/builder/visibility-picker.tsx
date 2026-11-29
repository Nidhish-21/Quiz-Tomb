"use client";

import { cn } from "@/lib/utils";
import type { QuizVisibility } from "@/lib/types";

const OPTIONS: { value: QuizVisibility; label: string; hint: string }[] = [
  { value: "draft", label: "Draft", hint: "Hidden. Only you can see it." },
  { value: "unlisted", label: "Unlisted", hint: "Playable by direct link, not listed." },
  { value: "public", label: "Public", hint: "Indexed and listed on /quizzes." },
];

export interface VisibilityPickerProps {
  value: QuizVisibility;
  onChange: (visibility: QuizVisibility) => void;
  disabled?: boolean;
}

export function VisibilityPicker({ value, onChange, disabled }: VisibilityPickerProps) {
  const active = OPTIONS.find((option) => option.value === value) ?? OPTIONS[0]!;
  return (
    <div>
      <div role="radiogroup" aria-label="Visibility" className="inline-flex rounded-full border border-mist-100/15 bg-arena-950/60 p-1">
        {OPTIONS.map((option) => {
          const selected = option.value === value;
          return (
            <button
              key={option.value}
              type="button"
              role="radio"
              aria-checked={selected}
              disabled={disabled}
              onClick={() => onChange(option.value)}
              className={cn(
                "rounded-full px-4 py-1.5 text-sm font-medium transition-colors",
                selected ? "bg-gradient-flux text-white shadow-glow-flux" : "text-mist-400 hover:text-mist-100",
                disabled && "cursor-not-allowed opacity-60",
              )}
            >
              {option.label}
            </button>
          );
        })}
      </div>
      <p className="mt-2 text-xs text-mist-400">{active.hint}</p>
    </div>
  );
}