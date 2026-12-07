import "server-only";
import { createAdminClient } from "../supabase/admin";
import { getQuizById, getQuestionsForQuiz } from "./quizzes";
import type {
  HostRoomSummary,
  Question,
  Quiz,
  Room,
  RoomPublicInfo,
  RoomSnapshot,
} from "../types";

interface RoomRow {
  id: string;
  code: string;
  quiz_id: string;
  status: string;
  current_question_index: number;
  question_started_at: string | null;
  question_ends_at: string | null;
  version: number;
  created_at: string;
  expires_at: string;
}

function warn(context: string, error: unknown) {
  console.warn(`[rooms] ${context}:`, error instanceof Error ? error.message : error);
}

export function toRoom(row: RoomRow): Room {
  return {
    id: row.id,
    code: row.code,
    quizId: row.quiz_id,
    status: row.status as Room["status"],
    currentQuestionIndex: row.current_question_index,
    questionStartedAt: row.question_started_at,
    questionEndsAt: row.question_ends_at,
    version: row.version,
    createdAt: row.created_at,
    expiresAt: row.expires_at,
  };
}

export async function getRoomPublicInfo(code: string): Promise<RoomPublicInfo | null> {
  try {
    const admin = createAdminClient();
    const { data, error } = await admin.rpc("get_room_public", { p_code: code });
    if (error) throw error;
    return (data as unknown as RoomPublicInfo | null) ?? null;
  } catch (err) {
    warn(`public room ${code}`, err);
    return null;
  }
}

export async function getRoomSnapshotData(
  code: string,
  sessionToken?: string | null,
): Promise<RoomSnapshot | null> {
  try {
    const admin = createAdminClient();
    const { data, error } = await admin.rpc("get_room_snapshot", {
      p_code: code,
      p_session_token: sessionToken ?? null,
    });
    if (error) throw error;
    return (data as unknown as RoomSnapshot | null) ?? null;
  } catch (err) {
    warn(`snapshot ${code}`, err);
    return null;
  }
}

export async function getRoomByCode(code: string): Promise<Room | null> {
  try {
    const admin = createAdminClient();
    const { data, error } = await admin.from("rooms").select("*").eq("code", code).maybeSingle();
    if (error) throw error;
    return data ? toRoom(data as RoomRow) : null;
  } catch (err) {
    warn(`room ${code}`, err);
    return null;
  }
}

export async function getHostRoomData(
  code: string,
): Promise<{ snapshot: RoomSnapshot; quiz: Quiz; questions: Question[] } | null> {
  const snapshot = await getRoomSnapshotData(code, null);
  if (!snapshot) return null;

  const room = await getRoomByCode(code);
  if (!room) return null;

  const [quiz, questions] = await Promise.all([
    getQuizById(room.quizId),
    getQuestionsForQuiz(room.quizId),
  ]);
  if (!quiz) return null;
  return { snapshot, quiz, questions };
}

/** Shared room-row hydration for the host dashboard list. */
async function summarizeActiveRooms(
  admin: ReturnType<typeof createAdminClient>,
  rows: RoomRow[],
): Promise<HostRoomSummary[]> {
  const quizIds = [...new Set(rows.map((row) => row.quiz_id))];

  const quizzes = new Map<string, Quiz>();
  for (const quizId of quizIds) {
    const quiz = await getQuizById(quizId);
    if (quiz) quizzes.set(quizId, quiz);
  }

  const counts = new Map<string, number>();
  await Promise.all(
    rows.map(async (row) => {
      const { count } = await admin
        .from("participants")
        .select("*", { count: "exact", head: true })
        .eq("room_id", row.id)
        .is("kicked_at", null);
      counts.set(row.code, count ?? 0);
    }),
  );

  return rows.map((row) => ({
    code: row.code,
    quizId: row.quiz_id,
    quizTitle: quizzes.get(row.quiz_id)?.title ?? "Deleted quiz",
    status: row.status as HostRoomSummary["status"],
    participantCount: counts.get(row.code) ?? 0,
    createdAt: row.created_at,
    expiresAt: row.expires_at,
  }));
}

/**
 * Active rooms for the host dashboard. Scoped to `hostId` when given, so a
 * host only sees rooms opened for their own quizzes (H-2).
 */
export async function getActiveRooms(hostId?: string): Promise<HostRoomSummary[]> {
  try {
    const admin = createAdminClient();

    let query = admin
      .from("rooms")
      .select("*")
      .neq("status", "finished")
      .gt("expires_at", new Date().toISOString())
      .order("created_at", { ascending: false });

    if (hostId) {
      const { data: ownedQuizzes, error: quizError } = await admin
        .from("quizzes")
        .select("id")
        .eq("created_by", hostId);
      if (quizError) throw quizError;
      const ownedIds = ((ownedQuizzes ?? []) as { id: string }[]).map((row) => row.id);
      if (ownedIds.length === 0) return [];
      query = query.in("quiz_id", ownedIds);
    }

    const { data, error } = await query;
    if (error) throw error;

    return summarizeActiveRooms(admin, (data ?? []) as RoomRow[]);
  } catch (err) {
    warn("active rooms", err);
    return [];
  }
}

export async function getLivePublicRoom(): Promise<{
  code: string;
  quizTitle: string;
} | null> {
  try {
    const admin = createAdminClient();
    const { data, error } = await admin
      .from("rooms")
      .select("code, quiz_id, status")
      .eq("status", "lobby")
      .gt("expires_at", new Date().toISOString())
      .order("created_at", { ascending: false })
      .limit(1);
    if (error) throw error;
    const rows = (data ?? []) as unknown as { code: string; quiz_id: string; status: string }[];
    const row = rows[0];
    if (!row) return null;
    const quiz = await getQuizById(row.quiz_id);
    return { code: row.code, quizTitle: quiz?.title ?? "A live quiz" };
  } catch (err) {
    warn("live room", err);
    return null;
  }
}