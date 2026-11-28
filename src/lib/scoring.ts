/**
 * Client-side mirror of the Postgres scoring in SPEC §8.
 * Display only — the authoritative number is returned by `submit_answer`.
 */

export interface PointsPreview {
  base: number;
  bonus: number;
  total: number;
}

export function previewPoints(
  elapsedMs: number,
  timerSeconds: number,
  multiplier: 1 | 2,
  streak: number,
): PointsPreview {
  const limit = timerSeconds * 1000;
  const ratio = Math.min(1, Math.max(0, elapsedMs / limit));
  const factor = Math.min(1, Math.max(0.25, 1 - 0.75 * ratio));
  const base = Math.round(1000 * factor) * multiplier;
  // `streak` is the streak *before* this answer.
  const bonus = Math.min(500, Math.max(0, streak * 100));
  return { base, bonus, total: base + bonus };
}

export function streakBonusFor(streak: number): number {
  return Math.min(500, Math.max(0, (streak - 1) * 100));
}