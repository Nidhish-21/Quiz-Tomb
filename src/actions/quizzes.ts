"use server";

import { revalidatePath } from "next/cache";
import { createAdminClient } from "@/lib/supabase/admin";
import {
  importedQuestionsSchema,
  quizInputSchema,
  slugSchema,
  questionInputSchema,
} from "@/lib/validation";
import { LIMITS } from "@/lib/constants";
import { getQuestionsForQuiz } from "@/lib/queries/quizzes";
import type {
  ActionErrorCode,
  ActionResult,
  ImportedQuestion,
  QuestionInput,
  QuizInput,
  QuizVisibility,
} from "@/lib/types";
import { fail, mapPgError, pgErrorMessage, requireHost, requireOwnedQuiz, withAction } from "./_helpers";

function slugify(title: string): string {
  const base = title
    .trim()
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 80);
  return base.length >= 3 ? base : "";
}

async function uniqueSlug(base: string): Promise<string> {
  const admin = createAdminClient();
  const root = base.length >= 3 ? base : "quiz";
  for (let suffix = 1; suffix <= 50; suffix += 1) {
    const candidate = suffix === 1 ? root : `${root}-${suffix}`;
    if (!slugSchema.safeParse(candidate).success) continue;
    const { data } = await admin
      .from("quizzes")
      .select("id")
      .eq("slug", candidate)
      .maybeSingle();
    if (!data) return candidate;
  }
  return `${root}-${Date.now()}`;
}

function revalidateQuizPaths(slug?: string) {
  revalidatePath("/");
  revalidatePath("/quizzes");
  if (slug) {
    revalidatePath(`/quizzes/${slug}`);
  }
}

/** Zod issue list -> first human message. */
function validationMessage(issues: { message: string }[], fallback: string): string {
  const first = issues[0]?.message;
  return first ?? fallback;
}

export async function createQuiz(
  input: QuizInput,
): Promise<ActionResult<{ quizId: string; slug: string }>> {
  return withAction(async () => {
    const host = await requireHost();

    const parsed = quizInputSchema.safeParse(input);
    if (!parsed.success) {
      return fail("VALIDATION", validationMessage(parsed.error.issues, "Check the quiz details."));
    }

    const admin = createAdminClient();
    let total = 0;
    try {
      const { count } = await admin
        .from("quizzes")
        .select("*", { count: "exact", head: true })
        .eq("created_by", host.id);
      total = count ?? 0;
    } catch (err) {
      console.error("[createQuiz] count failed:", err);
    }
    if (total >= LIMITS.maxQuizzes) {
      return fail<{ quizId: string; slug: string }>(
        "VALIDATION",
        `You already have ${LIMITS.maxQuizzes} quizzes. Delete one first.`,
      );
    }

    const slug = await uniqueSlug(slugify(parsed.data.title));
    const { data, error } = await admin
      .from("quizzes")
      .insert({
        slug,
        title: parsed.data.title,
        description: parsed.data.description,
        category: parsed.data.category,
        cover_theme: parsed.data.coverTheme,
        // Every quiz belongs to the host who created it (H-2).
        created_by: host.id,
        // Quiz-level auto-advance default; rooms inherit it unless overridden.
        auto_advance: parsed.data.autoAdvance,
        // New quizzes always start as draft (SPEC §10.3).
        visibility: "draft",
      })
      .select("id, slug")
      .single();

    if (error) return fail(mapPgError(error), pgErrorMessage(error));
    revalidateQuizPaths(slug);
    return { ok: true, data: { quizId: data.id, slug: data.slug } };
  });
}

