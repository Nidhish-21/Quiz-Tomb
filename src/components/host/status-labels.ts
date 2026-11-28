import type { RoomStatus } from "@/lib/types";

export const STATUS_LABELS: Record<RoomStatus, string> = {
  lobby: "Lobby",
  question: "Question live",
  reveal: "Reveal",
  leaderboard: "Leaderboard",
  finished: "Finished",
};

export const STATUS_TONE: Record<RoomStatus, "lime" | "saffron" | "coral" | "neutral"> = {
  lobby: "lime",
  question: "saffron",
  reveal: "saffron",
  leaderboard: "lime",
  finished: "neutral",
};