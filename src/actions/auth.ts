"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { NEXT_COOKIE, NEXT_COOKIE_MAX_AGE } from "@/lib/constants";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { safeNextPath } from "@/lib/safe-path";

/**
 * Remember the requested path (e.g. a shared `/play/123456` link) while the
 * browser is away at Google, so `/auth/callback` can send the user back there.
 * A Server Action is the only place a cookie can be written before that
 * full-page navigation.
 */
export async function rememberNext(next?: string | null): Promise<void> {
  const store = await cookies();
  const destination = safeNextPath(next);
  if (destination === "/host") {
    store.delete(NEXT_COOKIE);
    return;
  }
  store.set(NEXT_COOKIE, destination, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: NEXT_COOKIE_MAX_AGE,
  });
}

/**
 * Sign the current host out of Supabase, clearing the session cookies, and
 * return to the host sign-in screen.
 */
export async function hostSignOut(): Promise<void> {
  const supabase = await createServerSupabaseClient();
  await supabase.auth.signOut();
  redirect("/host/login");
}