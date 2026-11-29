import Link from "next/link";
import { ArrowRight, Radio, ScanLine, Sparkles, Users } from "lucide-react";
import { CATEGORIES, SITE_DESCRIPTION, SITE_NAME } from "@/lib/constants";
import { getCategoryCounts, getFeaturedQuizzes } from "@/lib/queries/quizzes";
import { getLivePublicRoom } from "@/lib/queries/rooms";
import { QuizGrid } from "@/components/quiz/quiz-grid";
import { SampleQuizPreview } from "@/components/quiz/sample-quiz-preview";
import { Container, Eyebrow, Section, SectionHeading } from "@/components/layout/container";
import { Badge } from "@/components/ui/badge";
import { FadeUp, StaggerGroup, StaggerItem } from "@/components/motion/primitives";
import { formatRoomCode } from "@/lib/room-code";

export const revalidate = 3600;

export const metadata = {
  title: "Quiz Tomb — Live multiplayer quiz nights",
  description: SITE_DESCRIPTION,
  alternates: { canonical: "/" },
};

export default async function HomePage() {
  const [featured, counts, live] = await Promise.all([
    getFeaturedQuizzes(6),
    getCategoryCounts(),
    getLivePublicRoom(),
  ]);

  return (
    <>
      {/* ---------- Hero: staggered reveal + live sample-quiz preview ---------- */}
      <Section className="overflow-hidden pt-16 pb-14 sm:pt-24">
        <div aria-hidden className="court-lines" />
        <div aria-hidden className="court-arc top-[-180px] left-[-80px] h-[520px] w-[520px] opacity-50" />
        <Container className="relative">
          <div className="grid items-center gap-12 lg:grid-cols-[1.05fr_0.95fr] lg:gap-16">
            <StaggerGroup className="text-center lg:text-left">
              <StaggerItem>
                <span className="inline-flex items-center gap-2 rounded-full border border-lime-400/30 bg-lime-400/10 px-3.5 py-1.5 text-xs font-medium text-lime-400">
                  <Radio className="h-3.5 w-3.5" />
                  Live · one link · any device
                </span>
              </StaggerItem>

              <StaggerItem>
                <h1 className="font-display mt-6 text-5xl leading-[0.95] font-semibold sm:text-7xl">
                  The tomb is <span className="text-gradient-lime">open.</span>
                </h1>
              </StaggerItem>

              <StaggerItem>
                <p className="mx-auto mt-6 max-w-xl text-base leading-relaxed text-mist-400 lg:mx-0 sm:text-lg">
                  {SITE_NAME} runs a real-time quiz in your meeting. A host opens a room, shares one
                  link, and every phone in the room competes on a live leaderboard.
                </p>
              </StaggerItem>

              <StaggerItem>
                <div className="mt-9 flex flex-wrap items-center justify-center gap-3 lg:justify-start">
                  <Link
                    href="/quizzes"
                    className="btn-sheen inline-flex h-13 items-center gap-2 rounded-full bg-lime-400 px-7 text-base font-semibold text-arena-950"
                  >
                    Browse quizzes
                    <ArrowRight className="h-5 w-5" />
                  </Link>
                  <Link
                    href="/host/login"
                    className="inline-flex h-13 items-center gap-2 rounded-full border border-mist-100/25 px-7 text-base text-mist-100 transition-colors hover:border-lime-400 hover:text-lime-400"
                  >
                    <Sparkles className="h-5 w-5" />
                    Host a quiz
                  </Link>
                </div>
              </StaggerItem>

              <StaggerItem>
                <dl className="mt-9 flex flex-wrap items-center justify-center gap-x-6 gap-y-2 text-sm text-mist-400 lg:justify-start">
                  {[
                    { label: "Up to", value: "200 players" },
                    { label: "Setup", value: "60 seconds" },
                    { label: "Cost", value: "Free" },
                  ].map((fact) => (
                    <div key={fact.label} className="flex items-baseline gap-2">
                      <dt className="text-xs tracking-[0.18em] uppercase">{fact.label}</dt>
                      <dd className="font-semibold text-mist-100">{fact.value}</dd>
                    </div>
                  ))}
                </dl>
              </StaggerItem>
            </StaggerGroup>

            <FadeUp delay={0.15} className="mx-auto w-full max-w-md lg:max-w-none">
              <SampleQuizPreview />
            </FadeUp>
          </div>
        </Container>
      </Section>

      {/* ---------- Live strip ---------- */}
      {live ? (
        <Container className="relative">
          <Link
            href={`/play/${live.code}`}
            className="surface-raised flex items-center justify-between gap-4 rounded-card p-4 sm:p-5"
          >
            <div className="flex items-center gap-3">
              <span className="relative flex h-3 w-3">
                <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-lime-400 opacity-70" />
                <span className="relative inline-flex h-3 w-3 rounded-full bg-lime-400" />
              </span>
              <div>
                <p className="text-sm font-medium text-mist-100">A room is open · {live.quizTitle}</p>
                <p className="text-xs text-mist-400">Join now before the host starts</p>
              </div>
            </div>
            <div className="flex items-center gap-3">
              <span className="mono-code rounded-xl bg-arena-950/70 px-4 py-2 text-lg font-semibold text-lime-400">
                {formatRoomCode(live.code)}
              </span>
              <ScanLine className="h-5 w-5 text-mist-400" />
            </div>
          </Link>
        </Container>
      ) : null}

      {/* ---------- Featured ---------- */}
      <Section className="pt-0">
        <Container>
          <FadeUp>
            <SectionHeading
              title="Featured quizzes"
              description="Pick a category and open a room. Every quiz here is ready for your next session."
              action={
                <Link
                  href="/quizzes"
                  className="inline-flex items-center gap-2 text-sm text-lime-400 hover:underline"
                >
                  See all quizzes <ArrowRight className="h-4 w-4" />
                </Link>
              }
            />
          </FadeUp>
          <QuizGrid quizzes={featured} />
        </Container>
      </Section>

      {/* ---------- Categories ---------- */}
      <Section className="pt-0">
        <Container>
          <FadeUp>
            <SectionHeading title="Browse by category" description="Five categories, one live quiz tomb." />
          </FadeUp>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {CATEGORIES.map((category) => (
              <Link
                key={category.value}
                href={`/quizzes?category=${category.value}`}
                className="surface group flex flex-col rounded-card p-5 transition-all duration-300 hover:-translate-y-1 hover:border-lime-400/40"
              >
                <div className="flex items-center justify-between">
                  <h3 className="font-display text-xl font-semibold">{category.label}</h3>
                  <Badge tone="neutral" className="bg-arena-950/70">
                    <Users className="h-3 w-3" />
                    {counts[category.value] ?? 0}
                  </Badge>
                </div>
                <p className="mt-2 text-sm leading-relaxed text-mist-400">{category.blurb}</p>
                <span className="mt-4 inline-flex items-center gap-1.5 text-sm text-lime-400 opacity-0 transition-opacity group-hover:opacity-100">
                  Browse <ArrowRight className="h-4 w-4" />
                </span>
              </Link>
            ))}
          </div>
        </Container>
      </Section>

      {/* ---------- How it works ---------- */}
      <Section className="pt-0 pb-24">
        <Container>
          <div className="surface relative overflow-hidden rounded-card p-8 sm:p-12">
            <div aria-hidden className="court-lines opacity-40" />
            <div className="relative">
              <Eyebrow>How it works</Eyebrow>
              <h2 className="font-display mt-3 text-3xl sm:text-4xl">Three steps to a live match.</h2>
              <ol className="mt-8 grid gap-6 sm:grid-cols-3">
                {[
                  { step: "01", title: "Pick a quiz", copy: "Choose from public quizzes or build your own." },
                  { step: "02", title: "Share the code", copy: "One link joins every phone in the room instantly." },
                  { step: "03", title: "Play live", copy: "Answer on your device and climb the live leaderboard." },
                ].map((item) => (
                  <li key={item.step} className="relative">
                    <p className="mono-code text-sm text-lime-400/80">{item.step}</p>
                    <h3 className="font-display mt-2 text-lg font-semibold">{item.title}</h3>
                    <p className="mt-2 text-sm leading-relaxed text-mist-400">{item.copy}</p>
                  </li>
                ))}
              </ol>
            </div>
          </div>
        </Container>
      </Section>
    </>
  );
}