export async function updateQuiz(
  quizId: string,
  input: QuizInput,
): Promise<ActionResult<{ slug: string }>> {
  return withAction(async () => {
    await requireHost();
    // Only the owning host may edit (H-2).
    const ownedQuizId = await requireOwnedQuiz(quizId);
    if (!ownedQuizId) {
      return fail("UNAUTHORIZED", "You can only edit quizzes you created.");
    }

    const parsed = quizInputSchema.safeParse(input);
    if (!parsed.success) {
      return fail("VALIDATION", validationMessage(parsed.error.issues, "Check the quiz details."));
    }

    const admin = createAdminClient();
    const { data: existing, error: readError } = await admin
      .from("quizzes")
      .select("id, slug, visibility")
      .eq("id", quizId)
      .maybeSingle();
    if (readError) return fail(mapPgError(readError), pgErrorMessage(readError));
    if (!existing) return fail("NOT_FOUND", "We couldn't find that quiz.");

    const visibility = parsed.data.visibility;
    if (visibility === "public") {
      let count = 0;
      try {
        const { count: questionCount } = await admin
          .from("questions")
          .select("*", { count: "exact", head: true })
          .eq("quiz_id", quizId);
        count = questionCount ?? 0;
      } catch (err) {
        console.error("[updateQuiz] question count failed:", err);
      }
      if (count === 0) {
        return fail("QUIZ_EMPTY", "Add at least one question before publishing.");
      }
    }

    const { data, error } = await admin
      .from("quizzes")
      .update({
        title: parsed.data.title,
        description: parsed.data.description,
        category: parsed.data.category,
        cover_theme: parsed.data.coverTheme,
        // Slug is stable once published, to protect SEO.
        visibility,
        auto_advance: parsed.data.autoAdvance,
      })
      .eq("id", quizId)
      .select("slug")
      .single();

    if (error) return fail(mapPgError(error), pgErrorMessage(error));
    revalidateQuizPaths(data.slug);
    return { ok: true, data: { slug: data.slug } };
  });
}

export async function setQuizVisibility(
  quizId: string,
  visibility: QuizVisibility,
): Promise<ActionResult<{ visibility: QuizVisibility }>> {
  return withAction(async () => {
    await requireHost();
    // Only the owning host may publish / unpublish (H-2).
    const ownedQuizId = await requireOwnedQuiz(quizId);
    if (!ownedQuizId) {
      return fail("UNAUTHORIZED", "You can only change quizzes you created.");
    }

    const admin = createAdminClient();
    if (visibility === "public") {
      let count = 0;
      try {
        const { count: questionCount } = await admin
          .from("questions")
          .select("*", { count: "exact", head: true })
          .eq("quiz_id", quizId);
        count = questionCount ?? 0;
      } catch (err) {
        console.error("[setQuizVisibility] question count failed:", err);
      }
      if (count === 0) {
        return fail("QUIZ_EMPTY", "Add at least one question before publishing.");
      }
    }

    const { data, error } = await admin
      .from("quizzes")
      .update({ visibility })
      .eq("id", quizId)
      .select("slug")
      .single();

    if (error) return fail(mapPgError(error), pgErrorMessage(error));
    revalidateQuizPaths(data.slug);
    return { ok: true, data: { visibility } };
  });
}

export async function deleteQuiz(quizId: string): Promise<ActionResult> {
  return withAction(async () => {
    await requireHost();
    // Only the owning host may delete (H-2).
    const ownedQuizId = await requireOwnedQuiz(quizId);
    if (!ownedQuizId) {
      return fail("UNAUTHORIZED", "You can only delete quizzes you created.");
    }

    const admin = createAdminClient();

    let liveRooms = 0;
    try {
      const { count } = await admin
        .from("rooms")
        .select("*", { count: "exact", head: true })
        .eq("quiz_id", quizId)
        .gt("expires_at", new Date().toISOString());
      liveRooms = count ?? 0;
    } catch (err) {
      console.error("[deleteQuiz] room check failed:", err);
    }
    if (liveRooms > 0) {
      return fail(
        "INVALID_TRANSITION" as ActionErrorCode,
        "A room for this quiz is still live. Close it first.",
      );
    }

    const { data: quiz } = await admin
      .from("quizzes")
      .select("slug")
      .eq("id", quizId)
      .maybeSingle();

    const { error } = await admin.from("quizzes").delete().eq("id", quizId);
    if (error) return fail(mapPgError(error), pgErrorMessage(error));
    revalidateQuizPaths(quiz?.slug);
    return { ok: true, data: undefined };
  });
}

