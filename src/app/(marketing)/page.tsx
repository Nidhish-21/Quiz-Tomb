import Link from "next/link";
import { ArrowRight, Radio, ScanLine, Sparkles } from "lucide-react";
import { CATEGORIES, LIMITS, SITE_DESCRIPTION, SITE_NAME } from "@/lib/constants";
import { getCategoryCounts, getFeaturedQuizzes } from "@/lib/queries/quizzes";
import { getLivePublicRoom } from "@/lib/queries/rooms";
import { QuizGrid } from "@/components/quiz/quiz-grid";
import { SampleQuizPreview } from "@/components/quiz/sample-quiz-preview";
import { CategoryTile } from "@/components/quiz/category-tile";
import { HowItWorks } from "@/components/quiz/how-it-works";
import { TesseractHero } from "@/components/tesseract/tesseract-hero";
import { HeroCta, PulseSurface } from "@/components/layout/hero-interactive";
import { Container, Eyebrow, Section, SectionHeading } from "@/components/layout/container";
import { FadeUp, StaggerGroup, StaggerItem } from "@/components/motion/primitives";
import { ScrollReveal } from "@/components/ScrollReveal";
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
      {/* ================= Hero — VERY HIGH intensity =================
          The cosmic environment stays quiet; the multicoloured Tesseract
          carries the energy. The layout layer is pointer-events:none so a drag
          on the open canvas orbits the 4D core, while the copy, the CTAs and
          the sample card stay fully clickable. */}
      <Section className="hero-stage overflow-hidden pt-16 pb-14 sm:pt-24">
        <TesseractHero />
        <div aria-hidden className="court-lines" />
        <div aria-hidden className="court-arc top-[-180px] left-[-80px] h-[520px] w-[520px] opacity-50" />
        <div aria-hidden className="section-glow" />

        <div className="hero-foot" aria-hidden />

        <Container className="relative z-10 pointer-events-auto">
          <div className="grid items-center gap-12 lg:grid-cols-[1.05fr_0.95fr] lg:gap-16">
            <StaggerGroup className="text-center lg:text-left">
              <StaggerItem>
                <span className="inline-flex items-center gap-2 rounded-full border border-flux-400/30 bg-flux-400/10 px-3.5 py-1.5 text-xs font-medium text-flux-400">
                  <Radio className="h-3.5 w-3.5" />
                  Live · one link · any device
                </span>
              </StaggerItem>

              <StaggerItem>
                <h1 className="font-display mt-6 text-5xl leading-[0.95] font-semibold sm:text-7xl">
                  The tomb is <span className="text-gradient-cosmic">open.</span>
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
                  <HeroCta href="/quizzes">
                    Browse quizzes
                    <ArrowRight className="h-5 w-5" />
                  </HeroCta>
                  <HeroCta href="/host/login" variant="secondary">
                    <Sparkles className="h-5 w-5" />
                    Host a quiz
                  </HeroCta>
                </div>
              </StaggerItem>

              <StaggerItem>
                <dl className="mt-9 flex flex-wrap items-center justify-center gap-x-6 gap-y-2 text-sm text-mist-400 lg:justify-start">
                  {[
                    { label: "Up to", value: `${LIMITS.maxParticipants} players` },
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

            <PulseSurface className="mx-auto w-full max-w-md lg:max-w-none">
              <FadeUp delay={0.15}>
                <SampleQuizPreview />
              </FadeUp>
            </PulseSurface>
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
                <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-neon-400 opacity-70" />
                <span className="relative flex h-3 w-3 rounded-full bg-neon-400" />
              </span>
              <div>
                <p className="text-sm font-medium text-mist-100">A room is open · {live.quizTitle}</p>
                <p className="text-xs text-mist-400">Join now before the host starts</p>
              </div>
            </div>
            <div className="flex items-center gap-3">
              <span className="mono-code rounded-xl bg-arena-950/70 px-4 py-2 text-lg font-semibold text-flux-400">
                {formatRoomCode(live.code)}
              </span>
              <ScanLine className="h-5 w-5 text-mist-400" />
            </div>
          </Link>
        </Container>
      ) : null}

      {/* ================= Featured — MEDIUM-HIGH ================= */}
      <Section className="relative overflow-hidden pt-0">
        <div aria-hidden className="grid-veil" />
        <span aria-hidden className="display-echo">
          Lobby
        </span>
        <div aria-hidden className="section-glow" />
        <Container className="relative">
          <ScrollReveal>
            <SectionHeading
              title="Featured quizzes"
              description="Pick a category and open a room. Every quiz here is ready for your next session."
              action={
                <Link
                  href="/quizzes"
                  className="inline-flex items-center gap-2 text-sm text-flux-400 hover:underline"
                >
                  See all quizzes <ArrowRight className="h-4 w-4" />
                </Link>
              }
            />
          </ScrollReveal>
          <ScrollReveal className="mt-4">
            <QuizGrid quizzes={featured} />
          </ScrollReveal>
        </Container>
        <div aria-hidden className="section-divider absolute inset-x-0 bottom-0" />
      </Section>

      {/* ================= Categories — MEDIUM-HIGH ================= */}
      <Section className="relative overflow-hidden pt-0">
        <div aria-hidden className="grid-veil" />
        <span aria-hidden className="display-echo">
          Arenas
        </span>
        <div aria-hidden className="section-glow" />
        <Container className="relative">
          <ScrollReveal>
            <SectionHeading
              title="Browse by category"
              description="Five categories, one live quiz tomb."
            />
          </ScrollReveal>
          <ScrollReveal className="mt-6">
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {CATEGORIES.map((category) => (
                <CategoryTile
                  key={category.value}
                  value={category.value}
                  label={category.label}
                  blurb={category.blurb}
                  count={counts[category.value] ?? 0}
                />
              ))}
            </div>
          </ScrollReveal>
        </Container>
        <div aria-hidden className="section-divider absolute inset-x-0 bottom-0" />
      </Section>

      {/* ================= How it works — MEDIUM ================= */}
      <Section className="relative overflow-hidden pt-0 pb-24">
        <div aria-hidden className="grid-veil" />
        <span aria-hidden className="display-echo">
          Live
        </span>
        <Container className="relative">
          <ScrollReveal>
            <div className="mb-12 max-w-2xl">
              <Eyebrow>How it works</Eyebrow>
              <h2 className="font-display mt-3 text-3xl sm:text-4xl">Three steps to a live match.</h2>
              <p className="mt-3 text-sm leading-relaxed text-mist-400">
                No installs, no sign-up for players. One link turns a room of phones into a live
                scoreboard.
              </p>
            </div>
          </ScrollReveal>
          <ScrollReveal className="mt-12">
            <HowItWorks />
          </ScrollReveal>
        </Container>
      </Section>
    </>
  );
}