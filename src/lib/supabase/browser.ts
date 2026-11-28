"use client";

import { createBrowserClient } from "@supabase/ssr";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "../database.types";
import { supabasePublicConfig } from "./config";

let client: SupabaseClient<Database> | null = null;

/**
 * Singleton browser client.
 *
 * `createBrowserClient` stores the session in cookies, which is what lets the
 * Node proxy, Server Components and Route Handlers read the signed-in host.
 */
export function getBrowserSupabaseClient(): SupabaseClient<Database> {
  if (client) return client;
  const { url, publishableKey } = supabasePublicConfig();
  client = createBrowserClient<Database>(url, publishableKey, {
    realtime: { params: { eventsPerSecond: 20 } },
  });
  return client;
}

/** Kept as an alias for call sites that build a client per component. */
export function createBrowserSupabaseClient(): SupabaseClient<Database> {
  return getBrowserSupabaseClient();
}