# AGENT CONTRACT (temporary — internal build coordination)

Read `SPEC.md` first. This file only fixes shared decisions so the backend and frontend can be built in parallel without drift. If this file conflicts with `SPEC.md`, `SPEC.md` wins, except for the Next.js 16.4 / installed-package notes below.

## Environment facts (verified)

- Next.js **16.4.6** (App Router, Turbopack build), React **19.3.0**, TypeScript **5.9** strict.
- Tailwind CSS **4.3.3** via `@tailwindcss/turbopack` loader configured in `next.config.ts`. `cacheComponents` is **disabled**, so `export const revalidate = 3600` and `export const dynamic = "force-dynamic"` are valid.
- `params` and `searchParams` are **Promises** in pages/layouts/metadata.
- `middleware.ts` is replaced by `src/proxy.ts` (Node runtime). Its matcher covers `/create`, `/edit`, `/host` **and** `/play` — hosts and players go through the same Supabase session + `ALLOWED_HOST_DOMAINS` gate, redirecting to `/host/login?next=<path>`.
- Installed package majors: `framer-motion@14`, `lucide-react@1`, `zod@4`, `@supabase/ssr@0.12`, `@supabase/supabase-js@2.119`, `@dnd-kit/*`.
  - Zod 4: `z.string().url()`, `.startsWith()`, `z.tuple()`, `z.union([z.literal(...)])` all work. Use `error.issues`.
  - `RealtimeChannel.httpSend(event, payload, opts?)` — **not** the `{type,event,payload}` object form.
  - framer-motion exports `motion`, `AnimatePresence`, `useReducedMotion` as usual.
- npm is the package manager. Scripts: `npm run dev`, `npm run build`, `npm run typecheck`, `npm run lint`.
- `.env.local` exists with placeholders. **There is no live Supabase during the build.** Every server query must fail soft (return `[]` / `null` and `console.warn`) so `npm run build` succeeds. Never throw at module scope because the DB is unreachable.
- No `any` in application code. No `@ts-ignore` / `@ts-expect-error` unless truly unavoidable and explained.

## File ownership (do not write the other side's files)

### BACKEND owns
```
supabase/config.toml
supabase/migrations/20260101000000_init.sql
supabase/migrations/20261128000000_player_auth.sql
supabase/seed.sql
.env.example
src/proxy.ts
src/app/api/health/route.ts
src/app/api/cron/purge-rooms/route.ts
src/lib/env.ts
src/lib/types.ts
src/lib/database.types.ts
src/lib/auth.ts
src/lib/utils.ts
src/lib/constants.ts
src/lib/validation.ts
src/lib/room-code.ts
src/lib/scoring.ts
src/lib/supabase/browser.ts
src/lib/supabase/server.ts
src/lib/supabase/admin.ts
src/lib/supabase/realtime-shared.ts
src/lib/supabase/realtime.ts
src/lib/queries/quizzes.ts
src/lib/queries/rooms.ts
src/actions/_helpers.ts
src/actions/auth.ts
src/actions/quizzes.ts
src/actions/rooms.ts
src/actions/play.ts
src/actions/answers.ts
```

### FRONTEND owns
```
src/app/globals.css
src/app/layout.tsx
src/app/error.tsx
src/app/not-found.tsx
src/app/sitemap.ts
src/app/robots.ts
src/app/manifest.ts
src/app/opengraph-image.tsx
src/app/(marketing)/**
src/app/(host)/**
src/app/(play)/**
src/components/**
src/hooks/**
src/lib/seo.ts
src/styles/animations.css
public/**   (replace scaffold svgs; add favicon.ico, sportify-mark.svg, covers/*.svg, sounds/*)
```

Neither side edits: `package.json`, `package-lock.json`, `next.config.ts`, `tsconfig.json`, `eslint.config.mjs`, `SPEC.md`, `AGENT_CONTRACT.md`, `.env.local`.

## Shared API surface (must match exactly)

### `src/lib/types.ts`
Everything in SPEC §9, plus:

```ts
export interface HostRoomSummary {
  code: string;
  quizId: string;
  quizTitle: string;
  status: RoomStatus;
  participantCount: number;
  createdAt: string;
  expiresAt: string;
}
```

### `src/lib/utils.ts` (client-safe, no `server-only`)
```ts
export function cn(...inputs: ClassValue[]): string;
export function clamp(value: number, min: number, max: number): number;
export function formatScore(value: number): string;
export function safeImageUrl(url: string | null | undefined): string | null;
export function initials(name: string): string;
export function ordinal(n: number): string;          // 1 -> "1st"
export function formatClock(totalSeconds: number): string; // 83 -> "1:23"
```

