import "server-only";
import { headers } from "next/headers";
import type { ActionErrorCode, ActionResult } from "@/lib/types";
import { getHostIdentity, type HostIdentity } from "@/lib/auth";
import { isQuizOwnedBy, isRoomOwnedBy } from "@/lib/ownership";

export class ActionFailure extends Error {
  code: ActionErrorCode;
  constructor(code: ActionErrorCode, message: string) {
    super(message);
    this.code = code;
    this.name = "ActionFailure";
  }
}

/** Defense in depth: proxy already gates these routes, every mutation re-checks. */
export async function requireHost(): Promise<HostIdentity> {
  const host = await getHostIdentity();
  if (!host) {
    throw new ActionFailure("UNAUTHORIZED", "Host session expired.");
  }
  return host;
}

/**
 * Resolve a quiz and assert the signed-in host owns it (H-2).
 *
 * Returns the quiz id, or null when there is no host session, the quiz does not
 * exist, or `created_by` belongs to another account. Callers must treat null as
 * "unauthorized" and never fall back to touching the row.
 */
export async function requireOwnedQuiz(quizId: string): Promise<string | null> {
  const host = await requireHost();
  const owned = await isQuizOwnedBy(quizId, host.id);
  return owned ? quizId : null;
}

/**
 * Resolve a room by code and assert its quiz is owned by the signed-in host
 * (H-2). Returns the room id, or null when unauthorized / not found.
 */
export async function requireOwnedRoom(code: string): Promise<string | null> {
  const host = await requireHost();
  const owned = await isRoomOwnedBy(code, host.id);
  if (!owned) return null;
  return code;
}

export function ok<T>(data: T): ActionResult<T> {
  return { ok: true, data };
}

export function fail<T = never>(
  code: ActionErrorCode,
  error?: string,
): ActionResult<T> {
  return {
    ok: false,
    code,
    error: error ?? MESSAGE_HINTS[code] ?? "Something went wrong. Please try again.",
  };
}

/**
 * Postgres RPCs raise domain codes in the error message (`ROOM_NOT_FOUND`,
 * `STALE_VERSION`, …). Map them to ActionErrorCode.
 */
const PG_MESSAGE_CODES: Record<string, ActionErrorCode> = {
  ROOM_NOT_FOUND: "ROOM_NOT_FOUND",
  ROOM_EXPIRED: "ROOM_EXPIRED",
  ROOM_ALREADY_STARTED: "ROOM_ALREADY_STARTED",
  ROOM_FULL: "ROOM_FULL",
  ROOM_BANNED: "ROOM_BANNED",
  ROOM_CODE_EXHAUSTED: "UNKNOWN",
  NAME_TAKEN: "NAME_TAKEN",
  INVALID_NAME: "VALIDATION",
  INVALID_SESSION: "INVALID_SESSION",
  INVALID_OPTION: "VALIDATION",
  INVALID_TRANSITION: "INVALID_TRANSITION",
  NOT_ACCEPTING_ANSWERS: "INVALID_TRANSITION",
  ALREADY_ANSWERED: "ALREADY_ANSWERED",
  TOO_LATE: "TOO_LATE",
  STALE_VERSION: "STALE_VERSION",
  NO_MORE_QUESTIONS: "NO_MORE_QUESTIONS",
  QUIZ_NOT_FOUND: "NOT_FOUND",
  QUIZ_EMPTY: "QUIZ_EMPTY",
  QUESTIONS_NOT_CONTIGUOUS: "VALIDATION",
  ORDER_LENGTH_MISMATCH: "VALIDATION",
  ORDER_DUPLICATE_IDS: "VALIDATION",
  ORDER_FOREIGN_ID: "VALIDATION",
  QUESTION_MISMATCH: "INVALID_TRANSITION",
  ROOM_ACTIVE: "INVALID_TRANSITION",
};

const MESSAGE_HINTS: Partial<Record<ActionErrorCode, string>> = {
  ROOM_NOT_FOUND: "We couldn't find that room. Check the code.",
  ROOM_EXPIRED: "This room has closed.",
  ROOM_ALREADY_STARTED: "This quiz has already started.",
  ROOM_FULL: "This room is full.",
  ROOM_BANNED: "The host removed you from this room.",
  NAME_TAKEN: "That name is taken. Try another.",
  VALIDATION: "Check your answer and try again.",
  INVALID_SESSION: "Your session could not be restored. Please rejoin.",
  ALREADY_ANSWERED: "You already answered this question.",
  TOO_LATE: "Time's up — waiting for the host.",
  STALE_VERSION: "Refreshing the room…",
  INVALID_TRANSITION: "That action isn't available right now.",
  NO_MORE_QUESTIONS: "That was the last question.",
  QUIZ_EMPTY: "Add at least one question before publishing.",
  NOT_FOUND: "We couldn't find that quiz.",
  UNAUTHORIZED: "Host session expired.",
};

export interface PgErrorLike {
  message?: string;
  code?: string;
  details?: string;
  hint?: string;
}

export function mapPgError(error: PgErrorLike | string | null | undefined): ActionErrorCode {
  if (!error) return "UNKNOWN";
  const message = typeof error === "string" ? error : (error.message ?? "");
  for (const [key, code] of Object.entries(PG_MESSAGE_CODES)) {
    if (message.includes(key)) return code;
  }
  if (error && typeof error !== "string" && error.code === "23505") return "VALIDATION";
  return "UNKNOWN";
}

export function pgErrorMessage(
  error: PgErrorLike | string | null | undefined,
): string {
  if (!error) return "Something went wrong. Please try again.";
  const message = typeof error === "string" ? error : (error.message ?? "");
  const code = mapPgError(error);
  return MESSAGE_HINTS[code] ?? message;
}

export async function clientIp(): Promise<string> {
  try {
    const store = await headers();
    const forwarded = store.get("x-forwarded-for");
    if (forwarded) return forwarded.split(",")[0]!.trim();
    return store.get("x-real-ip") ?? "unknown";
  } catch {
    return "unknown";
  }
}

/** In-memory, per-instance rate limiter (SPEC §13.4). */
export class RateLimiter {
  private buckets = new Map<string, number[]>();

  constructor(
    private readonly limit: number,
    private readonly windowMs: number,
  ) {}

  /** Returns true when the request is allowed. */
  allow(key: string): boolean {
    const now = Date.now();
    const windowStart = now - this.windowMs;
    const hits = (this.buckets.get(key) ?? []).filter((at) => at > windowStart);
    if (hits.length >= this.limit) {
      this.buckets.set(key, hits);
      return false;
    }
    hits.push(now);
    this.buckets.set(key, hits);
    return true;
  }

  reset(key: string): void {
    this.buckets.delete(key);
  }
}

/** Wraps an action so a pg/RPC error never reaches the client as a throw. */
export async function withAction<T>(
  run: () => Promise<ActionResult<T>>,
): Promise<ActionResult<T>> {
  try {
    return await run();
  } catch (err) {
    if (err instanceof ActionFailure) return fail(err.code, err.message);
    console.error("[action]", err);
    return fail("UNKNOWN", "Something went wrong. Please try again.");
  }
}