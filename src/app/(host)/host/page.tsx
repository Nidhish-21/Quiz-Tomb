import { getAllQuizzesForHost } from "@/lib/queries/quizzes";
import { getActiveRooms } from "@/lib/queries/rooms";
import { HostDashboard } from "@/components/host/host-dashboard";

export const dynamic = "force-dynamic";

export default async function HostHomePage() {
  const [quizzes, rooms] = await Promise.all([getAllQuizzesForHost(), getActiveRooms()]);
  return <HostDashboard quizzes={quizzes} rooms={rooms} />;
}