// ============================================================
// Enums (mirror the Postgres enums)
// ============================================================
export type SportCategory =
  | "cricket"
  | "football"
  | "kabaddi"
  | "athletics"
  | "fun_trivia";

export type QuizVisibility = "draft" | "unlisted" | "public";

export type CoverTheme =
  | "court_green"
  | "stadium_night"
  | "saffron_flare"
  | "ocean_blue"
  | "midnight_purple"
  | "sunset_orange";

export type RoomStatus =
  | "lobby"
  | "question"
  | "reveal"
  | "leaderboard"
  | "finished";

// ============================================================
// Domain entities
// ============================================================
export interface Quiz {
  id: string;
  slug: string;
  title: string;
  description: string;
  category: SportCategory;
  coverTheme: CoverTheme;
  visibility: QuizVisibility;
  autoAdvance: boolean;
  questionCount: number;
  createdAt: string;
  updatedAt: string;
  publishedAt: string | null;
}

export interface Question {
  id: string;
  quizId: string;
  position: number;
  prompt: string;
  imageUrl: string | null;
  options: [string, string, string, string];
  correctIndex: 0 | 1 | 2 | 3;
  explanation: string;
  timerSeconds: number;
  pointsMultiplier: 1 | 2;
}

/** Question shape sent to players while the answer is still secret. */
export type PublicQuestion = Omit<Question, "correctIndex" | "explanation"> & {
  correctIndex: null;
  explanation: null;
  startedAt: string;
  endsAt: string;
  breakdown: [number, number, number, number] | null;
};

export interface Room {
  id: string;
  code: string;
  quizId: string;
  status: RoomStatus;
  currentQuestionIndex: number;
  questionStartedAt: string | null;
  questionEndsAt: string | null;
  version: number;
  createdAt: string;
  expiresAt: string;
}

export interface Participant {
  id: string;
  roomId: string;
  displayName: string;
  score: number;
  streak: number;
  bestStreak: number;
  correctCount: number;
  answeredCount: number;
  totalResponseMs: number;
  joinedAt: string;
  lastSeenAt: string;
}

export interface LeaderboardEntry {
  rank: number;
  name: string;
  score: number;
  streak: number;
  correctCount: number;
}

// ============================================================
// RPC payloads
// ============================================================
export interface JoinRoomResult {
  participantId: string;
  sessionToken: string;
  displayName: string;
  reconnected: boolean;
  roomStatus: RoomStatus;
}

export interface RoomPublicInfo {
  code: string;
  status: RoomStatus;
  quizTitle: string;
  quizSlug: string;
  category: SportCategory;
  coverTheme: CoverTheme;
  questionCount: number;
  participantCount: number;
  joinable: boolean;
}

export interface RoomSnapshot {
  room: {
    code: string;
    status: RoomStatus;
    version: number;
    currentQuestionIndex: number;
    totalQuestions: number;
    participantCount: number;
    answeredCount: number;
    autoAdvance: boolean;
    showAnswers: boolean;
    interQuestionSeconds: number;
    questionSeconds: number | null;
    /** When the current question was revealed (null before reveal). */
    revealedAt: string | null;
    questionsRemaining: number;
  };
  quiz: {
    title: string;
    slug: string;
    category: SportCategory;
    coverTheme: CoverTheme;
  };
  question: PublicQuestion | null;
  me: {
    participantId: string;
    displayName: string;
    score: number;
    streak: number;
    correctCount: number;
    rank: number;
  } | null;
  leaderboard: LeaderboardEntry[];
}

export interface SubmitAnswerResult {
  isCorrect: boolean;
  pointsAwarded: number;
  streakBonus: number;
  streak: number;
  totalScore: number;
  responseMs: number;
  answeredCount: number;
  participantCount: number;
}

// ============================================================
// Realtime payloads
// ============================================================
export interface QuestionStartedPayload {
  version: number;
  question: {
    id: string;
    position: number;
    prompt: string;
    imageUrl: string | null;
    options: [string, string, string, string];
    timerSeconds: number;
    pointsMultiplier: 1 | 2;
    startedAt: string;
    endsAt: string;
  };
  questionNumber: number;
  totalQuestions: number;
  participantCount: number;
}

