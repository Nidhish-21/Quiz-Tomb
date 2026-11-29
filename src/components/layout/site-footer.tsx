import Link from "next/link";
import { CATEGORIES, SITE_NAME, SITE_TAGLINE } from "@/lib/constants";
import { Container } from "./container";
import { QuizTombMark } from "./quiz-tomb-mark";

export function SiteFooter() {
  const year = new Date().getFullYear();
  return (
    <footer className="relative border-t border-mist-100/10 bg-arena-950/60">
      <Container className="grid gap-10 py-12 sm:grid-cols-2 lg:grid-cols-4">
        <div>
          <div className="flex items-center gap-3">
            <QuizTombMark className="h-8 w-8" />
            <span className="font-display text-base font-semibold">{SITE_NAME}</span>
          </div>
          <p className="mt-4 max-w-xs text-sm leading-relaxed text-mist-400">
            {SITE_TAGLINE} One link joins every device in the room.
          </p>
        </div>

        <nav aria-label="Categories">
          <h3 className="text-xs font-semibold tracking-[0.18em] text-mist-400 uppercase">
            Categories
          </h3>
          <ul className="mt-4 space-y-2.5 text-sm">
            {CATEGORIES.map((category) => (
              <li key={category.value}>
                <Link
                  href={`/quizzes?category=${category.value}`}
                  className="text-mist-400 transition-colors hover:text-lime-400"
                >
                  {category.label}
                </Link>
              </li>
            ))}
          </ul>
        </nav>

        <nav aria-label="Play">
          <h3 className="text-xs font-semibold tracking-[0.18em] text-mist-400 uppercase">
            Play
          </h3>
          <ul className="mt-4 space-y-2.5 text-sm">
            <li>
              <Link href="/quizzes" className="text-mist-400 transition-colors hover:text-lime-400">
                Browse quizzes
              </Link>
            </li>
            <li>
              <Link href="/play" className="text-mist-400 transition-colors hover:text-lime-400">
                Join with a code
              </Link>
            </li>
            <li>
              <Link href="/host/login" className="text-mist-400 transition-colors hover:text-lime-400">
                Host sign in
              </Link>
            </li>
          </ul>
        </nav>

        <div>
          <h3 className="text-xs font-semibold tracking-[0.18em] text-mist-400 uppercase">
            How it works
          </h3>
          <ol className="mt-4 space-y-2.5 text-sm text-mist-400">
            <li>Pick a quiz and open a room.</li>
            <li>Share one link in your meeting chat.</li>
            <li>Play live with a podium finish.</li>
          </ol>
        </div>
      </Container>
      <Container className="flex flex-wrap items-center justify-between gap-3 border-t border-mist-100/10 py-6 text-xs text-mist-400">
        <p>
          © {year} Quiz Tomb. {SITE_TAGLINE}
        </p>
        <div className="flex flex-wrap items-center gap-4">
          <nav aria-label="Legal">
            <ul className="flex items-center gap-4">
              <li>
                <Link href="/privacy" className="transition-colors hover:text-lime-400">
                  Privacy
                </Link>
              </li>
              <li>
                <Link href="/terms" className="transition-colors hover:text-lime-400">
                  Terms
                </Link>
              </li>
            </ul>
          </nav>
          <p className="mono-code">TOMB · LIVE</p>
        </div>
      </Container>
    </footer>
  );
}