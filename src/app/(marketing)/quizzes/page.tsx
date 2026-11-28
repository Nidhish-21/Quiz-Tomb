import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { CATEGORIES, SITE_NAME } from "@/lib/constants";
import { getCategoryCounts, getPublicQuizzes } from "@/lib/queries/quizzes";
import { CategoryFilter } from "@/components/quiz/category-filter";
import { QuizGrid } from "@/components/quiz/quiz-grid";
import { Container, SectionHeading } from "@/components/layout/container";
import type { SportCategory } from "@/lib/types";

export const revalidate = 3600;

const CATEGORY_VALUES = new Set<string>(CATEGORIES.map((category) => category.value));
const CATEGORY_LABELS = new Map(CATEGORIES.map((category) => [category.value, category.label]));

function asSingle(value: string | string[] | undefined): string | undefined {
  if (Array.isArray(value)) return value[0];
  return value;
}

export async function generateMetadata({
  searchParams,
}: {
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>;
}): Promise<Metadata> {
  const params = await searchParams;
  const category = asSingle(params.category);
  const active = category && CATEGORY_VALUES.has(category) ? (category as SportCategory) : undefined;

  const base: Metadata = {
    title: "Live quizzes",
    description: `Browse every ${SITE_NAME} quiz by category and open a live room in one click.`,
    alternates: { canonical: "/quizzes" },
    openGraph: {
      type: "website",
      url: "/quizzes",
      title: "Live quizzes · Sportify Arena",
      description: "Browse live sport quizzes by category.",
      siteName: SITE_NAME,
    },
  };

  if (active) {
    const label = CATEGORY_LABELS.get(active) ?? active;
    return {
      ...base,
      title: `${label} quizzes`,
      description: `Live ${label.toLowerCase()} quizzes on Sportify Arena. Open a room and play.`,
      // `?category=` canonicalises to /quizzes (SPEC §12.1).
      alternates: { canonical: "/quizzes" },
    };
  }
  return base;
}

export default async function QuizzesPage({
  searchParams,
}: {
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>;
}) {
  const params = await searchParams;
  const raw = asSingle(params.category);

  let category: SportCategory | undefined;
  if (raw !== undefined && raw !== "") {
    if (!CATEGORY_VALUES.has(raw)) notFound();
    category = raw as SportCategory;
  }

  const [quizzes, counts] = await Promise.all([
    getPublicQuizzes(category),
    getCategoryCounts(),
  ]);

  const total = Object.values(counts).reduce((sum, value) => sum + value, 0);

  return (
    <div className="py-12 sm:py-16">
      <Container>
        <SectionHeading
          title={category ? `${CATEGORY_LABELS.get(category) ?? "Quiz"} quizzes` : "All quizzes"}
          description={
            category
              ? `Live quizzes in this category. Open a room and play with your room.`
              : "Every public live quiz, ready to drop into your next session."
          }
          action={
            <span className="text-sm text-mist-400">
              {quizzes.length} {quizzes.length === 1 ? "quiz" : "quizzes"}
            </span>
          }
        />

        <div className="mb-8">
          <CategoryFilter active={category} counts={counts} total={total} />
        </div>

        <QuizGrid quizzes={quizzes} />
      </Container>
    </div>
  );
}