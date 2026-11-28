"use client";

import { Check } from "lucide-react";
import { COVER_THEMES } from "@/lib/constants";
import { cn } from "@/lib/utils";
import type { CoverTheme } from "@/lib/types";

export interface CoverPickerProps {
  value: CoverTheme;
  onChange: (theme: CoverTheme) => void;
}

export function CoverPicker({ value, onChange }: CoverPickerProps) {
  return (
    <div role="radiogroup" aria-label="Cover theme" className="flex flex-wrap gap-3">
      {COVER_THEMES.map((theme) => {
        const selected = theme.value === value;
        return (
          <button
            key={theme.value}
            type="button"
            role="radio"
            aria-checked={selected}
            aria-label={theme.label}
            onClick={() => onChange(theme.value)}
            className={cn(
              "relative h-14 w-20 overflow-hidden rounded-xl border transition-all",
              selected ? "border-lime-400 ring-2 ring-lime-400/40" : "border-mist-100/15 hover:border-mist-100/40",
            )}
          >
            <span
              aria-hidden
              className="absolute inset-0"
              style={{
                backgroundImage: COVER_GRADIENT_CSS[theme.value],
              }}
            />
            {selected ? (
              <span className="absolute inset-0 flex items-center justify-center bg-arena-950/40">
                <Check className="h-5 w-5 text-lime-400" />
              </span>
            ) : null}
            <span className="absolute bottom-1 left-1.5 text-[0.6rem] font-medium text-white/90 drop-shadow">
              {theme.label}
            </span>
          </button>
        );
      })}
    </div>
  );
}

const COVER_GRADIENT_CSS: Record<CoverTheme, string> = {
  court_green: "linear-gradient(135deg, #0c1f17 0%, #17482f 52%, #3f8a4f 100%)",
  stadium_night: "linear-gradient(135deg, #07120d 0%, #123026 48%, #1f5570 100%)",
  saffron_flare: "linear-gradient(135deg, #2a1206 0%, #8a3a12 55%, #ff8a3d 100%)",
  ocean_blue: "linear-gradient(135deg, #04141d 0%, #0e4a63 55%, #2b93b8 100%)",
  midnight_purple: "linear-gradient(135deg, #0d0718 0%, #3b1d63 58%, #7c4fc4 100%)",
  sunset_orange: "linear-gradient(135deg, #1d0a05 0%, #7a2b12 55%, #e0662f 100%)",
};