### `src/lib/constants.ts` (client-safe)
```ts
export const SITE_NAME = "Sportify Arena";
export const SITE_DESCRIPTION: string;
export const CATEGORIES: readonly { value: SportCategory; label: string; blurb: string }[];
export const COVER_THEMES: readonly { value: CoverTheme; label: string; gradient: string; swatch: string }[];
export const COVER_GRADIENTS: Record<CoverTheme, string>; // tailwind classes or CSS gradient string
export const CATEGORY_LABELS: Record<SportCategory, string>;
export const LIMITS: {
  maxQuestions: number; minTimer: number; maxTimer: number; maxName: number;
  maxParticipants: number; graceMs: number; roomLifetimeHours: number; maxQuizzes: number;
};
```

### `src/lib/env.ts`
`import "server-only"` at the top. Zod-validated `env` object:
```ts
env.NEXT_PUBLIC_SITE_URL
env.NEXT_PUBLIC_SUPABASE_URL
env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY
env.SUPABASE_SECRET_KEY
env.NEXT_PUBLIC_MEET_URL   // string | undefined
env.CRON_SECRET            // string | undefined
```
Read new key names first, fall back to legacy (`NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`). Never import this from a client component.

### `src/lib/supabase/browser.ts` (client-safe)
```ts
export function createBrowserSupabaseClient(): SupabaseClient<Database>;
export function getBrowserSupabaseClient(): SupabaseClient<Database>; // singleton
```
Read `process.env.NEXT_PUBLIC_*` directly here (do **not** import `env.ts`, which is server-only).

### `src/lib/supabase/admin.ts`
```ts
import "server-only";
export function createAdminClient(): SupabaseClient<Database>;
```
`auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false }`.

### `src/lib/supabase/server.ts`
```ts
export async function createServerSupabaseClient(): Promise<SupabaseClient<Database>>;
```
Cookie-based `@supabase/ssr`, `cookies()` is async.

### `src/lib/supabase/realtime-shared.ts` (client-safe)
```ts
export const roomTopic: (code: string) => string;
export function createRoomChannel(code: string): RealtimeChannel;
```
private: true, presence key undefined, broadcast `{ self: false, ack: false }`.

### `src/lib/supabase/realtime.ts` (server-only)
```ts
import "server-only";
export async function broadcastRoomEvent(code: string, event: string, payload: unknown): Promise<void>;
```
Uses `admin.channel(roomTopic(code), { config: { private: true } })`, `await channel.httpSend(event, payload)`, then `await admin.removeChannel(channel)`. Swallow + `console.warn` failures (broadcast is best-effort).

### `src/lib/auth.ts` (server-only)
```ts
export function allowedHostDomains(): string[];                     // parsed from ALLOWED_HOST_DOMAINS
export function isAllowedHostEmail(email?: string | null): boolean; // exact domain or ".domain" suffix
export interface HostIdentity { id: string; email: string | null; suggestedName: string }
export async function getApprovedUser(): Promise<HostIdentity | null>; // gates hosts *and* players
export async function getHostIdentity(): Promise<HostIdentity | null>; // alias of getApprovedUser
export function sanitizeDisplayName(raw: string): string;
export function suggestedDisplayName(user): string;                  // full_name, else email prefix
export function safeNextPath(next: string | null | undefined): string;  // "/..." only, never "//"
```
An entry without a leading dot matches that domain exactly; an entry starting with `.` matches the domain itself and every subdomain. `getHostIdentity()` wraps `createServerSupabaseClient().auth.getUser()` and fails closed (returns `null`). `safeNextPath` lives in `src/lib/safe-path.ts` so client components can use it too.

### `src/actions/auth.ts`
```ts
"use server";
export async function rememberNext(next?: string | null): Promise<void>;  // short-lived sportify_next cookie
export async function hostSignOut(): Promise<void>;  // signs out Supabase, redirect("/host/login")
```
Only async functions may be exported from a `"use server"` file, so `NEXT_COOKIE` / `NEXT_COOKIE_MAX_AGE` live in `src/lib/constants.ts`.

### `src/app/auth/callback/route.ts`
`GET` exchanges `?code=` via `exchangeCodeForSession`. When `isAllowedHostEmail(user.email)` is false it calls `supabase.auth.signOut()` and redirects to `/host/login?error=unauthorized_domain`; otherwise it redirects to `?next=`, else the `sportify_next` cookie, else `/host`. A missing or failing exchange goes to `/host/login?error=auth_failed` (with `next` preserved). `redirectTo` stays exactly `${origin}/auth/callback` — no query string — so it matches the Supabase allow-list.

### `src/actions/play.ts`
`joinRoom` derives the player's auth user id from the server-side Supabase session (`getApprovedUser()`) and passes it as `p_user_id` to `join_room`; client input can never supply an identity. UNAUTHORIZED is returned when there is no approved session.

