import { redirect } from "next/navigation";
import { EnterCode } from "@/components/play/enter-code";
import { getApprovedUser } from "@/lib/auth";
import { safeNextPath } from "@/lib/safe-path";

// Players sign in before they can reach any play route (proxy + this guard).
export const dynamic = "force-dynamic";

export default async function PlayEntryPage() {
  if (!(await getApprovedUser())) {
    redirect(`/host/login?next=${encodeURIComponent(safeNextPath("/play"))}`);
  }

  return <EnterCode />;
}