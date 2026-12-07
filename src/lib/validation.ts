import { z } from "zod";
import { LIMITS } from "./constants";

export const sportCategorySchema = z.enum([
  "cricket",
  "football",
  "kabaddi",
  "athletics",
  "fun_trivia",
]);

export const quizVisibilitySchema = z.enum(["draft", "unlisted", "public"]);

export const coverThemeSchema = z.enum([
  "court_green",
  "stadium_night",
  "saffron_flare",
  "ocean_blue",
  "midnight_purple",
  "sunset_orange",
]);

export const roomStatusSchema = z.enum([
  "lobby",
  "question",
  "reveal",
  "leaderboard",
  "finished",
]);

export const correctIndexSchema = z.union([
  z.literal(0),
  z.literal(1),
  z.literal(2),
  z.literal(3),
]);

export const displayNameSchema = z
  .string()
  .trim()
  .min(1, "Enter a name")
  .max(LIMITS.maxName, `Keep it under ${LIMITS.maxName} characters`)
  // Unicode letters so Devanagari and other scripts work.
  .regex(/^[\p{L}\p{N} ._'-]+$/u, "Letters, numbers, spaces and . _ ' - only");

export const roomCodeSchema = z
  .string()
  .trim()
  .regex(/^[0-9]{6}$/, "That code doesn't look right");

function isHttpUrl(value: string): boolean {
  try {
    const parsed = new URL(value);
    return parsed.protocol === "https:";
  } catch {
    return false;
  }
}

/** Accepts undefined / "" / null as "no image", otherwise must be an https URL. */
function optionalHttpsUrl() {
  return z
    .union([z.string(), z.null()])
    .optional()
    .transform((value: string | null | undefined) => {
      const trimmed = typeof value === "string" ? value.trim() : "";
      return trimmed === "" ? null : trimmed;
    })
    .refine(
      (value) => value === null || value.startsWith("https://"),
      "Images must be served over https",
    )
    .refine((value) => value === null || isHttpUrl(value), "Enter a valid https image URL");
}

export const imageUrlSchema = optionalHttpsUrl();

export const questionInputSchema = z.object({
  prompt: z
    .string()
    .trim()
    .min(3, "Write at least 3 characters")
    .max(LIMITS.maxPrompt, `Keep the question under ${LIMITS.maxPrompt} characters`),
  imageUrl: imageUrlSchema,
  options: z.tuple([
    z.string().trim().min(1, "Option A is required").max(LIMITS.maxOption),
    z.string().trim().min(1, "Option B is required").max(LIMITS.maxOption),
    z.string().trim().min(1, "Option C is required").max(LIMITS.maxOption),
    z.string().trim().min(1, "Option D is required").max(LIMITS.maxOption),
  ]),
  correctIndex: correctIndexSchema,
  explanation: z
    .string()
    .trim()
    .max(LIMITS.maxExplanation, `Keep the explanation under ${LIMITS.maxExplanation} characters`),
  timerSeconds: z
    .number()
    .int()
    .min(LIMITS.minTimer, `Timer is ${LIMITS.minTimer}-${LIMITS.maxTimer} seconds`)
    .max(LIMITS.maxTimer, `Timer is ${LIMITS.minTimer}-${LIMITS.maxTimer} seconds`),
  pointsMultiplier: z.union([z.literal(1), z.literal(2)]),
});

export const importedQuestionSchema = z.object({
  prompt: z
    .string()
    .trim()
    .min(3, "Write at least 3 characters")
    .max(LIMITS.maxPrompt),
  options: z.tuple([
    z.string().trim().min(1).max(LIMITS.maxOption),
    z.string().trim().min(1).max(LIMITS.maxOption),
    z.string().trim().min(1).max(LIMITS.maxOption),
    z.string().trim().min(1).max(LIMITS.maxOption),
  ]),
  correctIndex: correctIndexSchema,
  explanation: z
    .string()
    .trim()
    .max(LIMITS.maxExplanation)
    .optional()
    .default(""),
  imageUrl: optionalHttpsUrl(),
  timerSeconds: z.number().int().min(LIMITS.minTimer).max(LIMITS.maxTimer).default(20),
  pointsMultiplier: z.union([z.literal(1), z.literal(2)]).default(1),
});

export const importedQuestionsSchema = z.array(importedQuestionSchema).max(LIMITS.maxQuestions);

export const quizInputSchema = z.object({
  title: z
    .string()
    .trim()
    .min(3, "Titles need at least 3 characters")
    .max(120, "Keep the title under 120 characters"),
  description: z
    .string()
    .trim()
    .max(LIMITS.maxDescription, `Keep the description under ${LIMITS.maxDescription} characters`)
    .default(""),
  category: sportCategorySchema,
  coverTheme: coverThemeSchema,
  visibility: quizVisibilitySchema,
  autoAdvance: z.boolean().default(true),
});

export const roomSettingsSchema = z.object({
  autoAdvance: z.boolean(),
  showAnswers: z.boolean(),
  interQuestionSeconds: z.number().int().min(0).max(60),
  questionSeconds: z.number().int().min(LIMITS.minTimer).max(LIMITS.maxTimer).nullable(),
});

export const kickPlayerSchema = z.object({
  code: roomCodeSchema,
  participantId: z.string().uuid("Invalid player"),
});

export const joinRoomSchema = z.object({
  code: roomCodeSchema,
  displayName: displayNameSchema,
  sessionToken: z
    .string()
    .uuid("Invalid session token")
    .nullable().optional(),
});

export const snapshotSchema = z.object({
  code: roomCodeSchema,
  sessionToken: z
    .string()
    .uuid("Invalid session token")
    .nullable().optional(),
});

export const submitAnswerSchema = z.object({
  code: roomCodeSchema,
  sessionToken: z.string().uuid("Invalid session token"),
  questionId: z.string().uuid("Invalid question"),
  selectedIndex: correctIndexSchema,
});

export const transitionSchema = z.object({
  code: roomCodeSchema,
  version: z.number().int().min(0),
});

export const slugSchema = z
  .string()
  .trim()
  .regex(/^[a-z0-9]+(-[a-z0-9]+)*$/, "Slug must be lowercase with dashes")
  .min(3)
  .max(80);

export type QuizInput = z.infer<typeof quizInputSchema>;
export type QuestionInput = z.infer<typeof questionInputSchema>;
