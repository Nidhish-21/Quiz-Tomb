import { cn } from "@/lib/utils";

/** Sportify mark: a stylised court with a live pulse. */
export function SportifyMark({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 48 48"
      role="img"
      aria-label="Sportify mark"
      className={cn("h-9 w-9", className)}
    >
      <defs>
        <linearGradient id="sportify-mark-gradient" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#b6f36a" />
          <stop offset="100%" stopColor="#ff8a3d" />
        </linearGradient>
      </defs>
      <rect x="2.5" y="6.5" width="43" height="33" rx="10" fill="#0c1f17" stroke="url(#sportify-mark-gradient)" strokeWidth="2" />
      <rect x="21" y="6.5" width="6" height="33" fill="url(#sportify-mark-gradient)" opacity="0.5" />
      <circle cx="24" cy="23" r="6.5" fill="none" stroke="url(#sportify-mark-gradient)" strokeWidth="2" />
      <circle cx="24" cy="23" r="2.4" fill="#b6f36a" />
    </svg>
  );
}