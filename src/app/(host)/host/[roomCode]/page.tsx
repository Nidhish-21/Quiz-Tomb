import { notFound } from "next/navigation";
import { getHostRoomData } from "@/lib/queries/rooms";
import { HostRoom } from "./host-room";

export const dynamic = "force-dynamic";

export default async function HostRoomPage({
  params,
}: {
  params: Promise<{ roomCode: string }>;
}) {
  const { roomCode } = await params;
  const data = await getHostRoomData(roomCode);
  if (!data) notFound();

  return (
    <HostRoom
      code={data.snapshot.room.code}
      initialSnapshot={data.snapshot}
      quiz={data.quiz}
      meetUrl={process.env.NEXT_PUBLIC_MEET_URL || undefined}
    />
  );
}