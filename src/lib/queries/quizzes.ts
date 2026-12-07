import "server-only";
import { createAdminClient } from "../supabase/admin";
import type {
  CoverTheme,
  Question,
  Quiz,
  SportCategory,
  QuizVisibility,
} from "../types";

interface QuizRow {
  id: string;
  slug: string;
  title: string;
  description: string;
  category: string;
  cover_theme: string;
  visibility: string;
  auto_advance: boolean;
  created_at: string;
  updated_at: string;
  published_at: string | null;
}

interface QuestionRow {
  id: string;
  quiz_id: string;
  position: number;
  prompt: string;
  image_url: string | null;
  options: string[] | null;
  correct_index: number | null;
  explanation: string;
  timer_seconds: number;
  points_multiplier: number;
}

export interface QuestionPreview {
  id: string;
  position: number;
  prompt: string;
  options: [string, string, string, string];
}

function warn(context: string, error: unknown) {
  console.warn(`[queries] ${context}:`, error instanceof Error ? error.message : error);
}

/**
 * Page-level ownership gate (H-2), re-exported from the shared resolver so the
 * host pages and the actions agree on one implementation.
 */
export { isQuizOwnedBy } from "../ownership";

/** Never let an unreachable database break the build. */
async function safe<T>(context: string, run: () => Promise<T>, fallback: T): Promise<T> {
  try {
    return await run();
  } catch (err) {
    warn(context, err);
    return fallback;
  }
}

export function toQuiz(row: QuizRow, questionCount: number): Quiz {
  return {
    id: row.id,
    slug: row.slug,
    title: row.title,
    description: row.description ?? "",
    category: row.category as SportCategory,
    coverTheme: row.cover_theme as CoverTheme,
    visibility: row.visibility as QuizVisibility,
    autoAdvance: row.auto_advance ?? true,
    questionCount,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    publishedAt: row.published_at,
  };
}

function toQuestion(row: QuestionRow): Question {
  const options = (row.options ?? []) as unknown;
  const list = Array.isArray(options) ? (options as string[]) : [];
  const tuple: [string, string, string, string] = [
    list[0] ?? "",
    list[1] ?? "",
    list[2] ?? "",
    list[3] ?? "",
  ];
  return {
    id: row.id,
    quizId: row.quiz_id,
    position: row.position,
    prompt: row.prompt,
    imageUrl: row.image_url,
    options: tuple,
    correctIndex: (row.correct_index ?? 0) as Question["correctIndex"],
    explanation: row.explanation ?? "",
    timerSeconds: row.timer_seconds,
    pointsMultiplier: (row.points_multiplier === 2 ? 2 : 1) as 1 | 2,
  };
}

export function toQuestionPreview(row: QuestionRow): QuestionPreview {
  const question = toQuestion(row);
  return {
    id: question.id,
    position: question.position,
    prompt: question.prompt,
    options: question.options,
  };
}

async function countQuestions(quizId: string): Promise<number> {
  const admin = createAdminClient();
  const { count, error } = await admin
    .from("questions")
    .select("*", { count: "exact", head: true })
    .eq("quiz_id", quizId);
  if (error) throw error;
  return count ?? 0;
}

async function countQuestionSet(quizIds: string[]): Promise<Map<string, number>> {
  const map = new Map<string, number>();
  if (quizIds.length === 0) return map;
  const admin = createAdminClient();
  const { data, error } = await admin.from("questions").select("quiz_id");
  if (!error && data) {
    for (const row of data as { quiz_id: string }[]) {
      map.set(row.quiz_id, (map.get(row.quiz_id) ?? 0) + 1);
    }
  }
  return map;
}

/** Public quiz listing, newest first. */
export async function getPublicQuizzes(category?: SportCategory): Promise<Quiz[]> {
  return safe(
    `public quizzes (${category ?? "all"})`,
    async () => {
      const admin = createAdminClient();
      let query = admin
        .from("quizzes")
        .select("*")
        .eq("visibility", "public")
        .order("published_at", { ascending: false });
      if (category) query = query.eq("category", category);
      const { data, error } = await query;
      if (error) throw error;
      const rows = (data ?? []) as QuizRow[];
      const counts = await countQuestionSet(rows.map((row) => row.id));
      return rows.map((row) => toQuiz(row, counts.get(row.id) ?? 0));
    },
    [],
  );
}

export async function getFeaturedQuizzes(limit = 6): Promise<Quiz[]> {
  const all = await getPublicQuizzes();
  return all.slice(0, limit);
}

export async function getPublicQuizBySlug(slug: string): Promise<Quiz | null> {
  return safe(
    `public quiz ${slug}`,
    async () => {
      const admin = createAdminClient();
      const { data, error } = await admin
        .from("quizzes")
        .select("*")
        .eq("slug", slug)
        .eq("visibility", "public")
        .maybeSingle();
      if (error) throw error;
      if (!data) return null;
      const count = await countQuestions(data.id);
      return toQuiz(data as QuizRow, count);
    },
    null,
  );
}

