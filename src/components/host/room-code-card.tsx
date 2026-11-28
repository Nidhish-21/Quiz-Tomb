import { Badge } from "@/components/ui/badge";
import type { RoomStatus } from "@/lib/types";
import { STATUS_LABELS } from "./status-labels";

export interface RoomCodeCardProps {
  code: string;
  status: RoomStatus;
  version: number;
}

export function RoomCodeCard({ code, status, version }: RoomCodeCardProps) {
  return (
    <div className="flex flex-wrap items-center gap-3">
      <div className="surface-raised flex items-center gap-3 rounded-2xl px-4 py-2.5">
        <span className="text-xs tracking-[0.18em] text-mist-400 uppercase">Room</span>
        <span className="mono-code text-3xl font-bold text-lime-400">{code}</span>
      </div>
      <Badge tone={status === "finished" ? "neutral" : "lime"} size="md" dot>
        {STATUS_LABELS[status]}
      </Badge>
      <span className="mono-code text-xs text-mist-400/70">v{version}</span>
    </div>
  );
}