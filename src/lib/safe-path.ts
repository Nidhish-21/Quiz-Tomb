/** Only allow in-site absolute paths; blocks open redirects like "//evil.com". */
export function safeNextPath(next: string | null | undefined): string {
  if (!next) return "/host";
  if (!next.startsWith("/")) return "/host";
  if (next.startsWith("//")) return "/host";
  return next;
}