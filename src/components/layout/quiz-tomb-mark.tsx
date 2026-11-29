import { useId } from "react";
import { cn } from "@/lib/utils";

/**
 * Quiz Tomb mark: a crisp geometric emblem — an arched tombstone silhouette
 * with a monogram "Q" drawn from a ring, tail and diamond.
 */
export function QuizTombMark({ className }: { className?: string }) {
  const gradientId = useId();
  const stroke = `url(#${gradientId})`;

  return (
    <svg
      viewBox="0 0 48 48"
      role="img"
      aria-label="Quiz Tomb mark"
      className={cn("h-9 w-9", className)}
    >
      <defs>
        <linearGradient id={gradientId} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#b6f36a" />
          <stop offset="100%" stopColor="#ff8a3d" />
        </linearGradient>
      </defs>
      {/* Tombstone slab with an arched crown */}
      <path
        d="M12 44V19a12 12 0 0 1 24 0v25h-6V19a6 6 0 0 0-12 0v25h-6Z"
        fill="#0c1f17"
        stroke={stroke}
        strokeWidth="2.5"
        strokeLinejoin="round"
      />
      {/* Monogram: ring + tail + diamond */}
      <circle cx="24" cy="22" r="7" fill="none" stroke={stroke} strokeWidth="2.5" />
      <path d="M29.2 27.2 33 31" stroke={stroke} strokeWidth="2.5" strokeLinecap="round" />
      <path d="M33 27.5 36.5 31 33 34.5 29.5 31Z" fill="#b6f36a" />
    </svg>
  );
}