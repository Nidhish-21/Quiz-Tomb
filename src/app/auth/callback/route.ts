import { NextResponse, type NextRequest } from "next/server";
import { cookies } from "next/headers";
import { NEXT_COOKIE } from "@/lib/constants";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { safeNextPath } from "@/lib/safe-path";

/**
 * Supabase Google OAuth callback (PKCE).
 *
 * Exchanges `?code=` for a session. Any authenticated Google account is
 * accepted — email-domain restrictions were removed with the public-access
 * migration. The destination comes from `?next=`, else the short-lived cookie
 * the sign-in form wrote, else `/host`, so a shared `/play/123456` link opens
 * right away.
 */
export async function GET(request: NextRequest) {
  const { searchParams, origin } = request.nextUrl;
  const code = searchParams.get("code");

  // Read and clear the remembered destination in the same request.
  const store = await cookies();
  const remembered = store.get(NEXT_COOKIE)?.value;
  store.delete(NEXT_COOKIE);
  const next = safeNextPath(searchParams.get("next") ?? remembered);

  if (!code) {
    return NextResponse.redirect(loginUrl(origin, "auth_failed", next));
  }

  const supabase = await createServerSupabaseClient();
  const { data, error } = await supabase.auth.exchangeCodeForSession(code);

  if (error || !data.session) {
    return NextResponse.redirect(loginUrl(origin, "auth_failed", next));
  }

  return NextResponse.redirect(`${origin}${next}`);
}

function loginUrl(origin: string, error: string, next: string): string {
  const params = new URLSearchParams({ error });
  if (next !== "/host") params.set("next", next);
  return `${origin}/host/login?${params.toString()}`;
}