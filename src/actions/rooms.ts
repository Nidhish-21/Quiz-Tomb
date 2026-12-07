"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { createAdminClient } from "@/lib/supabase/admin";
import { broadcastRoomEvent } from "@/lib/supabase/realtime";
import { getRoomSnapshotData, getHostRoomData } from "@/lib/queries/rooms";
import { transitionSchema, roomSettingsSchema, kickPlayerSchema } from "@/lib/validation";
import { RateLimiter, clientIp, fail, mapPgError, pgErrorMessage, requireHost, requireOwnedQuiz, requireOwnedRoom, withAction } from "./_helpers";
import { getApprovedUser } from "@/lib/auth";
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
  RoomSettings,
  RoomSnapshot,
  RosterEntry,
} from "@/lib/types";

type RoomAction = "start" | "next" | "reveal" | "leaderboard" | "finish";

const createRoomLimiter = new RateLimiter(10, 60 * 60 * 1000);
// Auto-advance ticks: at most 1/s/room across all callers (host + players).
const tickRoomLimiter = new RateLimiter(1, 1000);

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

/** Build the `create_room` RPC args, omitting overrides so the quiz default wins. */
function buildCreateRoomArgs(quizId: string, settings?: RoomSettings) {
  if (!settings) return { p_quiz_id: quizId };
  return {
    p_quiz_id: quizId,
    p_auto_advance: settings.autoAdvance,
    p_show_answers: settings.showAnswers,
    p_inter_question_seconds: settings.interQuestionSeconds,
    p_question_seconds: settings.questionSeconds,
  };
}

export async function createRoom(
  quizId: string,
  settings?: RoomSettings,
): Promise<ActionResult<{ code: string }>> {
  return withAction(async () => {
    await requireHost();
    // Only the owning host may open a room for this quiz (H-2).
    const ownedQuizId = await requireOwnedQuiz(quizId);
    if (!ownedQuizId) {
      return fail("UNAUTHORIZED", "You can only open rooms for quizzes you created.");
    }

    const parsedSettings = settings ? roomSettingsSchema.safeParse(settings) : null;
    if (parsedSettings && !parsedSettings.success) {
      return fail("VALIDATION", "Check the room settings.");
    }
    const roomArgs = buildCreateRoomArgs(quizId, parsedSettings?.success ? parsedSettings.data : undefined);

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

    const { data, error } = await admin.rpc("create_room", roomArgs);
    if (error) return fail(mapPgError(error), pgErrorMessage(error));
    const code = (data as unknown as { code: string }).code;

    revalidatePath("/host");
    return { ok: true, data: { code } };
  });
}

