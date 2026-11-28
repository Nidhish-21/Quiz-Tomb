import { NextResponse, type NextRequest } from "next/server";
import { cookies } from "next/headers";
import { NEXT_COOKIE } from "@/lib/constants";
import { isAllowedHostEmail } from "@/lib/auth";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { safeNextPath } from "@/lib/safe-path";

/**
 * Supabase Google OAuth callback (PKCE).
 *
 * Exchanges `?code=` for a session, then only lets users whose email domain is
 * in ALLOWED_HOST_DOMAINS through — everyone else is signed straight back out.
 * The destination comes from `?next=`, else the short-lived cookie the sign-in
 * form wrote, else `/host`, so a shared `/play/123456` link opens right away.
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

  // Any domain listed in ALLOWED_HOST_DOMAINS passes, including every
  // *.study.iitm.ac.in subdomain. Note: no `queryParams.hd` is sent to Google,
  // so the hosted-domain restriction stays on our side of the redirect.
  if (!isAllowedHostEmail(data.user?.email)) {
    try {
      // Never leave a disallowed session behind.
      await supabase.auth.signOut();
    } catch {
      // Revoking the refresh token is best-effort; the cookies are still cleared.
    }
    return NextResponse.redirect(loginUrl(origin, "unauthorized_domain", next));
  }

  return NextResponse.redirect(`${origin}${next}`);
}

function loginUrl(origin: string, error: string, next: string): string {
  const params = new URLSearchParams({ error });
  if (next !== "/host") params.set("next", next);
  return `${origin}/host/login?${params.toString()}`;
}