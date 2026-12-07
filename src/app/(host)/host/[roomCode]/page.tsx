import { notFound, redirect } from "next/navigation";
import { getHostIdentity } from "@/lib/auth";
import { sanitizeMeetUrl } from "@/lib/constants";
import { isRoomOwnedBy } from "@/lib/ownership";
import { getHostRoomData } from "@/lib/queries/rooms";
import { HostRoom } from "./host-room";

export const dynamic = "force-dynamic";

export default async function HostRoomPage({
  params,
}: {
  params: Promise<{ roomCode: string }>;
}) {
  // Server-side identity re-check (M-3): the proxy is the first gate, this page
  // must never depend on it alone.
  const host = await getHostIdentity();
  if (!host) redirect("/host/login?error=auth_required");

  const { roomCode } = await params;
  const data = await getHostRoomData(roomCode);
  if (!data) notFound();

  // Ownership gate (H-2): a host never opens a room for someone else's quiz.
  if (!(await isRoomOwnedBy(roomCode, host.id))) notFound();

  return (
    <HostRoom
      code={data.snapshot.room.code}
      initialSnapshot={data.snapshot}
      quiz={data.quiz}
      meetUrl={sanitizeMeetUrl(process.env.NEXT_PUBLIC_MEET_URL)}
    />
  );
}