/** Unlisted quizzes are reachable by direct URL but never indexable. */
export async function getQuizBySlugIncludingUnlisted(slug: string): Promise<Quiz | null> {
  return safe(
    `quiz by slug ${slug}`,
    async () => {
      const admin = createAdminClient();
      const { data, error } = await admin
        .from("quizzes")
        .select("*")
        .eq("slug", slug)
        .neq("visibility", "draft")
        .maybeSingle();
      if (error) throw error;
      if (!data) return null;
      const row = data as QuizRow;
      const count = await countQuestions(row.id);
      return toQuiz(row, count);
    },
    null,
  );
}

export async function getPublicQuizSlugs(): Promise<{ slug: string; updatedAt: string }[]> {
  const all = await getPublicQuizzes();
  return all.map((quiz) => ({ slug: quiz.slug, updatedAt: quiz.updatedAt }));
}

export async function getQuizById(id: string): Promise<Quiz | null> {
  return safe(
    `quiz ${id}`,
    async () => {
      const admin = createAdminClient();
      const { data, error } = await admin
        .from("quizzes")
        .select("*")
        .eq("id", id)
        .maybeSingle();
      if (error) throw error;
      if (!data) return null;
      const row = data as QuizRow;
      const count = await countQuestions(row.id);
      return toQuiz(row, count);
    },
    null,
  );
}

export async function getQuizBySlugForHost(slug: string): Promise<Quiz | null> {
  return safe(
    `host quiz ${slug}`,
    async () => {
      const admin = createAdminClient();
      const { data, error } = await admin
        .from("quizzes")
        .select("*")
        .eq("slug", slug)
        .maybeSingle();
      if (error) throw error;
      if (!data) return null;
      const count = await countQuestions(data.id);
      return toQuiz(data as QuizRow, count);
    },
    null,
  );
}

/** Host-only: full questions including answers. */
export async function getQuestionsForQuiz(quizId: string): Promise<Question[]> {
  return safe(
    `questions for ${quizId}`,
    async () => {
      const admin = createAdminClient();
      const { data, error } = await admin
        .from("questions")
        .select("*")
        .eq("quiz_id", quizId)
        .order("position", { ascending: true });
      if (error) throw error;
      return (data ?? []).map((row) => toQuestion(row as QuestionRow));
    },
    [],
  );
}

/** Public previews: prompts and options only, never the answer. */
export async function getPublicQuestionPreviews(
  quizId: string,
  limit: number,
): Promise<QuestionPreview[]> {
  return safe(
    `previews for ${quizId}`,
    async () => {
      const admin = createAdminClient();
      const { data, error } = await admin
        .from("questions")
        .select("id, position, prompt, options")
        .eq("quiz_id", quizId)
        .order("position", { ascending: true })
        .limit(limit);
      if (error) throw error;
      return (data ?? []).map((row) => toQuestionPreview(row as QuestionRow));
    },
    [],
  );
}

export async function getRelatedQuizzes(quiz: Quiz, limit = 3): Promise<Quiz[]> {
  const all = await getPublicQuizzes(quiz.category);
  return all.filter((item) => item.id !== quiz.id).slice(0, limit);
}

export async function getCategoryCounts(): Promise<Record<SportCategory, number>> {
  const counts: Record<SportCategory, number> = {
    kabaddi: 0,
    cricket: 0,
    football: 0,
    athletics: 0,
    fun_trivia: 0,
  };
  const all = await getPublicQuizzes();
  for (const quiz of all) {
    counts[quiz.category] += 1;
  }
  return counts;
}

/**
 * Host dashboard list. Scoped to `hostId` when given, so a host only ever sees
 * (and manages) their own quizzes (H-2).
 */
export async function getAllQuizzesForHost(hostId?: string): Promise<Quiz[]> {
  return safe(
    "host quiz list",
    async () => {
      const admin = createAdminClient();
      let query = admin.from("quizzes").select("*").order("updated_at", { ascending: false });
      if (hostId) query = query.eq("created_by", hostId);
      const { data, error } = await query;
      if (error) throw error;
      const rows = (data ?? []) as QuizRow[];
      const counts = await countQuestionSet(rows.map((row) => row.id));
      return rows.map((row) => toQuiz(row, counts.get(row.id) ?? 0));
    },
    [],
  );
}

export async function getQuizStats(
  quizId: string,
): Promise<{ questionCount: number; totalSeconds: number }> {
  return safe(
    `stats for ${quizId}`,
    async () => {
      const admin = createAdminClient();
      const { data, error } = await admin
        .from("questions")
        .select("timer_seconds")
        .eq("quiz_id", quizId);
      if (error) throw error;
      const rows = (data ?? []) as { timer_seconds: number }[];
      return {
        questionCount: rows.length,
        totalSeconds: rows.reduce((sum, row) => sum + row.timer_seconds, 0),
      };
    },
    { questionCount: 0, totalSeconds: 0 },
  );
}

export async function getQuizOwnership(quizId: string): Promise<Quiz | null> {
  return getQuizById(quizId);
}