import Link from "next/link";
import { CATEGORIES } from "@/lib/constants";
import { Container } from "@/components/layout/container";

export default function QuizNotFound() {
  return (
    <Container size="narrow" className="py-24 text-center">
      <p className="mono-code text-sm tracking-[0.3em] text-flux-400/80">404</p>
      <h1 className="font-display mt-3 text-4xl font-semibold">We couldn&apos;t find that quiz.</h1>
      <p className="mx-auto mt-4 max-w-md text-sm leading-relaxed text-mist-400">
        The link may be wrong, or the quiz is still a private draft. Browse a live category instead.
      </p>
      <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
        {CATEGORIES.slice(0, 3).map((category) => (
          <Link
            key={category.value}
            href={`/quizzes?category=${category.value}`}
            className="inline-flex h-11 items-center rounded-full border border-mist-100/25 px-5 text-sm text-mist-100 transition-colors hover:border-flux-400 hover:text-flux-400"
          >
            {category.label}
          </Link>
        ))}
        <Link
          href="/quizzes"
          className="btn-sheen inline-flex h-11 items-center rounded-full bg-gradient-flux px-6 text-sm font-semibold text-white shadow-glow-flux"
        >
          All quizzes
        </Link>
      </div>
    </Container>
  );
}