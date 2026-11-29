import "server-only";
import { createAdminClient } from "./supabase/admin";

/**
 * Quiz ownership resolution (H-2).
 *
 * Returns true when `hostId` owns the quiz, claiming legacy rows
 * (`created_by = null`) for the first host that touches them so content
 * created before ownership existed stays editable. The claim is guarded by an
 * `is null` condition, so two hosts racing for the same row cannot both win.
 */
export async function isQuizOwnedBy(quizId: string, hostId: string): Promise<boolean> {
  const admin = createAdminClient();
  const { data, error } = await admin
    .from("quizzes")
    .select("id, created_by")
    .eq("id", quizId)
    .maybeSingle();
  if (error || !data) return false;
  if (data.created_by === hostId) return true;
  if (data.created_by !== null) return false;

  const { data: claimed, error: claimError } = await admin
    .from("quizzes")
    .update({ created_by: hostId })
    .eq("id", quizId)
    .is("created_by", null)
    .select("id")
    .maybeSingle();
  return !claimError && Boolean(claimed);
}

/**
 * Room-level ownership: a room belongs to the host who owns its quiz.
 * Returns the room id, or null when unauthorized / not found.
 */
export async function isRoomOwnedBy(code: string, hostId: string): Promise<boolean> {
  const admin = createAdminClient();
  const { data: room, error } = await admin
    .from("rooms")
    .select("id, quiz_id")
    .eq("code", code)
    .maybeSingle();
  if (error || !room) return false;
  return isQuizOwnedBy(room.quiz_id, hostId);
}