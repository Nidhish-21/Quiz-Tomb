import type { RoomStatus } from "@/lib/types";

export const STATUS_LABELS: Record<RoomStatus, string> = {
  lobby: "Lobby",
  question: "Question live",
  reveal: "Reveal",
  leaderboard: "Leaderboard",
  finished: "Finished",
};

export const STATUS_TONE: Record<RoomStatus, "flux" | "saffron" | "coral" | "neutral"> = {
  lobby: "flux",
  question: "saffron",
  reveal: "saffron",
  leaderboard: "flux",
  finished: "neutral",
};