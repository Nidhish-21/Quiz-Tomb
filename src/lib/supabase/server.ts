import { createServerClient, type CookieOptions } from "@supabase/ssr";
import { cookies } from "next/headers";
import type { Database } from "../database.types";
import { supabasePublicConfig } from "./config";

/**
 * Cookie-based server client for the host session (created per request).
 *
 * The host session is the only Supabase Auth session in the app; players stay
 * fully anonymous and never set a cookie.
 */
export async function createServerSupabaseClient(): Promise<
  ReturnType<typeof createServerClient<Database>>
> {
  const store = await cookies();
  const { url, publishableKey } = supabasePublicConfig();

  return createServerClient<Database>(url, publishableKey, {
    cookies: {
      getAll() {
        return store.getAll();
      },
      setAll(cookiesToSet: { name: string; value: string; options?: CookieOptions }[]) {
        try {
          for (const { name, value, options } of cookiesToSet) {
            store.set(name, value, options);
          }
        } catch {
          // Called from a Server Component: cookies are read-only there and the
          // proxy refresh handles the rest.
        }
      },
    },
  });
}