import { ROOM_CODE_PATTERN } from "./constants";

/** Uppercase, trim and strip every non-digit character. */
export function normalizeRoomCode(input: string | null | undefined): string {
  if (!input) return "";
  return input.replace(/[^0-9]/g, "");
}

export function isValidRoomCode(input: string | null | undefined): boolean {
  const normalized = normalizeRoomCode(input);
  return ROOM_CODE_PATTERN.test(normalized);
}

/** Six digits, zero padded, e.g. "000123". */
export function formatRoomCode(input: string | null | undefined): string {
  return normalizeRoomCode(input).padStart(6, "0").slice(0, 6);
}

/** Local code generator for the UI; the authoritative code comes from Postgres. */
export function generateRoomCode(): string {
  return Math.floor(Math.random() * 1_000_000).toString().padStart(6, "0");
}

export function joinUrl(siteUrl: string, code: string): string {
  return `${siteUrl.replace(/\/$/, "")}/play/${formatRoomCode(code)}`;
}