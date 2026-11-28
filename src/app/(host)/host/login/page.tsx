import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { LoginForm } from "@/components/host/login-form";
import { getHostIdentity } from "@/lib/auth";
import { safeNextPath } from "@/lib/safe-path";

export const metadata: Metadata = {
  robots: { index: false, follow: false, nocache: true },
  title: "Host sign in",
};

/** Clear, human copy for the `?error=` codes the proxy and /auth/callback set. */
const ERROR_MESSAGES: Record<string, string> = {
  unauthorized_domain:
    "That Google account isn't on the approved list. Sign in with an account whose domain is approved to host or play.",
  auth_failed:
    "We couldn't complete the Google sign-in. Please try again in a moment.",
  auth_required: "Sign in with an approved Google account to continue.",
};

function asSingle(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

export default async function HostLoginPage({
  searchParams,
}: {
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>;
}) {
  const params = await searchParams;
  const next = asSingle(params.next);
  const error = asSingle(params.error);
  const errorMessage = error ? ERROR_MESSAGES[error] : undefined;

  // Already signed in as an approved host: skip the button.
  const host = await getHostIdentity();
  if (host) redirect(safeNextPath(next));

  return (
    <div className="relative flex min-h-[calc(100dvh-3.5rem)] items-center justify-center px-4 py-10">
      <div aria-hidden className="court-lines" />
      <LoginForm
        next={typeof next === "string" ? next : undefined}
        error={errorMessage}
      />
    </div>
  );
}