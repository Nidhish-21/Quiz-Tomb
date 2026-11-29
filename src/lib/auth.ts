import "server-only";
import type { User } from "@supabase/supabase-js";
import { LIMITS } from "./constants";
import { createServerSupabaseClient } from "./supabase/server";

export interface HostIdentity {
  id: string;
  email: string | null;
  /** Display name seeded from the Google profile (players can still edit it). */
  suggestedName: string;
}

/**
 * The signed-in Supabase user, or null when there is no session or the session
 * is stale.
 *
 * The same check gates hosts (`/host`, `/create`, `/edit/*`) and players
 * (`/play`, `/play/*`): any authenticated Google account is the only way in.
 * Email-domain restrictions were removed — the Google account itself is the
 * credential (audit fix: public-access migration).
 *
 * Defense in depth: the proxy redirects first, every mutation re-checks.
 */
export async function getApprovedUser(): Promise<HostIdentity | null> {
  try {
    const supabase = await createServerSupabaseClient();
    const { data, error } = await supabase.auth.getUser();
    if (error || !data.user) return null;
    return {
      id: data.user.id,
      email: data.user.email ?? null,
      suggestedName: suggestedDisplayName(data.user),
    };
  } catch {
    return null;
  }
}

/** Kept as the host-facing alias of `getApprovedUser`. */
export async function getHostIdentity(): Promise<HostIdentity | null> {
  return getApprovedUser();
}

/**
 * Only allow in-site absolute paths; blocks open redirects like `//evil.com`
 * and backslash-smuggled `/\evil.com`.
 *
 * Backslashes are normalized to forward slashes first, because some redirect
 * surfaces treat `/\evil.com` as protocol-relative (audit L-1).
 */
export function safeNextPath(next: string | null | undefined): string {
  if (!next) return "/host";
  const path = next.replace(/\\/g, "/");
  if (!path.startsWith("/")) return "/host";
  if (path.startsWith("//")) return "/host";
  return path;
}

/** Characters a display name may keep (mirrors `displayNameSchema`). */
const NAME_ALLOWED = /[^\p{L}\p{N} ._'-]+/gu;

/** Strip control characters, collapse whitespace, cap at `LIMITS.maxName`. */
export function sanitizeDisplayName(raw: string): string {
  const cleaned = raw
    .replace(/[\u0000-\u001F\u007F]+/g, "")
    .replace(NAME_ALLOWED, "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, LIMITS.maxName);
  return cleaned;
}

/**
 * Display name seeded from the Google profile: `user_metadata.full_name`, then
 * the email prefix. The player can still edit it before joining.
 */
export function suggestedDisplayName(
  user: Pick<User, "email" | "user_metadata"> | null | undefined,
): string {
  const metadata = (user?.user_metadata ?? {}) as Record<string, unknown>;
  const fullName =
    typeof metadata.full_name === "string"
      ? metadata.full_name
      : typeof metadata.name === "string"
        ? metadata.name
        : "";
  const emailPrefix = user?.email?.split("@")[0] ?? "";
  return sanitizeDisplayName(fullName) || sanitizeDisplayName(emailPrefix);
}