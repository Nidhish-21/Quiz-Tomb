import "server-only";
import { z } from "zod";

/**
 * Environment is validated exactly once, at module load.
 * Server-only secrets live here and must never be prefixed with NEXT_PUBLIC_.
 */
const serverEnvSchema = z.object({
  NEXT_PUBLIC_SITE_URL: z
    .string()
    .url("NEXT_PUBLIC_SITE_URL must be an absolute URL")
    .default("http://localhost:3000"),
  NEXT_PUBLIC_SUPABASE_URL: z
    .string()
    .url("NEXT_PUBLIC_SUPABASE_URL must be an absolute URL"),
  NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: z
    .string({ message: "NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY is required" })
    // Supabase publishable keys use the `sb_publishable_` prefix; legacy anon
    // keys are JWTs. Accept either shape so both key generations work.
    .min(8)
    .refine(
      (value) =>
        value.startsWith("sb_publishable_") || value.startsWith("eyJ"),
      "NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY must be a publishable (or legacy anon) key",
    ),
  SUPABASE_SECRET_KEY: z.string().min(8, "SUPABASE_SECRET_KEY is required"),
  // Remains optional for rollback only: host access moved to Supabase Google
  // OAuth restricted by ALLOWED_HOST_DOMAINS.
  SPORTIFY_HOST_PIN: z
    .string()
    .regex(/^[0-9]{4,12}$/, "SPORTIFY_HOST_PIN must be 4-12 digits")
    .optional(),
  SPORTIFY_SESSION_SECRET: z
    .string()
    .min(32, "SPORTIFY_SESSION_SECRET must be at least 32 characters")
    .optional(),
  NEXT_PUBLIC_MEET_URL: z.string().url().optional(),
  CRON_SECRET: z.string().min(8).optional(),
});

function readEnv() {
  const publishableKey =
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ??
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

  const secretKey =
    process.env.SUPABASE_SECRET_KEY ?? process.env.SUPABASE_SERVICE_ROLE_KEY;

  return serverEnvSchema.parse({
    NEXT_PUBLIC_SITE_URL: process.env.NEXT_PUBLIC_SITE_URL,
    NEXT_PUBLIC_SUPABASE_URL: process.env.NEXT_PUBLIC_SUPABASE_URL,
    NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: publishableKey,
    SUPABASE_SECRET_KEY: secretKey,
    SPORTIFY_HOST_PIN: process.env.SPORTIFY_HOST_PIN,
    SPORTIFY_SESSION_SECRET: process.env.SPORTIFY_SESSION_SECRET,
    NEXT_PUBLIC_MEET_URL: process.env.NEXT_PUBLIC_MEET_URL,
    CRON_SECRET: process.env.CRON_SECRET,
  });
}

export const env = readEnv();

export type Env = typeof env;