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
              selected ? "border-flux-400 ring-2 ring-flux-400/40" : "border-mist-100/15 hover:border-mist-100/40",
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
                <Check className="h-5 w-5 text-flux-400" />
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
  court_green: "linear-gradient(135deg, #0a1030 0%, #22307a 52%, #6d5fd6 100%)",
  stadium_night: "linear-gradient(135deg, #0a1030 0%, #152a5e 48%, #2b4c93 100%)",
  saffron_flare: "linear-gradient(135deg, #2a0a30 0%, #7c1d9e 55%, #d946ef 100%)",
  ocean_blue: "linear-gradient(135deg, #071024 0%, #1e3a8a 55%, #3b82f6 100%)",
  midnight_purple: "linear-gradient(135deg, #120726 0%, #4c1d95 58%, #8b5cf6 100%)",
  sunset_orange: "linear-gradient(135deg, #2a0a22 0%, #9d2a7a 55%, #ec4899 100%)",
};