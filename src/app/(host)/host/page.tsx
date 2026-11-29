import { redirect } from "next/navigation";
import { getHostIdentity } from "@/lib/auth";
import { getAllQuizzesForHost } from "@/lib/queries/quizzes";
import { getActiveRooms } from "@/lib/queries/rooms";
import { HostDashboard } from "@/components/host/host-dashboard";

export const dynamic = "force-dynamic";

export default async function HostHomePage() {
  // Server-side identity re-check (M-3): the proxy is the first gate, this page
  // must never depend on it alone.
  const host = await getHostIdentity();
  if (!host) redirect("/host/login?error=auth_required");

  const [quizzes, rooms] = await Promise.all([
    getAllQuizzesForHost(host.id),
    getActiveRooms(host.id),
  ]);
  return <HostDashboard quizzes={quizzes} rooms={rooms} />;
}