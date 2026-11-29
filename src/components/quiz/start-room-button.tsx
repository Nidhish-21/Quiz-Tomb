"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Play } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useToast } from "@/components/ui/toast";
import { getBrowserSupabaseClient } from "@/lib/supabase/browser";
import { createRoomForSlug } from "@/actions/rooms";

/**
 * Start a room from a public quiz page. Signed-in hosts go straight to the
 * dashboard; everyone else is routed to the host sign-in.
 */
export function StartRoomButton({ slug }: { slug: string }) {
  const router = useRouter();
  const { toast } = useToast();
  const [loading, setLoading] = useState(false);

  async function start() {
    setLoading(true);
    const result = await createRoomForSlug(slug);
    setLoading(false);

    if (result.ok) {
      router.push(`/host/${result.data.code}`);
      return;
    }

    if (result.code === "UNAUTHORIZED") {
      // Only send to sign-in when there really is no session; a signed-in host
      // who does not own the quiz duplicates it first (H-2).
      const supabase = getBrowserSupabaseClient();
      const { data } = await supabase.auth.getUser();
      if (!data.user) {
        router.push(`/host/login?next=/quizzes/${slug}`);
        return;
      }
      toast({
        tone: "warning",
        title: "Duplicate this quiz to run it",
        description: "Duplicate it from your dashboard, then start a room from your copy.",
      });
      return;
    }

    toast({ tone: "error", title: "Couldn't open a room", description: result.error });
  }

  return (
    <Button size="lg" onClick={start} loading={loading}>
      <Play className="h-5 w-5" />
      Start a room
    </Button>
  );
}