/** Public quiz pages know the quiz slug, not the id. */
export async function createRoomForSlug(
  slug: string,
  settings?: RoomSettings,
): Promise<ActionResult<{ code: string }>> {
  return withAction(async () => {
    await requireHost();

    const parsedSettings = settings ? roomSettingsSchema.safeParse(settings) : null;
    if (parsedSettings && !parsedSettings.success) {
      return fail("VALIDATION", "Check the room settings.");
    }
    const roomArgs = buildCreateRoomArgs("", parsedSettings?.success ? parsedSettings.data : undefined);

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
      ...roomArgs,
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

    const [questionResult, answersResult, participantsResult, kickedResult] = await Promise.all([
      admin.from("questions").select("correct_index").eq("id", questionId).maybeSingle(),
      admin.from("answers").select("participant_id, selected_index").eq("question_id", questionId),
      admin
        .from("participants")
        .select("*", { count: "exact", head: true })
        .eq("room_id", roomRow.id)
        .is("kicked_at", null),
      admin
        .from("participants")
        .select("id")
        .eq("room_id", roomRow.id)
        .not("kicked_at", "is", null),
    ]);

    if (questionResult.error) {
      return fail(mapPgError(questionResult.error), pgErrorMessage(questionResult.error));
    }
    if (!questionResult.data) return fail("NOT_FOUND", "We couldn't find that question.");

    // Kicked players leave no trace on any board, tally or breakdown.
    const kickedIds = new Set(
      ((kickedResult.data ?? []) as unknown as { id: string }[]).map((row) => row.id),
    );
    const answeredRows = (answersResult.data ?? []) as unknown as {
      participant_id: string;
      selected_index: number;
    }[];
    const counts: [number, number, number, number] = [0, 0, 0, 0];
    let answered = 0;
    for (const row of answeredRows) {
      if (kickedIds.has(row.participant_id)) continue;
      answered += 1;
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
        answered,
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

/** Host-only: update a room's pacing / answer-display overrides. */
export async function updateRoomSettings(
  code: string,
  settings: RoomSettings,
): Promise<ActionResult<RoomSettings>> {
  return withAction(async () => {
    await requireHost();
    // Only the owning host may change room settings (H-2).
    const ownedRoomId = await requireOwnedRoom(code);
    if (!ownedRoomId) {
      return fail("ROOM_NOT_FOUND", "This room has closed.");
    }

    const parsed = roomSettingsSchema.safeParse(settings);
    if (!parsed.success) return fail("VALIDATION", "Check the room settings.");

    const admin = createAdminClient();
    const { error } = await admin
      .from("rooms")
      .update({
        auto_advance: parsed.data.autoAdvance,
        show_answers: parsed.data.showAnswers,
        inter_question_seconds: parsed.data.interQuestionSeconds,
        question_seconds: parsed.data.questionSeconds,
      })
      .eq("code", code);
    if (error) return fail(mapPgError(error), pgErrorMessage(error));

    revalidatePath(`/host/${code}`);
    return { ok: true, data: parsed.data };
  });
}

/**
 * Host-only kick. Bans the participant from THIS room only: their answers and
 * score stay in the DB but the snapshot excludes them from every board, and
 * join_room / submit_answer reject the session token for this room.
 */
export async function kickPlayer(input: {
  code: string;
  participantId: string;
}): Promise<ActionResult> {
  return withAction(async () => {
    await requireHost();
    // Only the owning host may kick players (H-2).
    const ownedRoomId = await requireOwnedRoom(input.code);
    if (!ownedRoomId) {
      return fail("ROOM_NOT_FOUND", "This room has closed.");
    }

    const parsed = kickPlayerSchema.safeParse(input);
    if (!parsed.success) return fail("VALIDATION", "That player couldn't be removed.");

    const admin = createAdminClient();
    const { data: room } = await admin
      .from("rooms")
      .select("id")
      .eq("code", parsed.data.code)
      .maybeSingle();
    if (!room) return fail("ROOM_NOT_FOUND", "This room has closed.");

    // The participant must belong to this room.
    const { data: participant } = await admin
      .from("participants")
      .select("id, display_name, kicked_at")
      .eq("id", parsed.data.participantId)
      .eq("room_id", (room as unknown as { id: string }).id)
      .maybeSingle();
    if (!participant) return fail("NOT_FOUND", "That player isn't in this room.");

    const { error } = await admin
      .from("participants")
      .update({ kicked_at: new Date().toISOString() })
      .eq("id", parsed.data.participantId);
    if (error) return fail(mapPgError(error), pgErrorMessage(error));

    await broadcastRoomEvent(parsed.data.code, "PARTICIPANT_KICKED", {
      participantId: parsed.data.participantId,
      displayName: (participant as unknown as { display_name: string }).display_name,
    });

    revalidatePath(`/host/${parsed.data.code}`);
    return { ok: true, data: undefined };
  });
}

/**
 * Advance a room if its auto-advance timer is due. Callable by any signed-in
 * user (the host dashboard and every player tick it); the write itself is a
 * service-role RPC and is rate-limited to 1/s/room. Broadcasts the same event
 * the manual transitions emit so clients stay in sync.
 */
export async function tickRoom(code: string): Promise<
  ActionResult<{ changed: boolean; status: string; version: number; currentQuestionIndex: number }>
> {
  return withAction(async () => {
    // Players and the host both tick; a valid session is required.
    const user = await getApprovedUser();
    if (!user) return fail("UNAUTHORIZED", "Sign in to follow this room.");

    if (!tickRoomLimiter.allow(code)) {
      // Not an error the UI needs to surface; just skip this tick.
      return { ok: true, data: { changed: false, status: "", version: 0, currentQuestionIndex: -1 } };
    }

    const admin = createAdminClient();

    // Rate limiting runs first, so the participation check costs at most one
    // lookup burst per second per room instance. Only the owning host and
    // players actually in this room may drive its clock.
    const { data: room } = await admin
      .from("rooms")
      .select("id, quiz_id")
      .eq("code", code)
      .maybeSingle();
    if (!room) return fail("ROOM_NOT_FOUND", "This room has closed.");

    const { data: quiz } = await admin
      .from("quizzes")
      .select("created_by")
      .eq("id", room.quiz_id)
      .maybeSingle();

    let allowed = quiz?.created_by === user.id;
    if (!allowed) {
      const { data: participant } = await admin
        .from("participants")
        .select("id")
        .eq("room_id", room.id)
        .eq("user_id", user.id)
        .is("kicked_at", null)
        .maybeSingle();
      allowed = Boolean(participant);
    }
    if (!allowed) return fail("UNAUTHORIZED", "Join the room to follow it.");

    const { data, error } = await admin.rpc("tick_room", { p_code: code });
    if (error) return fail(mapPgError(error), pgErrorMessage(error));

    const tick = data as unknown as {
      changed: boolean;
      status: string;
      version: number;
      currentQuestionIndex: number;
    };

    if (tick.changed) {
      const snapshot = await getRoomSnapshotData(code, null);
      if (snapshot) {
        if (tick.status === "question") {
          const payload = buildQuestionStarted(snapshot);
          if (payload) await broadcastRoomEvent(code, "QUESTION_STARTED", payload);
        } else if (tick.status === "reveal") {
          const payload = buildReveal(snapshot);
          if (payload) await broadcastRoomEvent(code, "REVEAL", payload);
        } else if (tick.status === "finished") {
          await broadcastRoomEvent(code, "FINISHED", buildFinished(snapshot));
        }
      }
    }

    return { ok: true, data: tick };
  });
}

/** Host-only roster for the kick UI. `online` = seen in the last ~15 s. */
export async function getRoomRoster(code: string): Promise<ActionResult<RosterEntry[]>> {
  return withAction(async () => {
    await requireHost();
    // Only the owning host may see the roster (H-2).
    const ownedRoomId = await requireOwnedRoom(code);
    if (!ownedRoomId) {
      return fail("ROOM_NOT_FOUND", "This room has closed.");
    }

    const admin = createAdminClient();
    const { data: room } = await admin
      .from("rooms")
      .select("id")
      .eq("code", code)
      .maybeSingle();
    if (!room) return fail("ROOM_NOT_FOUND", "This room has closed.");

    const { data, error } = await admin
      .from("participants")
      .select("id, display_name, score, last_seen_at, kicked_at")
      .eq("room_id", (room as unknown as { id: string }).id)
      .is("kicked_at", null)
      .order("score", { ascending: false });
    if (error) return fail(mapPgError(error), pgErrorMessage(error));

    const onlineCutoff = Date.now() - 15_000;
    const roster: RosterEntry[] = ((data ?? []) as unknown as {
      id: string;
      display_name: string;
      score: number;
      last_seen_at: string;
      kicked_at: string | null;
    }[]).map((row) => ({
      participantId: row.id,
      displayName: row.display_name,
      score: row.score,
      online: new Date(row.last_seen_at).getTime() >= onlineCutoff,
      kickedAt: row.kicked_at,
    }));

    return { ok: true, data: roster };
  });
}