import { notFound, redirect } from "next/navigation";
import { PlayerArena } from "@/components/play/player-arena";
import { getApprovedUser } from "@/lib/auth";
import { getRoomPublicInfo } from "@/lib/queries/rooms";
import { safeNextPath } from "@/lib/safe-path";

export const dynamic = "force-dynamic";

export default async function PlayRoomPage({
  params,
}: {
  params: Promise<{ roomCode: string }>;
}) {
  const { roomCode } = await params;

  // Guard first: a shared /play/123456 link lands on the sign-in screen and
  // comes straight back here once the Google account is approved.
  const user = await getApprovedUser();
  if (!user) {
    redirect(
      `/host/login?next=${encodeURIComponent(safeNextPath(`/play/${roomCode}`))}`,
    );
  }

  const info = await getRoomPublicInfo(roomCode);
  if (!info) notFound();

  // The stored participant row (once joined) wins over this seed.
  return (
    <PlayerArena
      code={info.code}
      info={info}
      playerName={user.suggestedName}
      accountEmail={user.email}
    />
  );
}