export async function duplicateQuiz(
  quizId: string,
): Promise<ActionResult<{ quizId: string }>> {
  return withAction(async () => {
    const host = await requireHost();
    // Only the owning host may duplicate (H-2).
    const ownedQuizId = await requireOwnedQuiz(quizId);
    if (!ownedQuizId) {
      return fail("UNAUTHORIZED", "You can only duplicate quizzes you created.");
    }

    const admin = createAdminClient();
    const { data: source, error: readError } = await admin
      .from("quizzes")
      .select("*")
      .eq("id", quizId)
      .maybeSingle();
    if (readError) return fail(mapPgError(readError), pgErrorMessage(readError));
    if (!source) return fail("NOT_FOUND", "We couldn't find that quiz.");

    const slug = await uniqueSlug(`${source.slug}-copy`);
    const { data: copy, error: insertError } = await admin
      .from("quizzes")
      .insert({
        slug,
        title: `${source.title} (copy)`.slice(0, 120),
        description: source.description,
        category: source.category,
        cover_theme: source.cover_theme,
        // The copy belongs to the host who duplicated it (H-2).
        created_by: host.id,
        visibility: "draft",
      })
      .select("id")
      .single();
    if (insertError) return fail(mapPgError(insertError), pgErrorMessage(insertError));

    const questions = await getQuestionsForQuiz(quizId);
    if (questions.length > 0) {
      const { error: questionError } = await admin.from("questions").insert(
        questions.map((question) => ({
          quiz_id: copy.id,
          position: question.position,
          prompt: question.prompt,
          image_url: question.imageUrl,
          options: question.options,
          correct_index: question.correctIndex,
          explanation: question.explanation,
          timer_seconds: question.timerSeconds,
          points_multiplier: question.pointsMultiplier,
        })),
      );
      if (questionError) return fail(mapPgError(questionError), pgErrorMessage(questionError));
    }

    revalidateQuizPaths(slug);
    return { ok: true, data: { quizId: copy.id } };
  });
}

export async function upsertQuestion(
  quizId: string,
  input: QuestionInput,
  questionId?: string,
): Promise<ActionResult<{ questionId: string }>> {
  return withAction(async () => {
    await requireHost();
    // Only the owning host may edit questions (H-2).
    const ownedQuizId = await requireOwnedQuiz(quizId);
    if (!ownedQuizId) {
      return fail("UNAUTHORIZED", "You can only edit quizzes you created.");
    }

    const parsed = questionInputSchema.safeParse(input);
    if (!parsed.success) {
      return fail("VALIDATION", validationMessage(parsed.error.issues, "Check this question."));
    }

    const admin = createAdminClient();
    const payload = {
      prompt: parsed.data.prompt,
      image_url: parsed.data.imageUrl,
      options: parsed.data.options,
      correct_index: parsed.data.correctIndex,
      explanation: parsed.data.explanation,
      timer_seconds: parsed.data.timerSeconds,
      points_multiplier: parsed.data.pointsMultiplier,
    };

    if (questionId) {
      const { error } = await admin
        .from("questions")
        .update(payload)
        .eq("id", questionId)
        .eq("quiz_id", quizId);
      if (error) return fail(mapPgError(error), pgErrorMessage(error));
      const { data: quiz } = await admin
        .from("quizzes")
        .select("slug")
        .eq("id", quizId)
        .maybeSingle();
      revalidateQuizPaths(quiz?.slug);
      return { ok: true, data: { questionId } };
    }

    let count = 0;
    try {
      const { count: questionCount } = await admin
        .from("questions")
        .select("*", { count: "exact", head: true })
        .eq("quiz_id", quizId);
      count = questionCount ?? 0;
    } catch (err) {
      console.error("[upsertQuestion] count failed:", err);
    }
    if (count >= LIMITS.maxQuestions) {
      return fail("VALIDATION", `A quiz holds at most ${LIMITS.maxQuestions} questions.`);
    }

    const { data, error } = await admin
      .from("questions")
      .insert({ quiz_id: quizId, position: count, ...payload })
      .select("id")
      .single();
    if (error) return fail(mapPgError(error), pgErrorMessage(error));

    const { data: quiz } = await admin
      .from("quizzes")
      .select("slug")
      .eq("id", quizId)
      .maybeSingle();
    revalidateQuizPaths(quiz?.slug);
    return { ok: true, data: { questionId: data.id } };
  });
}

export async function deleteQuestion(questionId: string): Promise<ActionResult> {
  return withAction(async () => {
    await requireHost();

    const admin = createAdminClient();
    const { data: question } = await admin
      .from("questions")
      .select("quiz_id")
      .eq("id", questionId)
      .maybeSingle();
    if (!question) return fail("NOT_FOUND", "We couldn't find that question.");

    // Only the owning host may delete questions (H-2).
    const ownedQuizId = await requireOwnedQuiz(question.quiz_id);
    if (!ownedQuizId) {
      return fail("UNAUTHORIZED", "You can only edit quizzes you created.");
    }

    const { error } = await admin.from("questions").delete().eq("id", questionId);
    if (error) return fail(mapPgError(error), pgErrorMessage(error));

    const { data: quiz } = await admin
      .from("quizzes")
      .select("slug")
      .eq("id", question.quiz_id)
      .maybeSingle();
    revalidateQuizPaths(quiz?.slug);
    return { ok: true, data: undefined };
  });
}

