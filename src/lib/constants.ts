import type { CoverTheme, SportCategory } from "./types";

export const SITE_NAME = "Quiz Tomb";
export const SITE_DESCRIPTION =
  "Live multiplayer quizzes. A host opens a room, shares one link, and players compete in real time on their own devices.";
export const SITE_TAGLINE = "Built for live quiz nights.";

export const CATEGORIES = [
  {
    value: "kabaddi",
    label: "Kabaddi",
    blurb: "Raid rules, Pro Kabaddi leagues and the Indian stars who took the sport to the world.",
  },
  {
    value: "cricket",
    label: "Cricket",
    blurb: "Records, rivalries and every format from Test to T10.",
  },
  {
    value: "football",
    label: "Football",
    blurb: "Leagues, legends and the goals that changed everything.",
  },
  {
    value: "athletics",
    label: "Athletics",
    blurb: "Track, field and the moments that stopped the clock.",
  },
  {
    value: "fun_trivia",
    label: "Fun Trivia",
    blurb: "Mixed bag for warm-ups, breakouts and family rounds.",
  },
] as const satisfies readonly {
  value: SportCategory;
  label: string;
  blurb: string;
}[];

export const CATEGORY_LABELS: Record<SportCategory, string> = {
  kabaddi: "Kabaddi",
  cricket: "Cricket",
  football: "Football",
  athletics: "Athletics",
  fun_trivia: "Fun Trivia",
};

export const COVER_THEMES = [
  { value: "court_green", label: "Court Blue", gradient: "cover-court_green", swatch: "#22307a" },
  { value: "stadium_night", label: "Stadium Night", gradient: "cover-stadium_night", swatch: "#2b4c93" },
  { value: "saffron_flare", label: "Magenta Flare", gradient: "cover-saffron_flare", swatch: "#d946ef" },
  { value: "ocean_blue", label: "Ocean Blue", gradient: "cover-ocean_blue", swatch: "#3b82f6" },
  { value: "midnight_purple", label: "Midnight Purple", gradient: "cover-midnight_purple", swatch: "#8b5cf6" },
  { value: "sunset_orange", label: "Pink Sunset", gradient: "cover-sunset_orange", swatch: "#ec4899" },
] as const satisfies readonly {
  value: CoverTheme;
  label: string;
  gradient: string;
  swatch: string;
}[];

export const COVER_GRADIENTS: Record<CoverTheme, string> = {
  court_green: "cover-court_green",
  stadium_night: "cover-stadium_night",
  saffron_flare: "cover-saffron_flare",
  ocean_blue: "cover-ocean_blue",
  midnight_purple: "cover-midnight_purple",
  sunset_orange: "cover-sunset_orange",
};

export const LIMITS = {
  maxQuestions: 100,
  minQuestions: 1,
  minTimer: 5,
  maxTimer: 300,
  maxPrompt: 300,
  maxOption: 120,
  maxExplanation: 600,
  maxDescription: 500,
  maxName: 24,
  maxParticipants: 200,
  graceMs: 750,
  roomLifetimeHours: 6,
  maxQuizzes: 200,
  rosterPreview: 50,
  optionLabels: ["A", "B", "C", "D"],
} as const;

/** Default gap between questions when auto-advancing (seconds). */
export const DEFAULT_INTER_QUESTION_SECONDS = 5;

// `NEXT_PUBLIC_MEET_URL` in `.env.example` is a documented placeholder. If it
// reaches production unchanged, never show or copy it as a real meeting link.
const MEET_PLACEHOLDER = /meet\.google\.com\/xxx-xxxx-xxx/i;

export function sanitizeMeetUrl(value: string | undefined | null): string | undefined {
  const url = value?.trim();
  if (!url || MEET_PLACEHOLDER.test(url)) return undefined;
  return url;
}

export const ROOM_CODE_PATTERN = /^[0-9]{6}$/;

/** Short-lived cookie holding where to land after the Google round-trip. */
export const NEXT_COOKIE = "quiztomb_next";
export const NEXT_COOKIE_MAX_AGE = 600; // 10 minutes

export const POLLING = {
  /** Fallback poll — only while the realtime channel is disconnected. */
  snapshotMs: 4000,
  /** Keep-alive while connected; get_room_snapshot also stamps last_seen_at. */
  heartbeatMs: 12000,
  /** Auto-advance tick cadence (players + host), only when autoAdvance is on. */
  tickMs: 3000,
  /** Host kick roster refresh. */
  rosterMs: 5000,
  breakdownMs: 2000,
  liveStripRevalidate: 30,
} as const;

export const invitePrefix = "Quiz Tomb";