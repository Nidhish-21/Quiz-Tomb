"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { createAdminClient } from "@/lib/supabase/admin";
import { broadcastRoomEvent } from "@/lib/supabase/realtime";
import { getRoomSnapshotData, getHostRoomData } from "@/lib/queries/rooms";
import { transitionSchema } from "@/lib/validation";
import { RateLimiter, clientIp, fail, mapPgError, pgErrorMessage, requireHost, requireOwnedQuiz, requireOwnedRoom, withAction } from "./_helpers";
import type {
  ActionResult,
  AnswerBreakdown,
  FinishedPayload,
  LeaderboardEntry,
  LeaderboardPayload,
  Question,
  QuestionStartedPayload,
  Quiz,
  RevealPayload,
  RoomSnapshot,
} from "@/lib/types";

type RoomAction = "start" | "next" | "reveal" | "leaderboard" | "finish";

const createRoomLimiter = new RateLimiter(10, 60 * 60 * 1000);

const EMPTY_BREAKDOWN: [number, number, number, number] = [0, 0, 0, 0];

function topEntries(snapshot: RoomSnapshot, count: number): LeaderboardEntry[] {
  return (snapshot.leaderboard ?? []).slice(0, count);
}

function buildQuestionStarted(snapshot: RoomSnapshot): QuestionStartedPayload | null {
  const question = snapshot.question;
  if (!question) return null;
  return {
    version: snapshot.room.version,
    question: {
      id: question.id,
      position: question.position,
      prompt: question.prompt,
      imageUrl: question.imageUrl,
      options: question.options,
      timerSeconds: question.timerSeconds,
      pointsMultiplier: question.pointsMultiplier,
      startedAt: question.startedAt,
      endsAt: question.endsAt,
    },
    questionNumber: snapshot.room.currentQuestionIndex + 1,
    totalQuestions: snapshot.room.totalQuestions,
    participantCount: snapshot.room.participantCount,
  };
}

function buildReveal(snapshot: RoomSnapshot): RevealPayload | null {
  const question = snapshot.question;
  if (!question || question.correctIndex === null) return null;
  return {
    version: snapshot.room.version,
    questionId: question.id,
    questionNumber: snapshot.room.currentQuestionIndex + 1,
    totalQuestions: snapshot.room.totalQuestions,
    correctIndex: question.correctIndex,
    explanation: question.explanation ?? "",
    breakdown: question.breakdown ?? EMPTY_BREAKDOWN,
    answeredCount: snapshot.room.answeredCount,
    participantCount: snapshot.room.participantCount,
    leaderboard: topEntries(snapshot, 5),
  };
}

function buildLeaderboard(snapshot: RoomSnapshot): LeaderboardPayload {
  return {
    version: snapshot.room.version,
    questionNumber: snapshot.room.currentQuestionIndex + 1,
    totalQuestions: snapshot.room.totalQuestions,
    leaderboard: topEntries(snapshot, 5),
    isLastQuestion: snapshot.room.currentQuestionIndex + 1 >= snapshot.room.totalQuestions,
  };
}

function buildFinished(snapshot: RoomSnapshot): FinishedPayload {
  return {
    version: snapshot.room.version,
    podium: topEntries(snapshot, 3),
    leaderboard: topEntries(snapshot, 10),
    totalQuestions: snapshot.room.totalQuestions,
    participantCount: snapshot.room.participantCount,
  };
}

interface TransitionSpec {
  action: RoomAction;
  event: string;
  build?: (snapshot: RoomSnapshot) => QuestionStartedPayload | RevealPayload | LeaderboardPayload | FinishedPayload | null;
}

const TRANSITIONS: Record<string, TransitionSpec> = {
  startQuiz: { action: "start", event: "QUESTION_STARTED", build: buildQuestionStarted },
  nextQuestion: { action: "next", event: "QUESTION_STARTED", build: buildQuestionStarted },
  forceReveal: { action: "reveal", event: "REVEAL", build: buildReveal },
  showLeaderboard: { action: "leaderboard", event: "LEADERBOARD", build: buildLeaderboard },
  finishQuiz: { action: "finish", event: "FINISHED", build: buildFinished },
};

