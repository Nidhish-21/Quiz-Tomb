"use client";

import Link from "next/link";
import { useEffect } from "react";
import { QuizTombMark } from "@/components/layout/quiz-tomb-mark";

export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error("[app-error]", error);
  }, [error]);

  return (
    <div className="relative flex min-h-dvh flex-col items-center justify-center px-4 text-center">
      <div aria-hidden className="court-lines" />
      <div className="relative max-w-lg">
        <div className="mx-auto flex justify-center">
          <QuizTombMark className="h-14 w-14" />
        </div>
        <p className="mono-code mt-6 text-sm tracking-[0.3em] text-coral-500/80">SOMETHING BROKE</p>
        <h1 className="font-display mt-3 text-4xl font-semibold">The stream dropped.</h1>
        <p className="mx-auto mt-4 text-sm leading-relaxed text-mist-400">
          Something went wrong on our side. Retry, or head back — your live room keeps running.
        </p>
        {error?.digest ? (
          <p className="mono-code mt-3 text-xs text-mist-400/60">ref {error.digest}</p>
        ) : null}
        <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
          <button
            type="button"
            onClick={reset}
            className="btn-sheen inline-flex h-11 items-center rounded-full bg-gradient-flux px-6 text-sm font-semibold text-white shadow-glow-flux"
          >
            Try again
          </button>
          <Link
            href="/"
            className="inline-flex h-11 items-center rounded-full border border-mist-100/25 px-6 text-sm text-mist-100 transition-colors hover:border-flux-400 hover:text-flux-400"
          >
            Back to home
          </Link>
        </div>
      </div>
    </div>
  );
}