export async function reorderQuestions(
  quizId: string,
  orderedIds: string[],
): Promise<ActionResult> {
  return withAction(async () => {
    await requireHost();
    // Only the owning host may reorder (H-2).
    const ownedQuizId = await requireOwnedQuiz(quizId);
    if (!ownedQuizId) {
      return fail("UNAUTHORIZED", "You can only edit quizzes you created.");
    }

    const parsed = z_orderedIds(orderedIds);
    if (!parsed.ok) return fail("VALIDATION", "That order couldn't be applied.");

    const existing = await getQuestionsForQuiz(quizId);
    if (existing.length !== orderedIds.length) {
      return fail("VALIDATION", "The question list changed. Reload and try again.");
    }
    if (!orderedIds.every((id) => existing.some((question) => question.id === id))) {
      return fail("VALIDATION", "That order couldn't be applied.");
    }

    const admin = createAdminClient();
    const { error } = await admin.rpc("reorder_questions", {
      p_quiz_id: quizId,
      p_ordered_ids: orderedIds,
    });
    if (error) return fail(mapPgError(error), pgErrorMessage(error));

    const { data: row } = await admin
      .from("quizzes")
      .select("slug")
      .eq("id", quizId)
      .maybeSingle();
    revalidateQuizPaths(row?.slug);
    return { ok: true, data: undefined };
  });
}

function z_orderedIds(ids: string[]): { ok: boolean } {
  if (!Array.isArray(ids) || ids.length === 0) return { ok: false };
  return { ok: new Set(ids).size === ids.length };
}

export async function importQuestions(
  quizId: string,
  json: string,
  mode: "append" | "replace",
): Promise<ActionResult<{ imported: number }>> {
  return withAction(async () => {
    await requireHost();
    // Only the owning host may import (H-2).
    const ownedQuizId = await requireOwnedQuiz(quizId);
    if (!ownedQuizId) {
      return fail("UNAUTHORIZED", "You can only edit quizzes you created.");
    }

    let raw: unknown;
    try {
      raw = JSON.parse(json);
    } catch {
      return fail("VALIDATION", "That isn't valid JSON.");
    }

    const parsed = importedQuestionsSchema.safeParse(raw);
    if (!parsed.success) {
      return fail("VALIDATION", validationMessage(parsed.error.issues, "Check the imported questions."));
    }

    const rows = parsed.data as ImportedQuestion[];
    const admin = createAdminClient();

    if (mode === "replace") {
      const { error } = await admin.from("questions").delete().eq("quiz_id", quizId);
      if (error) return fail(mapPgError(error), pgErrorMessage(error));
    }

    let start = 0;
    if (mode === "append") {
      const existing = await getQuestionsForQuiz(quizId);
      if (existing.length + rows.length > LIMITS.maxQuestions) {
        return fail(
          "VALIDATION",
          `A quiz holds at most ${LIMITS.maxQuestions} questions.`,
        );
      }
      start = existing.length;
    } else if (rows.length > LIMITS.maxQuestions) {
      return fail("VALIDATION", `A quiz holds at most ${LIMITS.maxQuestions} questions.`);
    }

    const { error } = await admin.from("questions").insert(
      rows.map((question, index) => ({
        quiz_id: quizId,
        position: start + index,
        prompt: question.prompt,
        image_url: question.imageUrl ?? null,
        options: question.options,
        correct_index: question.correctIndex,
        explanation: question.explanation ?? "",
        timer_seconds: question.timerSeconds ?? 20,
        points_multiplier: question.pointsMultiplier ?? 1,
      })),
    );
    if (error) return fail(mapPgError(error), pgErrorMessage(error));

    const { data: quiz } = await admin
      .from("quizzes")
      .select("slug")
      .eq("id", quizId)
      .maybeSingle();
    revalidateQuizPaths(quiz?.slug);
    return { ok: true, data: { imported: rows.length } };
  });
}