async function transition(
  key: keyof typeof TRANSITIONS,
  code: string,
  version: number,
): Promise<ActionResult<RoomSnapshot>> {
  const parsed = transitionSchema.safeParse({ code, version });
  if (!parsed.success) {
    return fail("VALIDATION", "That room code doesn't look right.");
  }

  // The room's quiz must belong to the signed-in host (H-2). Without this, any
  // approved user could start / advance / reveal / close any room code.
  const ownedRoomId = await requireOwnedRoom(parsed.data.code);
  if (!ownedRoomId) {
    return fail<RoomSnapshot>("UNAUTHORIZED", "You can only run rooms for quizzes you created.");
  }

  const admin = createAdminClient();
  const { error } = await admin.rpc("advance_room", {
    p_code: parsed.data.code,
    p_expected_version: parsed.data.version,
    p_action: TRANSITIONS[key].action,
  });
  if (error) {
    return fail<RoomSnapshot>(mapPgError(error), pgErrorMessage(error));
  }

  const snapshot = await getRoomSnapshotData(parsed.data.code, null);
  if (!snapshot) {
    return fail<RoomSnapshot>("ROOM_NOT_FOUND", "This room has closed.");
  }

  const payload = TRANSITIONS[key].build?.(snapshot);
  if (payload) {
    await broadcastRoomEvent(parsed.data.code, TRANSITIONS[key].event, payload);
  }

  revalidatePath(`/host/${parsed.data.code}`);
  revalidatePath("/host");
  return { ok: true, data: snapshot };
}

export async function createRoom(
  quizId: string,
): Promise<ActionResult<{ code: string }>> {
  return withAction(async () => {
    await requireHost();
    // Only the owning host may open a room for this quiz (H-2).
    const ownedQuizId = await requireOwnedQuiz(quizId);
    if (!ownedQuizId) {
      return fail("UNAUTHORIZED", "You can only open rooms for quizzes you created.");
    }

    const ip = await clientIp();
    if (!createRoomLimiter.allow(ip)) {
      return fail("RATE_LIMITED", "Too many rooms created. Try again shortly.");
    }

    const admin = createAdminClient();

    const { data: quiz } = await admin
      .from("quizzes")
      .select("slug, visibility")
      .eq("id", quizId)
      .maybeSingle();
    if (!quiz) return fail("NOT_FOUND", "We couldn't find that quiz.");
    if (quiz.visibility === "draft") {
      return fail("QUIZ_EMPTY", "Publish the quiz before opening a room.");
    }

    let questionCount = 0;
    try {
      const { count } = await admin
        .from("questions")
        .select("*", { count: "exact", head: true })
        .eq("quiz_id", quizId);
      questionCount = count ?? 0;
    } catch (err) {
      console.error("[createRoom] question count failed:", err);
    }
    if (questionCount === 0) {
      return fail("QUIZ_EMPTY", "Add at least one question before opening a room.");
    }

    const { data, error } = await admin.rpc("create_room", { p_quiz_id: quizId });
    if (error) return fail(mapPgError(error), pgErrorMessage(error));
    const code = (data as unknown as { code: string }).code;

    revalidatePath("/host");
    return { ok: true, data: { code } };
  });
}

/** Public quiz pages know the quiz slug, not the id. */
export async function createRoomForSlug(
  slug: string,
): Promise<ActionResult<{ code: string }>> {
  return withAction(async () => {
    await requireHost();

    const admin = createAdminClient();
    const { data, error } = await admin
      .from("quizzes")
      .select("id, visibility")
      .eq("slug", slug)
      .maybeSingle();
    if (error) return fail(mapPgError(error), pgErrorMessage(error));
    if (!data) return fail("NOT_FOUND", "We couldn't find that quiz.");

    // Only the owning host may open a room for this quiz (H-2).
    const ownedQuizId = await requireOwnedQuiz(data.id);
    if (!ownedQuizId) {
      return fail("UNAUTHORIZED", "You can only open rooms for quizzes you created.");
    }

    if (data.visibility === "draft") {
      return fail("QUIZ_EMPTY", "Publish the quiz before opening a room.");
    }

    const { data: room, error: roomError } = await admin.rpc("create_room", {
      p_quiz_id: data.id,
    });
    if (roomError) return fail(mapPgError(roomError), pgErrorMessage(roomError));
    const code = (room as unknown as { code: string }).code;

    revalidatePath("/host");
    return { ok: true, data: { code } };
  });
}

export async function startQuiz(
  code: string,
  version: number,
): Promise<ActionResult<RoomSnapshot>> {
  return withAction(async () => {
    await requireHost();
    return transition("startQuiz", code, version);
  });
}

export async function nextQuestion(
  code: string,
  version: number,
): Promise<ActionResult<RoomSnapshot>> {
  return withAction(async () => {
    await requireHost();
    return transition("nextQuestion", code, version);
  });
}

export async function forceReveal(
  code: string,
  version: number,
): Promise<ActionResult<RoomSnapshot>> {
  return withAction(async () => {
    await requireHost();
    return transition("forceReveal", code, version);
  });
}

export async function showLeaderboard(
  code: string,
  version: number,
): Promise<ActionResult<RoomSnapshot>> {
  return withAction(async () => {
    await requireHost();
    return transition("showLeaderboard", code, version);
  });
}

