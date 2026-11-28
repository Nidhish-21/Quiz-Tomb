"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Play } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useToast } from "@/components/ui/toast";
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
      router.push(`/host/login?next=/quizzes/${slug}`);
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