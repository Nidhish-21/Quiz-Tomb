"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { LayoutDashboard, LogIn } from "lucide-react";
import { getBrowserSupabaseClient } from "@/lib/supabase/browser";
import { cn } from "@/lib/utils";

/**
 * Top-nav entry point for hosts on the public pages.
 *
 * Rendered client-side so `/` and `/quizzes` stay fully static (players never
 * need a session, and `/play` stays untouched).
 */
export function HostNavButton({ className }: { className?: string }) {
  const [signedIn, setSignedIn] = useState(false);

  useEffect(() => {
    let active = true;
    const supabase = getBrowserSupabaseClient();

    void supabase.auth
      .getUser()
      .then(({ data }) => {
        if (active) setSignedIn(Boolean(data.user));
      })
      .catch(() => {
        if (active) setSignedIn(false);
      });

    const { data } = supabase.auth.onAuthStateChange((_event, session) => {
      if (active) setSignedIn(Boolean(session?.user));
    });

    return () => {
      active = false;
      data.subscription.unsubscribe();
    };
  }, []);

  const href = signedIn ? "/host" : "/host/login";
  const label = signedIn ? "Host Dashboard" : "Host Sign In";

  return (
    <Link
      href={href}
      aria-label={label}
      className={cn(
        "inline-flex items-center gap-2 rounded-full border border-mist-100/20 px-4 py-2 text-sm text-mist-100 transition-colors hover:border-flux-400/60 hover:text-flux-400",
        className,
      )}
    >
      {signedIn ? <LayoutDashboard className="h-4 w-4" /> : <LogIn className="h-4 w-4" />}
      {label}
    </Link>
  );
}