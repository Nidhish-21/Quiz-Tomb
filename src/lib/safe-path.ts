/**
 * Only allow in-site absolute paths; blocks open redirects like `//evil.com`.
 *
 * Backslashes are normalized to forward slashes first, because browsers treat
 * `/\evil.com` and `\\evil.com` as protocol-relative URLs on some redirect
 * surfaces (audit L-1).
 */
export function safeNextPath(next: string | null | undefined): string {
  if (!next) return "/host";
  const path = next.replace(/\\/g, "/");
  if (!path.startsWith("/")) return "/host";
  if (path.startsWith("//")) return "/host";
  return path;
}