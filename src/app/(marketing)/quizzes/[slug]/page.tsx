import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { HelpCircle, Timer } from "lucide-react";
import {
  getPublicQuestionPreviews,
  getPublicQuizSlugs,
  getQuizBySlugIncludingUnlisted,
  getQuizStats,
  getRelatedQuizzes,
} from "@/lib/queries/quizzes";
import { quizJsonLd, quizMetadata } from "@/lib/seo";
import { QuizHero } from "@/components/quiz/quiz-hero";
import { QuizFacts } from "@/components/quiz/quiz-facts";
import { QuizCard } from "@/components/quiz/quiz-card";
import { JsonLd } from "@/components/seo/json-ld";
import { Badge } from "@/components/ui/badge";
import { Container, Section, SectionHeading } from "@/components/layout/container";
import { CATEGORY_LABELS } from "@/lib/constants";

export const revalidate = 3600;

export async function generateStaticParams() {
  const slugs = await getPublicQuizSlugs();
  return slugs.map((quiz) => ({ slug: quiz.slug }));
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const quiz = await getQuizBySlugIncludingUnlisted(slug);
  if (!quiz) return { title: "Quiz not found", robots: { index: false, follow: false } };
  return quizMetadata(quiz);
}

export default async function QuizPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const quiz = await getQuizBySlugIncludingUnlisted(slug);
  if (!quiz) notFound();

  const [stats, previews, related] = await Promise.all([
    getQuizStats(quiz.id),
    getPublicQuestionPreviews(quiz.id, 3),
    getRelatedQuizzes(quiz, 3),
  ]);

  return (
    <div className="py-10 sm:py-14">
      <Container>
        <QuizHero quiz={quiz} totalSeconds={stats.totalSeconds} />

        <div className="mt-8">
          <QuizFacts quiz={quiz} totalSeconds={stats.totalSeconds} />
        </div>

        {/* ---------- Blurred preview: no answers in the HTML ---------- */}
        <Section className="py-12">
          <div className="mb-8 flex flex-wrap items-end justify-between gap-4">
            <div>
              <h2 className="font-display text-2xl sm:text-3xl">What you&apos;ll play</h2>
              <p className="mt-2 text-sm text-mist-400">
                A taste of the questions. Answers stay hidden until you play live.
              </p>
            </div>
            <Badge tone="neutral" className="bg-arena-950/70">
              {CATEGORY_LABELS[quiz.category]}
            </Badge>
          </div>

          {previews.length === 0 ? (
            <div className="surface rounded-card p-8 text-center text-sm text-mist-400">
              This quiz has no questions yet.
            </div>
          ) : (
            <div className="relative">
              <ol className="space-y-4">
                {previews.map((question, index) => (
                  <li key={question.id} className="surface relative overflow-hidden rounded-card p-5">
                    <div className="flex items-start gap-3">
                      <span className="mono-code mt-0.5 text-xs text-lime-400/70">
                        Q{index + 1}
                      </span>
                      <p className="text-base leading-relaxed text-mist-100">{question.prompt}</p>
                    </div>
                    <ul className="mt-4 grid gap-2 sm:grid-cols-2">
                      {question.options.map((option, optionIndex) => (
                        <li
                          key={optionIndex}
                          className="flex items-center gap-2 rounded-xl border border-mist-100/10 bg-arena-950/50 px-3 py-2 text-sm text-mist-400"
                        >
                          <span className="mono-code text-xs text-mist-400">
                            {String.fromCharCode(65 + optionIndex)}
                          </span>
                          <span className="blur-[5px] select-none">{option}</span>
                        </li>
                      ))}
                    </ul>
                    {/* veil over the whole card so nothing is gameable from the source */}
                    <div className="pointer-events-none absolute inset-0 flex items-center justify-center bg-arena-950/10 backdrop-blur-[2px]">
                      <span className="rounded-full border border-lime-400/40 bg-arena-950/80 px-3 py-1 text-xs font-medium text-lime-400">
                        Play to reveal
                      </span>
                    </div>
                  </li>
                ))}
              </ol>
            </div>
          )}

          <div className="mt-6 flex flex-wrap items-center gap-4 text-xs text-mist-400">
            <span className="inline-flex items-center gap-1.5">
              <HelpCircle className="h-3.5 w-3.5" />
              {quiz.questionCount} questions
            </span>
            <span className="inline-flex items-center gap-1.5">
              <Timer className="h-3.5 w-3.5" />
              ~{Math.max(2, Math.ceil(stats.totalSeconds / 60))} min
            </span>
          </div>
        </Section>

        {/* ---------- Related ---------- */}
        {related.length > 0 ? (
          <Section className="pt-0">
            <SectionHeading title="More in this category" />
            <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
              {related.map((item) => (
                <QuizCard key={item.id} quiz={item} />
              ))}
            </div>
            <div className="mt-8 text-center">
              <Link
                href="/quizzes"
                className="inline-flex h-11 items-center rounded-full border border-mist-100/25 px-6 text-sm text-mist-100 transition-colors hover:border-lime-400 hover:text-lime-400"
              >
                Browse all quizzes
              </Link>
            </div>
          </Section>
        ) : null}
      </Container>

      <JsonLd data={quizJsonLd(quiz, stats.questionCount || quiz.questionCount, stats.totalSeconds)} />
    </div>
  );
}