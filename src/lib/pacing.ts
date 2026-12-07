import { LIMITS } from "./constants";
import type { RoomStatus } from "./types";

export interface PacingInput {
  status: RoomStatus;
  autoAdvance: boolean;
  showAnswers: boolean;
  questionEndsAt: string | null;
  revealedAt: string | null;
  interQuestionSeconds: number;
}

export interface PacingTarget {
  /** Server timestamp at which the next automatic transition is due. */
  at: string;
  /** `reveal` = question → reveal; `next` = reveal/end → next question. */
  kind: "reveal" | "next";
}

function plusMs(iso: string, ms: number): string | null {
  const base = Date.parse(iso);
  if (!Number.isFinite(base)) return null;
  return new Date(base + ms).toISOString();
}

/**
 * The next automatic transition, mirroring `tick_room` exactly:
 *
 *   question → (reveal, only when show_answers) → wait gap → next
 *
 * The leaderboard is never a stop on the automatic path. `null` means manual
 * mode (or a phase with nothing to advance to).
 */
export function nextPacingTarget(input: PacingInput): PacingTarget | null {
  if (!input.autoAdvance) return null;

  const gapMs = Math.max(0, input.interQuestionSeconds) * 1000;
  const graceMs = LIMITS.graceMs;

  if (input.status === "question" && input.questionEndsAt) {
    if (input.showAnswers) {
      const at = plusMs(input.questionEndsAt, graceMs);
      return at ? { at, kind: "reveal" } : null;
    }
    const at = plusMs(input.questionEndsAt, graceMs + gapMs);
    return at ? { at, kind: "next" } : null;
  }

  if (input.status === "reveal") {
    const base = input.revealedAt ?? input.questionEndsAt;
    if (!base) return null;
    const at = plusMs(base, gapMs);
    return at ? { at, kind: "next" } : null;
  }

  return null;
}

/** Whole seconds until `at`, or 0 once it has passed. */
export function secondsUntil(at: string | null, now = Date.now()): number {
  if (!at) return 0;
  const target = Date.parse(at);
  if (!Number.isFinite(target)) return 0;
  return Math.max(0, Math.ceil((target - now) / 1000));
}
