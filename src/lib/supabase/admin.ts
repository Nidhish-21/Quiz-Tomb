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
      global: { headers: { "x-sportify-client": "admin" } },
    },
  );
  return adminClient;
}

/** Publishable-key server client: used by join_room / submit_answer / snapshot RPCs. */
export function createPublicClient(): SupabaseClient<Database> {
  return createClient<Database>(
    env.NEXT_PUBLIC_SUPABASE_URL,
    env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
    {
      auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
      global: { headers: { "x-sportify-client": "anon-rpc" } },
    },
  );
}