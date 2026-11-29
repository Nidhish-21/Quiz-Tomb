"use server";

import { createServerSupabaseClient } from "@/lib/supabase/server";
import { getApprovedUser } from "@/lib/auth";
import { joinRoomSchema, snapshotSchema } from "@/lib/validation";
import { RateLimiter, clientIp, fail, mapPgError, pgErrorMessage, withAction } from "./_helpers";
import type { ActionResult, JoinRoomResult, RoomSnapshot } from "@/lib/types";

// 20 joins / min / IP (SPEC §13.4).
const ipLimiter = new RateLimiter(20, 60 * 1000);
// 1 join / 2 s / room.
const roomLimiter = new RateLimiter(1, 2000);
// Snapshot reads are far more frequent than joins (M-6): 2 reads / s / IP.
const snapshotIpLimiter = new RateLimiter(120, 60 * 1000);
// 120 reads / s / room: a full 200-player room polls ~50/s, so live play keeps
// working while a single-client scrape is still throttled.
const snapshotRoomLimiter = new RateLimiter(240, 2000);

export async function joinRoom(input: {
  code: string;
  displayName: string;
  sessionToken?: string | null;
}): Promise<ActionResult<JoinRoomResult>> {
  return withAction(async () => {
    const parsed = joinRoomSchema.safeParse(input);
    if (!parsed.success) {
      return fail<JoinRoomResult>("VALIDATION", "Use 1–24 characters: letters, numbers, spaces and . _ ' -");
    }

    // The player identity always comes from the server-side Supabase session,
    // never from client input, so one auth user maps to one participant row.
    const player = await getApprovedUser();
    if (!player) {
      return fail<JoinRoomResult>("UNAUTHORIZED", "Sign in to join a room.");
    }

    const ip = await clientIp();
    if (!ipLimiter.allow(ip)) {
      return fail<JoinRoomResult>("RATE_LIMITED", "Too many joins. Wait a moment and try again.");
    }
    if (!roomLimiter.allow(parsed.data.code)) {
      return fail<JoinRoomResult>("RATE_LIMITED", "That room is getting a lot of joins. Try again in 2 seconds.");
    }

    // The cookie-based client carries the player's access token, so PostgREST
    // resolves the role to `authenticated` — `join_room` is revoked from anon.
    const supabase = await createServerSupabaseClient();
    const { data, error } = await supabase.rpc("join_room", {
      p_code: parsed.data.code,
      p_display_name: parsed.data.displayName,
      p_user_id: player.id,
      p_session_token: parsed.data.sessionToken ?? null,
    });

    if (error) return fail<JoinRoomResult>(mapPgError(error), pgErrorMessage(error));
    return { ok: true, data: data as unknown as JoinRoomResult };
  });
}

export async function getSnapshot(input: {
  code: string;
  sessionToken?: string | null;
}): Promise<ActionResult<RoomSnapshot>> {
  return withAction(async () => {
    const parsed = snapshotSchema.safeParse(input);
    if (!parsed.success) {
      return fail<RoomSnapshot>("VALIDATION", "That code doesn't look right.");
    }

    // Authorization lives in the action, not only in the RPC grant (H-1/M-6):
    // an anonymous visitor never reaches `get_room_snapshot`.
    const player = await getApprovedUser();
    if (!player) {
      return fail<RoomSnapshot>("UNAUTHORIZED", "Sign in to follow this room.");
    }

    const ip = await clientIp();
    if (!snapshotIpLimiter.allow(ip)) {
      return fail<RoomSnapshot>("RATE_LIMITED", "Too many refreshes. Wait a moment and try again.");
    }
    if (!snapshotRoomLimiter.allow(parsed.data.code)) {
      return fail<RoomSnapshot>("RATE_LIMITED", "That room is refreshing very fast. Try again in 2 seconds.");
    }

    // `get_room_snapshot` is granted to `authenticated` only, so the RPC must
    // run on the cookie-based client (H-1).
    const supabase = await createServerSupabaseClient();
    const { data, error } = await supabase.rpc("get_room_snapshot", {
      p_code: parsed.data.code,
      p_session_token: parsed.data.sessionToken ?? null,
    });

    if (error) return fail<RoomSnapshot>(mapPgError(error), pgErrorMessage(error));
    if (!data) return fail<RoomSnapshot>("ROOM_NOT_FOUND", "We couldn't find that room. Check the code.");
    return { ok: true, data: data as unknown as RoomSnapshot };
  });
}

export async function leaveRoom(input: {
  code: string;
  sessionToken: string;
}): Promise<ActionResult> {
  return withAction(async () => {
    // Presence `leave`/`sync` already removes the player from the roster; a
    // player's score and answers are always retained (SPEC §6.3).
    const parsed = snapshotSchema.safeParse({ code: input.code, sessionToken: input.sessionToken });
    if (!parsed.success) return fail("VALIDATION", "That code doesn't look right.");
    return { ok: true, data: undefined };
  });
}