export async function finishQuiz(
  code: string,
  version: number,
): Promise<ActionResult<RoomSnapshot>> {
  return withAction(async () => {
    await requireHost();
    return transition("finishQuiz", code, version);
  });
}

/**
 * Idempotent. Broadcasts ROOM_CLOSED *first*, then expires the room: the
 * realtime read policy requires `expires_at > now()` (SPEC §10.4).
 */
export async function closeRoom(code: string): Promise<ActionResult> {
  return withAction(async () => {
    await requireHost();
    // Only the owning host may close the room (H-2).
    const ownedRoomId = await requireOwnedRoom(code);
    if (!ownedRoomId) {
      return fail("UNAUTHORIZED", "You can only close rooms for quizzes you created.");
    }

    const admin = createAdminClient();
    await broadcastRoomEvent(code, "ROOM_CLOSED", { reason: "closed_by_host" });

    const { error } = await admin
      .from("rooms")
      .update({ expires_at: new Date().toISOString() })
      .eq("code", code)
      .eq("status", "lobby");

    if (error) return fail(mapPgError(error), pgErrorMessage(error));

    revalidatePath(`/host/${code}`);
    revalidatePath("/host");
    return { ok: true, data: undefined };
  });
}

export async function getHostRoom(
  code: string,
): Promise<ActionResult<{ snapshot: RoomSnapshot; quiz: Quiz; questions: Question[] }>> {
  return withAction(async () => {
    await requireHost();
    // Only the owning host may read the host view of a room (H-2).
    const ownedRoomId = await requireOwnedRoom(code);
    if (!ownedRoomId) {
      return fail("ROOM_NOT_FOUND", "We couldn't find that room.");
    }
    const data = await getHostRoomData(code);
    if (!data) return fail("ROOM_NOT_FOUND", "We couldn't find that room.");
    return { ok: true, data };
  });
}

/** Host live counter during `question`. */
export async function getAnswerBreakdown(
  code: string,
  questionId: string,
): Promise<ActionResult<AnswerBreakdown>> {
  return withAction(async () => {
    await requireHost();
    // Only the owning host may read live answer tallies (H-2).
    const ownedRoomId = await requireOwnedRoom(code);
    if (!ownedRoomId) {
      return fail("ROOM_NOT_FOUND", "This room has closed.");
    }

    const admin = createAdminClient();
    const roomResult = await admin
      .from("rooms")
      .select("id, code")
      .eq("code", code)
      .maybeSingle();
    if (roomResult.error) return fail(mapPgError(roomResult.error), pgErrorMessage(roomResult.error));
    const roomRow = roomResult.data as unknown as { id: string } | null;
    if (!roomRow) return fail("ROOM_NOT_FOUND", "This room has closed.");

    const [questionResult, answersResult, participantsResult] = await Promise.all([
      admin.from("questions").select("correct_index").eq("id", questionId).maybeSingle(),
      admin.from("answers").select("selected_index").eq("question_id", questionId),
      admin
        .from("participants")
        .select("*", { count: "exact", head: true })
        .eq("room_id", roomRow.id),
    ]);

    if (questionResult.error) {
      return fail(mapPgError(questionResult.error), pgErrorMessage(questionResult.error));
    }
    if (!questionResult.data) return fail("NOT_FOUND", "We couldn't find that question.");

    const answeredRows = (answersResult.data ?? []) as unknown as { selected_index: number }[];
    const counts: [number, number, number, number] = [0, 0, 0, 0];
    for (const row of answeredRows) {
      if (row.selected_index >= 0 && row.selected_index <= 3) {
        counts[row.selected_index] += 1;
      }
    }

    return {
      ok: true,
      data: {
        counts,
        correctIndex: ((questionResult.data as unknown as { correct_index: number })
          .correct_index ?? 0) as AnswerBreakdown["correctIndex"],
        answered: answersResult.data?.length ?? 0,
        participants: participantsResult.count ?? 0,
      },
    };
  });
}

/** Used by the public quiz page: start a room server-side and land on the dashboard. */
export async function openRoomForQuiz(quizId: string): Promise<never> {
  const result = await createRoom(quizId);
  if (result.ok) redirect(`/host/${result.data.code}`);
  throw new Error(result.error);
}

export async function refreshHostSnapshot(
  code: string,
): Promise<ActionResult<RoomSnapshot>> {
  return withAction(async () => {
    await requireHost();
    // Only the owning host may refresh this room (H-2).
    const ownedRoomId = await requireOwnedRoom(code);
    if (!ownedRoomId) {
      return fail("ROOM_NOT_FOUND", "This room has closed.");
    }
    const snapshot = await getRoomSnapshotData(code, null);
    if (!snapshot) return fail("ROOM_NOT_FOUND", "This room has closed.");
    return { ok: true, data: snapshot };
  });
}