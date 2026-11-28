import type { Metadata } from "next";
import type { ReactNode } from "react";

export const metadata: Metadata = {
  robots: { index: false, follow: false, nocache: true },
};

/** Full-bleed mobile shell for the player arena. Never indexable (SPEC §3.1 / §12.1). */
export default function PlayLayout({ children }: { children: ReactNode }) {
  return (
    <div className="relative flex min-h-dvh flex-col items-center justify-center overflow-hidden">
      <div aria-hidden className="court-lines" />
      {children}
    </div>
  );
}