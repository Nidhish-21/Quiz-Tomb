import { NextResponse, type NextRequest } from "next/server";
import { createServerClient } from "@supabase/ssr";
import { isAllowedHostEmail, safeNextPath } from "@/lib/auth";
import { supabasePublicConfig } from "@/lib/supabase/config";

/** Routes a signed-out (or disallowed-domain) visitor is sent to. */
function redirectToLogin(request: NextRequest, reason: string): NextResponse {
  const url = request.nextUrl.clone();
  url.pathname = "/host/login";
  url.search = `?next=${encodeURIComponent(safeNextPath(request.nextUrl.pathname))}&error=${reason}`;
  return NextResponse.redirect(url);
}

/**
 * Next.js 16 Proxy (replaces middleware.ts).
 * Runs on the Node.js runtime and checks the Supabase Auth session cookie.
 *
 * The same gate protects host routes (`/host`, `/create`, `/edit/*`) and player
 * routes (`/play`, `/play/*`): every route needs a signed-in Supabase user whose
 * email domain is in ALLOWED_HOST_DOMAINS.
 */
export default async function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;

  if (pathname === "/host/login") return NextResponse.next();

  const { url, publishableKey } = supabasePublicConfig();

  // Refreshed tokens must reach both the render and the browser.
  let response = NextResponse.next({ request });

  const supabase = createServerClient(url, publishableKey, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet) {
        try {
          for (const { name, value } of cookiesToSet) {
            request.cookies.set(name, value);
          }
          response = NextResponse.next({ request });
        } catch {
          // Cookie writes are best-effort; getUser() still gates the route.
        }
      },
    },
  });

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return redirectToLogin(request, "auth_required");
  }

  if (!isAllowedHostEmail(user.email)) {
    return redirectToLogin(request, "unauthorized_domain");
  }

  return response;
}

export const config = {
  matcher: [
    "/create/:path*",
    "/edit/:path*",
    "/host/:path*",
    "/play/:path*",
  ],
};