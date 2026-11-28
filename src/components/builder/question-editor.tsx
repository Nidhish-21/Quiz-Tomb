"use client";

import { useState } from "react";
import { Image as ImageIcon, Save, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input, Textarea } from "@/components/ui/input";
import { LIMITS } from "@/lib/constants";
import { cn, safeImageUrl } from "@/lib/utils";
import type { QuestionInput } from "@/lib/types";

const EMPTY: QuestionInput = {
  prompt: "",
  imageUrl: "",
  options: ["", "", "", ""],
  correctIndex: 0,
  explanation: "",
  timerSeconds: 20,
  pointsMultiplier: 1,
};

export interface QuestionEditorProps {
  initial: QuestionInput | null;
  index: number;
  busy: boolean;
  onCancel: () => void;
  onSave: (input: QuestionInput) => void;
}

export function QuestionEditor({ initial, index, busy, onCancel, onSave }: QuestionEditorProps) {
  const [draft, setDraft] = useState<QuestionInput>(initial ?? EMPTY);
  const [error, setError] = useState<string | null>(null);
  const [prevInitial, setPrevInitial] = useState(initial);

  // Reset the editor when a different question is opened (render-time adjustment).
  if (prevInitial !== initial) {
    setPrevInitial(initial);
    setDraft(initial ?? EMPTY);
    setError(null);
  }

  const image = safeImageUrl(draft.imageUrl);

  function setOption(position: number, value: string) {
    setDraft((current) => {
      const options = [...current.options] as [string, string, string, string];
      options[position] = value;
      return { ...current, options };
    });
  }

  function save() {
    const prompt = draft.prompt.trim();
    const options = draft.options.map((option) => option.trim()) as [string, string, string, string];
    if (prompt.length < 3) return setError("Write at least 3 characters for the question.");
    if (options.some((option) => option.length < 1)) return setError("All four options are required.");
    setError(null);
    onSave({
      prompt,
      imageUrl: draft.imageUrl?.trim() || null,
      options,
      correctIndex: draft.correctIndex,
      explanation: draft.explanation.trim(),
      timerSeconds: draft.timerSeconds,
      pointsMultiplier: draft.pointsMultiplier,
    });
  }

  return (
    <div className="surface-raised rounded-card p-5">
      <div className="flex items-center justify-between">
        <h3 className="font-display text-lg font-semibold">
          {initial ? `Edit question ${index + 1}` : "New question"}
        </h3>
        <button
          type="button"
          onClick={onCancel}
          aria-label="Close editor"
          className="rounded-full p-2 text-mist-400 transition-colors hover:bg-arena-800 hover:text-mist-100"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      <div className="mt-4 space-y-4">
        <div>
          <div className="flex items-center justify-between">
            <label htmlFor="q-prompt" className="text-xs tracking-[0.18em] text-mist-400 uppercase">
              Question
            </label>
            <span className="text-xs text-mist-400/70">
              {draft.prompt.length}/{LIMITS.maxPrompt}
            </span>
          </div>
          <Textarea
            id="q-prompt"
            value={draft.prompt}
            onChange={(event) => setDraft((current) => ({ ...current, prompt: event.target.value }))}
            placeholder="Type the question…"
            className="mt-1.5"
          />
        </div>

        <div>
          <label htmlFor="q-image" className="text-xs tracking-[0.18em] text-mist-400 uppercase">
            Image URL (optional)
          </label>
          <Input
            id="q-image"
            value={draft.imageUrl ?? ""}
            onChange={(event) => setDraft((current) => ({ ...current, imageUrl: event.target.value }))}
            placeholder="https://…"
            hint="Must be an https image URL."
            className="mt-1.5"
          />
          {image ? (
            <p className="mt-1.5 inline-flex items-center gap-1.5 text-xs text-lime-400">
              <ImageIcon className="h-3.5 w-3.5" /> Image will render on the question.
            </p>
          ) : draft.imageUrl ? (
            <p className="mt-1.5 text-xs text-coral-500">Use a valid https image URL.</p>
          ) : null}
        </div>

        <div>
          <span className="text-xs tracking-[0.18em] text-mist-400 uppercase">Options</span>
          <div className="mt-1.5 space-y-2">
            {draft.options.map((option, position) => (
              <div key={position} className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setDraft((current) => ({ ...current, correctIndex: position as 0 | 1 | 2 | 3 }))}
                  aria-label={`Mark ${LIMITS.optionLabels[position]} correct`}
                  aria-pressed={draft.correctIndex === position}
                  className={cn(
                    "mono-code flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border text-sm font-semibold transition-colors",
                    draft.correctIndex === position
                      ? "border-lime-400 bg-lime-400/20 text-lime-400"
                      : "border-mist-100/20 text-mist-400 hover:border-lime-400/60",
                  )}
                >
                  {LIMITS.optionLabels[position]}
                </button>
                <Input
                  value={option}
                  onChange={(event) => setOption(position, event.target.value)}
                  placeholder={`Option ${LIMITS.optionLabels[position]}`}
                  maxLength={LIMITS.maxOption}
                  aria-label={`Option ${LIMITS.optionLabels[position]}`}
                />
              </div>
            ))}
          </div>
          <p className="mt-1 text-xs text-mist-400">
            Tap a letter to mark the correct answer. Currently{" "}
            <span className="text-lime-400">{LIMITS.optionLabels[draft.correctIndex]}</span>.
          </p>
        </div>

        <div>
          <label htmlFor="q-explanation" className="text-xs tracking-[0.18em] text-mist-400 uppercase">
            Explanation
          </label>
          <Textarea
            id="q-explanation"
            value={draft.explanation}
            onChange={(event) => setDraft((current) => ({ ...current, explanation: event.target.value }))}
            placeholder="Shown at reveal…"
            maxLength={LIMITS.maxExplanation}
            className="mt-1.5"
          />
        </div>

        <div className="flex flex-wrap items-end gap-6">
          <div className="min-w-40 flex-1">
            <label htmlFor="q-timer" className="text-xs tracking-[0.18em] text-mist-400 uppercase">
              Timer · {draft.timerSeconds}s
            </label>
            <input
              id="q-timer"
              type="range"
              min={LIMITS.minTimer}
              max={LIMITS.maxTimer}
              step={1}
              value={draft.timerSeconds}
              onChange={(event) =>
                setDraft((current) => ({ ...current, timerSeconds: Number(event.target.value) }))
              }
              className="mt-3 w-full accent-lime-400"
            />
          </div>
          <div>
            <span className="text-xs tracking-[0.18em] text-mist-400 uppercase">Points</span>
            <div className="mt-1.5 inline-flex rounded-full border border-mist-100/15 bg-arena-950/60 p-0.5">
              {([1, 2] as const).map((value) => (
                <button
                  key={value}
                  type="button"
                  onClick={() => setDraft((current) => ({ ...current, pointsMultiplier: value }))}
                  className={cn(
                    "rounded-full px-4 py-1.5 text-sm font-medium transition-colors",
                    draft.pointsMultiplier === value ? "bg-saffron-500 text-arena-950" : "text-mist-400 hover:text-mist-100",
                  )}
                >
                  {value}×
                </button>
              ))}
            </div>
          </div>
        </div>

        {error ? <p className="text-sm text-coral-500">{error}</p> : null}

        <div className="flex gap-3">
          <Button onClick={save} loading={busy}>
            <Save className="h-4 w-4" />
            Save question
          </Button>
          <Button variant="ghost" onClick={onCancel}>
            Cancel
          </Button>
        </div>
      </div>
    </div>
  );
}