export interface RevealPayload {
  version: number;
  questionId: string;
  questionNumber: number;
  totalQuestions: number;
  correctIndex: 0 | 1 | 2 | 3;
  explanation: string;
  breakdown: [number, number, number, number];
  answeredCount: number;
  participantCount: number;
  leaderboard: LeaderboardEntry[];
}

export interface LeaderboardPayload {
  version: number;
  questionNumber: number;
  totalQuestions: number;
  leaderboard: LeaderboardEntry[];
  isLastQuestion: boolean;
}

export interface FinishedPayload {
  version: number;
  podium: LeaderboardEntry[];
  leaderboard: LeaderboardEntry[];
  totalQuestions: number;
  participantCount: number;
}

export interface RoomClosedPayload {
  reason: "expired" | "closed_by_host";
}

export interface ParticipantKickedPayload {
  participantId: string;
  displayName: string;
}

export type RealtimeEvent =
  | { event: "QUESTION_STARTED"; payload: QuestionStartedPayload }
  | { event: "REVEAL"; payload: RevealPayload }
  | { event: "LEADERBOARD"; payload: LeaderboardPayload }
  | { event: "FINISHED"; payload: FinishedPayload }
  | { event: "ROOM_CLOSED"; payload: RoomClosedPayload }
  | { event: "PARTICIPANT_KICKED"; payload: ParticipantKickedPayload };

export interface PresenceMeta {
  participantId?: string;
  name?: string;
  joinedAt: string;
  role: "host" | "player";
}

// ============================================================
// Actions
// ============================================================
export type ActionErrorCode =
  | "UNAUTHORIZED"
  | "VALIDATION"
  | "NOT_FOUND"
  | "ROOM_NOT_FOUND"
  | "ROOM_EXPIRED"
  | "ROOM_ALREADY_STARTED"
  | "ROOM_FULL"
  | "ROOM_BANNED"
  | "NAME_TAKEN"
  | "INVALID_SESSION"
  | "ALREADY_ANSWERED"
  | "TOO_LATE"
  | "STALE_VERSION"
  | "INVALID_TRANSITION"
  | "NO_MORE_QUESTIONS"
  | "QUIZ_EMPTY"
  | "RATE_LIMITED"
  | "UNKNOWN";

export type ActionResult<T = void> =
  | { ok: true; data: T }
  | { ok: false; error: string; code: ActionErrorCode };

// ============================================================
// Builder inputs
// ============================================================
export interface QuizInput {
  title: string;
  description: string;
  category: SportCategory;
  coverTheme: CoverTheme;
  visibility: QuizVisibility;
  autoAdvance: boolean;
}

/** Per-room pacing/answer overrides (authoritative over the quiz default). */
export interface RoomSettings {
  autoAdvance: boolean;
  showAnswers: boolean;
  /** Gap between questions, 0–60 s. */
  interQuestionSeconds: number;
  /** Per-room question timer override; null = use each question's timer. */
  questionSeconds: number | null;
}

export interface QuestionInput {
  prompt: string;
  imageUrl: string | null;
  options: [string, string, string, string];
  correctIndex: 0 | 1 | 2 | 3;
  explanation: string;
  timerSeconds: number;
  pointsMultiplier: 1 | 2;
}

export interface ImportedQuestion {
  prompt: string;
  options: [string, string, string, string];
  correctIndex: 0 | 1 | 2 | 3;
  explanation?: string;
  imageUrl?: string | null;
  timerSeconds?: number;
  pointsMultiplier?: 1 | 2;
}

// ============================================================
// Host dashboard extras
// ============================================================
export interface HostRoomSummary {
  code: string;
  quizId: string;
  quizTitle: string;
  status: RoomStatus;
  participantCount: number;
  createdAt: string;
  expiresAt: string;
}

export interface AnswerBreakdown {
  counts: [number, number, number, number];
  correctIndex: 0 | 1 | 2 | 3;
  answered: number;
  participants: number;
}

/** One row of the host roster (kick UI). `online` is derived from last_seen_at. */
export interface RosterEntry {
  participantId: string;
  displayName: string;
  score: number;
  online: boolean;
  kickedAt: string | null;
}