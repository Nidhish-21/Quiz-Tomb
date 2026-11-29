"use server";

import { createServerSupabaseClient } from "@/lib/supabase/server";
import { submitAnswerSchema } from "@/lib/validation";
import { fail, mapPgError, pgErrorMessage, withAction } from "./_helpers";
import type { ActionResult, SubmitAnswerResult } from "@/lib/types";

/**
 * The only path to scoring. Never returns `correctIndex`: the player learns the
 * answer at REVEAL (SPEC §10.6).
 */
export async function submitAnswer(input: {
  code: string;
  sessionToken: string;
  questionId: string;
  selectedIndex: 0 | 1 | 2 | 3;
}): Promise<ActionResult<SubmitAnswerResult>> {
  return withAction(async () => {
    const parsed = submitAnswerSchema.safeParse(input);
    if (!parsed.success) {
      return fail<SubmitAnswerResult>("VALIDATION", "That answer couldn't be sent.");
    }

    // `submit_answer` is revoked from anon (M-1): the RPC runs as
    // `authenticated` on the cookie-based client, and the function binds the
    // session token to the signed-in user.
    const supabase = await createServerSupabaseClient();
    const { data, error } = await supabase.rpc("submit_answer", {
      p_code: parsed.data.code,
      p_session_token: parsed.data.sessionToken,
      p_question_id: parsed.data.questionId,
      p_selected_index: parsed.data.selectedIndex,
    });

    if (error) return fail<SubmitAnswerResult>(mapPgError(error), pgErrorMessage(error));
    return { ok: true, data: data as unknown as SubmitAnswerResult };
  });
}