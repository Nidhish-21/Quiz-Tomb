import Link from "next/link";
import { QuizTombMark } from "@/components/layout/quiz-tomb-mark";
import { Container } from "@/components/layout/container";

export default function NotFound() {
  return (
    <div className="relative flex min-h-dvh flex-col items-center justify-center px-4 text-center">
      <div aria-hidden className="court-lines" />
      <Container size="narrow" className="relative">
        <div className="mx-auto flex justify-center">
          <QuizTombMark className="h-14 w-14" />
        </div>
        <p className="mono-code mt-6 text-sm tracking-[0.3em] text-flux-400/80">ERROR 404</p>
        <h1 className="font-display mt-3 text-4xl font-semibold sm:text-5xl">
          This page left the court.
        </h1>
        <p className="mx-auto mt-4 max-w-md text-sm leading-relaxed text-mist-400">
          The room code, quiz, or link you followed doesn&apos;t exist — or it has already closed.
        </p>
        <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
          <Link
            href="/"
            className="btn-sheen inline-flex h-11 items-center rounded-full bg-gradient-flux px-6 text-sm font-semibold text-white shadow-glow-flux"
          >
            Back to home
          </Link>
          <Link
            href="/quizzes"
            className="inline-flex h-11 items-center rounded-full border border-mist-100/25 px-6 text-sm text-mist-100 transition-colors hover:border-flux-400 hover:text-flux-400"
          >
            Browse quizzes
          </Link>
        </div>
      </Container>
    </div>
  );
}