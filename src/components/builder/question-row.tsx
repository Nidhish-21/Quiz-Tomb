"use client";

import { ChevronDown, ChevronUp, GripVertical, Pencil, Trash2 } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { LIMITS } from "@/lib/constants";
import { truncate } from "@/lib/utils";
import type { Question } from "@/lib/types";

export interface QuestionRowProps {
  question: Question;
  busy: boolean;
  onEdit: () => void;
  onDelete: () => void;
  onMoveUp: () => void;
  onMoveDown: () => void;
  canMoveUp: boolean;
  canMoveDown: boolean;
}

export function QuestionRow({
  question,
  busy,
  onEdit,
  onDelete,
  onMoveUp,
  onMoveDown,
  canMoveUp,
  canMoveDown,
}: QuestionRowProps) {
  return (
    <li className="surface flex items-center gap-3 rounded-2xl p-3">
      <span aria-hidden className="text-mist-400/60">
        <GripVertical className="h-4 w-4" />
      </span>
      <span className="mono-code w-6 text-center text-sm text-flux-400/70">{question.position + 1}</span>

      <div className="min-w-0 flex-1">
        <p className="truncate text-sm text-mist-100">{truncate(question.prompt, 64)}</p>
        <div className="mt-1 flex items-center gap-3 text-xs text-mist-400">
          <span>{question.timerSeconds}s</span>
          <span className="text-saffron-500">{question.pointsMultiplier === 2 ? "×2" : "×1"}</span>
          <Badge tone="neutral" size="sm">
            {LIMITS.optionLabels[question.correctIndex]} correct
          </Badge>
        </div>
      </div>

      <div className="flex items-center gap-1">
        <button
          type="button"
          onClick={onMoveUp}
          disabled={!canMoveUp || busy}
          aria-label="Move up"
          className="rounded-lg p-1.5 text-mist-400 transition-colors hover:text-mist-100 disabled:opacity-30"
        >
          <ChevronUp className="h-4 w-4" />
        </button>
        <button
          type="button"
          onClick={onMoveDown}
          disabled={!canMoveDown || busy}
          aria-label="Move down"
          className="rounded-lg p-1.5 text-mist-400 transition-colors hover:text-mist-100 disabled:opacity-30"
        >
          <ChevronDown className="h-4 w-4" />
        </button>
        <button
          type="button"
          onClick={onEdit}
          aria-label="Edit question"
          className="rounded-lg p-1.5 text-mist-400 transition-colors hover:text-flux-400"
        >
          <Pencil className="h-4 w-4" />
        </button>
        <button
          type="button"
          onClick={onDelete}
          disabled={busy}
          aria-label="Delete question"
          className="rounded-lg p-1.5 text-mist-400 transition-colors hover:text-coral-500 disabled:opacity-30"
        >
          <Trash2 className="h-4 w-4" />
        </button>
      </div>
    </li>
  );
}