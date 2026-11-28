"use client";

import { useState } from "react";
import { AlertTriangle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { SportifyMark } from "@/components/layout/sportify-mark";
import { getBrowserSupabaseClient } from "@/lib/supabase/browser";
import { rememberNext } from "@/actions/auth";

export function LoginForm({
  next,
  error,
}: {
  next?: string;
  error?: string;
}) {
  const [pending, setPending] = useState(false);
  const [oauthError, setOauthError] = useState<string | null>(null);

  async function signInWithGoogle() {
    setPending(true);
    setOauthError(null);
    try {
      // Remember the requested path (a shared /play/123456 link, /create, …)
      // before the full-page navigation to Google: the browser never comes
      // back to this page, so a cookie is the reliable carrier.
      await rememberNext(next ?? null);

      const supabase = getBrowserSupabaseClient();
      // No `queryParams.hd` is sent: Google's hosted-domain filter would block
      // every *.study.iitm.ac.in subdomain, so the domain check happens in
      // /auth/callback instead.
      const { error } = await supabase.auth.signInWithOAuth({
        provider: "google",
        options: { redirectTo: `${window.location.origin}/auth/callback` },
      });

      if (error) {
        setOauthError(error.message);
        setPending(false);
      }
      // On success the browser leaves for Google and returns to /auth/callback.
    } catch (err) {
      setOauthError(err instanceof Error ? err.message : "Could not reach Google.");
      setPending(false);
    }
  }

  return (
    <div className="surface w-full max-w-sm p-6">
      <div className="flex flex-col items-center text-center">
        <SportifyMark className="h-11 w-11" />
        <h1 className="font-display mt-4 text-2xl font-semibold">Host sign in</h1>
        <p className="mt-2 text-sm text-mist-400">
          Sign in with your institute Google account to open the dashboard.
        </p>
      </div>

      {error ? <ErrorBanner message={error} /> : null}

      <Button
        type="button"
        size="lg"
        className="mt-6 w-full"
        loading={pending}
        disabled={pending}
        onClick={() => void signInWithGoogle()}
      >
        <GoogleMark />
        Sign in with Google
      </Button>

      {oauthError ? (
        <p className="mt-3 text-center text-sm text-coral-500" role="alert">
          {oauthError}
        </p>
      ) : null}

      <p className="mt-4 text-center text-xs text-mist-400">
        Only approved institute domains can host a quiz.
      </p>
    </div>
  );
}

/** Red banner for `?error=unauthorized_domain` / `?error=auth_failed`. */
export function ErrorBanner({ message }: { message: string }) {
  return (
    <div
      role="alert"
      className="mt-5 flex items-start gap-3 rounded-card border border-coral-500/40 bg-coral-500/10 p-3 text-left"
    >
      <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-coral-500" />
      <p className="text-sm text-mist-100">{message}</p>
    </div>
  );
}

function GoogleMark() {
  return (
    <svg aria-hidden viewBox="0 0 18 18" className="h-4 w-4">
      <path
        fill="#4285F4"
        d="M17.64 9.2c0-.64-.06-1.25-.16-1.84H9v3.48h4.84a4.14 4.14 0 0 1-1.8 2.72v2.26h2.91c1.71-1.57 2.69-3.89 2.69-6.62Z"
      />
      <path
        fill="#34A853"
        d="M9 18c2.43 0 4.47-.8 5.96-2.18l-2.91-2.26c-.81.54-1.84.86-3.05.86-2.34 0-4.32-1.58-5.03-3.7H.96v2.34A9 9 0 0 0 9 18Z"
      />
      <path
        fill="#FBBC05"
        d="M3.97 10.72a5.41 5.41 0 0 1 0-3.44V4.94H.96a9 9 0 0 0 0 8.12l3.01-2.34Z"
      />
      <path
        fill="#EA4335"
        d="M9 3.58c1.32 0 2.5.45 3.44 1.35l2.58-2.58C13.46.9 11.43 0 9 0A9 9 0 0 0 .96 4.94l3.01 2.34C4.68 5.16 6.66 3.58 9 3.58Z"
      />
    </svg>
  );
}