### `src/lib/queries/quizzes.ts` (server-only)
```ts
export async function getPublicQuizzes(category?: SportCategory): Promise<Quiz[]>;
export async function getFeaturedQuizzes(limit?: number): Promise<Quiz[]>;
export async function getPublicQuizBySlug(slug: string): Promise<Quiz | null>;
export async function getPublicQuizSlugs(): Promise<{ slug: string; updatedAt: string }[]>;
export async function getQuizById(id: string): Promise<Quiz | null>;
export async function getQuestionsForQuiz(quizId: string): Promise<Question[]>;
export async function getRelatedQuizzes(quiz: Quiz, limit?: number): Promise<Quiz[]>;
export async function getCategoryCounts(): Promise<Record<SportCategory, number>>;
export async function getAllQuizzesForHost(): Promise<Quiz[]>;
export async function getActiveRooms(): Promise<HostRoomSummary[]>;
export async function getLivePublicRoom(): Promise<{ code: string; quizTitle: string } | null>;
export async function getQuizStats(quizId: string): Promise<{ questionCount: number; totalSeconds: number }>;
```
All fail-soft. Public reads filter `visibility = 'public'`; host reads include all. Map `snake_case` rows to the camelCase `Quiz`/`Question` shapes, including `questionCount` (count aggregate) and ISO timestamps.

### `src/lib/queries/rooms.ts` (server-only)
```ts
export async function getRoomPublicInfo(code: string): Promise<RoomPublicInfo | null>;
export async function getRoomSnapshotData(code: string, sessionToken?: string | null): Promise<RoomSnapshot | null>;
export async function getHostRoomData(code: string): Promise<{ snapshot: RoomSnapshot; quiz: Quiz; questions: Question[] } | null>;
```

### Server Actions (all return `ActionResult<T>`, never throw)
Exactly the signatures in SPEC §10.2–§10.6. Additional notes:
- `createRoom(quizId)` returns `{ code }` (do not call `redirect()`).
- `hostLogout(): Promise<void>` (spec signature) — delete the cookie, do not return an ActionResult.
- `getHostRoom(code)` returns `{ snapshot, quiz, questions }`.
- `getAnswerBreakdown(code, questionId)` returns `{ counts, correctIndex, answered, participants }`.
- `getSnapshot({ code, sessionToken })` for players.
- Use `revalidatePath` / `revalidateTag` per §10.7 / §12.8 where relevant.

### Frontend hooks (frontend owns, must consume the above)
```ts
// use-countdown.ts
export function useCountdown(endsAt: string | null, serverOffsetMs?: number):
  { remainingMs: number; remainingSeconds: number; expired: boolean };

// use-server-clock.ts
export function useServerClock(): { offsetMs: number; syncFrom: (iso: string | null) => void };

// use-room-channel.ts
export function useRoomChannel(options: {
  code: string;
  role: "host" | "player";
  presence?: PresenceMeta | null;
  onEvent?: (event: RealtimeEvent) => void;
  onPresence?: (players: PresenceMeta[]) => void;
}): { connected: boolean };

// use-player-session.ts / use-host-room.ts — frontend-defined shapes.
```

### `src/lib/seo.ts` (frontend owns)
```ts
export function absoluteUrl(path?: string): string;
export function quizMetadata(quiz: Quiz): Metadata;
export function quizJsonLd(quiz: Quiz, questionCount: number, totalSeconds: number): object;
export function homeJsonLd(): object;
```

## UI contract highlights (frontend)

- Root layout: `next/font/google` Bricolage Grotesque + Inter, `metadataBase`, title template `%s · Sportify Arena`, skip link, `<Toaster />`.
- Design tokens exactly per SPEC §2.4 under `@theme` in `globals.css`. Dark arena background, lime primary, saffron streak, coral error, mist text.
- Motion: framer-motion; `AnimatePresence mode="wait"`, 180 ms fades, staggered cards, podium rises; all gated by `useReducedMotion()`.
- Never import `@/lib/env`, `@/lib/auth`, `@/lib/supabase/admin`, `@/lib/supabase/realtime`, or `@/lib/queries/*` into a `"use client"` file. Client realtime comes from `@/lib/supabase/realtime-shared` + `@/lib/supabase/browser`.
- Server Actions may be imported into client components.
- `useSearchParams()` in a client component must be inside a `<Suspense>` boundary.
- QR: plain `<img>` pointing at `https://api.qrserver.com/v1/create-qr-code/?size=220x220&data=<encoded join url>` (CSP allows https images). Always include alt text.
- Copy Google Meet invite exactly per SPEC §11.9.
- `robots` metadata: marketing pages indexable; `(host)` and `(play)` layouts `noindex, nofollow, nocache`.
- All public pages export metadata / generateMetadata with canonical URLs.

## Build expectations

- `npm run build` must pass with the placeholder `.env.local` and **no database**. That means:
  - queries catch connection errors and return empty results;
  - `generateStaticParams` returns `[]` when the DB is unavailable;
  - no page calls a throwing helper at module scope.
- `npm run typecheck` must pass after both agents finish.
- Keep files `kebab-case` except components (`PascalCase` is acceptable for component file names only if the spec says so; the spec's tree uses kebab-case for component files, so use kebab-case).
