"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { LogOut } from "lucide-react";
import { hostSignOut } from "@/actions/auth";
import { getBrowserSupabaseClient } from "@/lib/supabase/browser";
import { cn } from "@/lib/utils";

/** Signs the host out of Supabase and bounces them to the sign-in screen. */
export function SignOutButton({ className }: { className?: string }) {
  const router = useRouter();
  const [pending, setPending] = useState(false);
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

  async function signOut() {
    setPending(true);
    try {
      await hostSignOut();
    } catch (err) {
      // `redirect()` throws NEXT_REDIRECT, which Next turns into a navigation.
      const message = err instanceof Error ? err.message : "";
      if (!message.includes("NEXT_REDIRECT")) {
        setPending(false);
        router.replace("/host/login");
      }
      return;
    }
    router.replace("/host/login");
    router.refresh();
  }

  if (!signedIn) return null;

  return (
    <button
      type="button"
      onClick={() => {
        if (!pending) void signOut();
      }}
      disabled={pending}
      className={cn(
        "inline-flex items-center gap-2 rounded-full border border-mist-100/20 px-4 py-2 text-sm text-mist-400 transition-colors hover:border-coral-500/60 hover:text-coral-500 disabled:opacity-60",
        className,
      )}
    >
      <LogOut className="h-4 w-4" />
      {pending ? "Signing out…" : "Sign out"}
    </button>
  );
}