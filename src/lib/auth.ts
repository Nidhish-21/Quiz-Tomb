import "server-only";
import type { User } from "@supabase/supabase-js";
import { LIMITS } from "./constants";
import { createServerSupabaseClient } from "./supabase/server";

/**
 * Comma-separated list of host email domains, from `ALLOWED_HOST_DOMAINS`.
 *
 * - `study.iitm.ac.in`   → matches that exact domain only
 * - `.study.iitm.ac.in`  → matches that domain and every subdomain
 *                          (`study.iitm.ac.in`, `ds.study.iitm.ac.in`, …)
 */
export function allowedHostDomains(): string[] {
  return (process.env.ALLOWED_HOST_DOMAINS ?? "")
    .split(",")
    .map((entry) => entry.trim().toLowerCase())
    .filter((entry) => entry.length > 0);
}

/**
 * True when the email's domain is an approved host domain.
 *
 * `undefined` / `null` / non-emails are never allowed.
 */
export function isAllowedHostEmail(email?: string | null): boolean {
  if (!email) return false;
  const normalized = email.trim().toLowerCase();
  const at = normalized.lastIndexOf("@");
  if (at < 1) return false;

  const domain = normalized.slice(at + 1);
  if (!domain) return false;

  return allowedHostDomains().some((entry) => {
    if (entry.startsWith(".")) {
      const suffix = entry.slice(1);
      return domain === suffix || domain.endsWith(entry);
    }
    return domain === entry;
  });
}

export interface HostIdentity {
  id: string;
  email: string | null;
  /** Display name seeded from the Google profile (players can still edit it). */
  suggestedName: string;
}

/**
 * The signed-in Supabase user, or null when there is no session, the session
 * is stale, or the email belongs to a domain outside ALLOWED_HOST_DOMAINS.
 *
 * The same check gates hosts (`/host`, `/create`, `/edit/*`) and players
 * (`/play`, `/play/*`): an approved-domain Google account is the only way in.
 *
 * Defense in depth: the proxy redirects first, every mutation re-checks.
 */
export async function getApprovedUser(): Promise<HostIdentity | null> {
  try {
    const supabase = await createServerSupabaseClient();
    const { data, error } = await supabase.auth.getUser();
    if (error || !data.user) return null;
    if (!isAllowedHostEmail(data.user.email)) return null;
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

/** Only allow in-site absolute paths; blocks open redirects like "//evil.com". */
export function safeNextPath(next: string | null | undefined): string {
  if (!next) return "/host";
  if (!next.startsWith("/")) return "/host";
  if (next.startsWith("//")) return "/host";
  return next;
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