import "server-only";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "../database.types";
import { env } from "../env";

let adminClient: SupabaseClient<Database> | null = null;

/**
 * Secret-key client. Bypasses RLS and is only ever used inside server actions or
 * server-only queries, after authorization has passed (SPEC §5.5 / §13.1).
 */
export function createAdminClient(): SupabaseClient<Database> {
  if (adminClient) return adminClient;
  adminClient = createClient<Database>(
    env.NEXT_PUBLIC_SUPABASE_URL,
    env.SUPABASE_SECRET_KEY,
    {
      auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
      global: { headers: { "x-quiz-tomb-client": "admin" } },
    },
  );
  return adminClient;
}

/**
 * Publishable-key (anonymous) server client.
 *
 * Kept for RPCs legitimately granted to `anon` only. The player RPCs
 * (`join_room`, `get_room_snapshot`, `submit_answer`) were moved to the
 * cookie-based `createServerSupabaseClient()` so PostgREST runs them as
 * `authenticated` (audit C-1 / H-1 / M-1), so this client currently has no
 * callers — prefer the authenticated client for anything player-facing.
 */
export function createPublicClient(): SupabaseClient<Database> {
  return createClient<Database>(
    env.NEXT_PUBLIC_SUPABASE_URL,
    env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
    {
      auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
      global: { headers: { "x-quiz-tomb-client": "anon-rpc" } },
    },
  );
}