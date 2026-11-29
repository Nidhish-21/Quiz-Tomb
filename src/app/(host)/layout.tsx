import type { Metadata } from "next";
import type { ReactNode } from "react";
import Link from "next/link";
import { SITE_NAME } from "@/lib/constants";
import { QuizTombMark } from "@/components/layout/quiz-tomb-mark";
import { SignOutButton } from "@/components/host/sign-out-button";

export const metadata: Metadata = {
  robots: { index: false, follow: false, nocache: true },
};

/** Host shell. Never indexable (SPEC §12.1). */
export default function HostLayout({ children }: { children: ReactNode }) {
  return (
    <div className="relative flex min-h-dvh flex-col overflow-x-hidden">
      <header className="border-b border-mist-100/10 bg-arena-950/70 backdrop-blur-xl">
        <div className="mx-auto flex h-14 w-full max-w-6xl items-center justify-between gap-3 px-4 sm:px-6">
          <Link href="/host" className="flex items-center gap-2.5">
            <QuizTombMark className="h-8 w-8" />
            <span className="font-display text-base font-semibold">{SITE_NAME}</span>
            <span className="rounded-full border border-mist-100/20 px-2 py-0.5 text-[0.65rem] tracking-[0.18em] text-mist-400 uppercase">
              Host
            </span>
          </Link>
          <div className="flex items-center gap-3">
            <Link href="/" className="text-xs text-mist-400 transition-colors hover:text-lime-400">
              Exit to site
            </Link>
            <SignOutButton className="px-3 py-1.5 text-xs" />
          </div>
        </div>
      </header>
      <main className="flex-1 min-w-0">{children}</main>
    </div>
  );
}