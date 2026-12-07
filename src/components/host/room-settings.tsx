"use client";

import { useState } from "react";
import { Input, Switch } from "@/components/ui/input";
import { DEFAULT_INTER_QUESTION_SECONDS, LIMITS } from "@/lib/constants";
import { cn } from "@/lib/utils";
import type { Quiz, RoomSettings, RoomSnapshot } from "@/lib/types";

/** Quiz default is inherited; everything else is the agreed baseline. */
export function defaultRoomSettings(
  quiz: Pick<Quiz, "autoAdvance">,
): RoomSettings {
  return {
    autoAdvance: quiz.autoAdvance,
    showAnswers: true,
    interQuestionSeconds: DEFAULT_INTER_QUESTION_SECONDS,
    questionSeconds: null,
  };
}

export function roomSettingsFromSnapshot(room: RoomSnapshot["room"]): RoomSettings {
  return {
    autoAdvance: room.autoAdvance,
    showAnswers: room.showAnswers,
    interQuestionSeconds: room.interQuestionSeconds,
    questionSeconds: room.questionSeconds,
  };
}

interface NumericSecondsFieldProps {
  id: string;
  value: number | null;
  min: number;
  max: number;
  placeholder?: string;
  allowEmpty?: boolean;
  disabled?: boolean;
  onChange: (value: number | null) => void;
}

/**
 * Digits-only seconds field with a local draft, so typing "60" never clamps to
 * "5" mid-keystroke. Out-of-range values settle on blur.
 */
function NumericSecondsField({
  id,
  value,
  min,
  max,
  placeholder,
  allowEmpty = false,
  disabled,
  onChange,
}: NumericSecondsFieldProps) {
  const [draft, setDraft] = useState(value === null ? "" : String(value));
  const [seen, setSeen] = useState(value);

  // Re-sync when the parent value changes from outside (e.g. room refresh).
  if (seen !== value) {
    setSeen(value);
    setDraft(value === null ? "" : String(value));
  }

  return (
    <Input
      id={id}
      inputMode="numeric"
      autoComplete="off"
      value={draft}
      disabled={disabled}
      placeholder={placeholder}
      hint={undefined}
      onChange={(event) => {
        const raw = event.target.value.replace(/[^0-9]/g, "").slice(0, 3);
        setDraft(raw);
        if (raw === "") {
          if (allowEmpty) onChange(null);
          return;
        }
        const parsed = Number(raw);
        if (parsed >= min && parsed <= max) onChange(parsed);
      }}
      onBlur={() => {
        if (draft === "") {
          if (allowEmpty) {
            onChange(null);
            return;
          }
          setDraft(String(min));
          onChange(min);
          return;
        }
        const clamped = Math.min(max, Math.max(min, Math.round(Number(draft))));
        setDraft(String(clamped));
        onChange(clamped);
      }}
    />
  );
}

export interface RoomSettingsFieldsProps {
  value: RoomSettings;
  onChange: (next: RoomSettings) => void;
  disabled?: boolean;
  /** Unique prefix for input ids when two instances can be mounted. */
  idPrefix?: string;
  className?: string;
}

/** Controlled fields shared by the create-room dialog and the live panel. */
export function RoomSettingsFields({
  value,
  onChange,
  disabled = false,
  idPrefix = "room-settings",
  className,
}: RoomSettingsFieldsProps) {
  const patch = (next: Partial<RoomSettings>) => onChange({ ...value, ...next });

  return (
    <div className={cn("space-y-4", className)}>
      <div className="flex items-start justify-between gap-4 rounded-2xl border border-mist-100/10 bg-arena-950/40 p-4">
        <div>
          <p className="text-sm font-medium text-mist-100">Auto-advance</p>
          <p className="mt-1 text-xs text-mist-400">
            When the timer ends, reveal and move on by itself. Leave off to keep every step manual.
          </p>
        </div>
        <Switch
          checked={value.autoAdvance}
          label="Auto-advance questions"
          onCheckedChange={(checked) => patch({ autoAdvance: checked })}
          className={disabled ? "pointer-events-none opacity-50" : undefined}
        />
      </div>

      <div className="flex items-start justify-between gap-4 rounded-2xl border border-mist-100/10 bg-arena-950/40 p-4">
        <div>
          <p className="text-sm font-medium text-mist-100">Show answers</p>
          <p className="mt-1 text-xs text-mist-400">
            Reveal the correct answer and breakdown before the gap. The leaderboard stays optional.
          </p>
        </div>
        <Switch
          checked={value.showAnswers}
          label="Show answers after each question"
          onCheckedChange={(checked) => patch({ showAnswers: checked })}
          className={disabled ? "pointer-events-none opacity-50" : undefined}
        />
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label
            htmlFor={`${idPrefix}-gap`}
            className="text-xs tracking-[0.18em] text-mist-400 uppercase"
          >
            Gap between questions
          </label>
          <div className="mt-1.5">
            <NumericSecondsField
              id={`${idPrefix}-gap`}
              value={value.interQuestionSeconds}
              min={0}
              max={60}
              disabled={disabled}
              placeholder="5"
              onChange={(next) => patch({ interQuestionSeconds: next ?? 0 })}
            />
          </div>
          <p className="mt-1.5 text-xs text-mist-400">0–60 seconds.</p>
        </div>

        <div>
          <label
            htmlFor={`${idPrefix}-seconds`}
            className="text-xs tracking-[0.18em] text-mist-400 uppercase"
          >
            Question timer
          </label>
          <div className="mt-1.5">
            <NumericSecondsField
              id={`${idPrefix}-seconds`}
              value={value.questionSeconds}
              min={LIMITS.minTimer}
              max={LIMITS.maxTimer}
              allowEmpty
              disabled={disabled}
              placeholder="Per-question"
              onChange={(next) => patch({ questionSeconds: next })}
            />
          </div>
          <p className="mt-1.5 text-xs text-mist-400">
            Leave empty for each question&apos;s own timer ({LIMITS.minTimer}–{LIMITS.maxTimer}s).
          </p>
        </div>
      </div>
    </div>
  );
}
