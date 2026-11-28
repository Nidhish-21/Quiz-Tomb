import type { CoverTheme, SportCategory } from "./types";

export const SITE_NAME = "Sportify Arena";
export const SITE_DESCRIPTION =
  "Zero-install live multiplayer quizzes. A host opens a room, shares one link, and players compete in real time on their own devices.";
export const SITE_TAGLINE = "Built for live sport.";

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
  { value: "court_green", label: "Court Green", gradient: "cover-court_green", swatch: "#1d5a3a" },
  { value: "stadium_night", label: "Stadium Night", gradient: "cover-stadium_night", swatch: "#1f5570" },
  { value: "saffron_flare", label: "Saffron Flare", gradient: "cover-saffron_flare", swatch: "#ff8a3d" },
  { value: "ocean_blue", label: "Ocean Blue", gradient: "cover-ocean_blue", swatch: "#2b93b8" },
  { value: "midnight_purple", label: "Midnight Purple", gradient: "cover-midnight_purple", swatch: "#7c4fc4" },
  { value: "sunset_orange", label: "Sunset Orange", gradient: "cover-sunset_orange", swatch: "#e0662f" },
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
  minTimer: 10,
  maxTimer: 60,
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

export const ROOM_CODE_PATTERN = /^[0-9]{6}$/;

/** Short-lived cookie holding where to land after the Google round-trip. */
export const NEXT_COOKIE = "sportify_next";
export const NEXT_COOKIE_MAX_AGE = 600; // 10 minutes

export const POLLING = {
  snapshotMs: 4000,
  breakdownMs: 2000,
  liveStripRevalidate: 30,
} as const;

export const invitePrefix = "Sportify Arena";