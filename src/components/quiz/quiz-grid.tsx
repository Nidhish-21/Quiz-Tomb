import Link from "next/link";
import { QuizCard } from "./quiz-card";
import type { Quiz } from "@/lib/types";

export function QuizGrid({ quizzes }: { quizzes: Quiz[] }) {
  if (quizzes.length === 0) {
    return (
      <div className="surface rounded-card p-10 text-center">
        <h3 className="font-display text-xl">No quizzes in this category yet.</h3>
        <p className="mx-auto mt-3 max-w-md text-sm text-mist-400">
          Try another sport, or host your own quiz — a room opens in one click.
        </p>
        <Link
          href="/quizzes"
          className="mt-6 inline-flex rounded-full bg-gradient-flux px-5 py-2.5 text-sm font-semibold text-white shadow-glow-flux"
        >
          See all quizzes
        </Link>
      </div>
    );
  }

  return (
    <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
      {quizzes.map((quiz, index) => (
        <QuizCard key={quiz.id} quiz={quiz} index={index} />
      ))}
    </div>
  );
}