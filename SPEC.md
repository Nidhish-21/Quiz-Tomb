# Sportify Arena — Technical Specification

**A reusable, SEO-friendly, real-time multiplayer live quiz platform.**

| Field | Value |
|---|---|
| Product | Sportify Arena |
| First event | "Sportify Kabaddi Championship" — 15-question live quiz during a Google Meet presentation |
| Document version | 1.0.0 |
| Status | Approved for implementation |
| Stack | Next.js 16 (App Router) · TypeScript · Tailwind CSS v4 · Framer Motion · Lucide React · React Three Fiber (three + drei + postprocessing) for the hero energy field · Supabase (PostgreSQL, Realtime Presence + Broadcast) |
| Hosting | Vercel (app) · Supabase (database + realtime) |

---

## Table of contents

1. [Product brief](#1-product-brief)
2. [Stack and conventions](#2-stack-and-conventions)
3. [Folder structure](#3-folder-structure)
4. [Data model](#4-data-model)
5. [SQL: schema, functions, RLS, seed](#5-sql-schema-functions-rls-seed)
6. [Realtime contract](#6-realtime-contract)
7. [Room state machine](#7-room-state-machine)
8. [Scoring](#8-scoring)
9. [Shared TypeScript types](#9-shared-typescript-types)
10. [Server Actions](#10-server-actions)
11. [Routes and UI](#11-routes-and-ui)
12. [SEO](#12-seo)
13. [Security](#13-security)
14. [Build order and acceptance](#14-build-order-and-acceptance)

---

## 1. Product brief

### 1.1 What this is

Sportify Arena is a zero-install live quiz. A host opens a quiz, creates a room, and shares one link. Players open the link on their phones, confirm a display name prefilled from their Google account, and compete in real time. The first production use is a Kabaddi quiz presented over Google Meet: the host shares the dashboard, players answer on their own devices, and the leaderboard resolves live.

The product is **reusable**, not Kabaddi-specific. Kabaddi is the first category; Cricket, Football, Athletics, and Fun Trivia are supported by the same data model and UI.

### 1.2 Personas

| Persona | Needs | Success looks like |
|---|---|---|
| **Host** (Sportify presenter) | Create/edit quizzes, open a room, see who joined, control question flow, see the room's answers, close with a podium | Runs a 15-question session without touching the database or reloading mid-game |
| **Player** (meeting attendee) | Join in under 10 seconds on a phone, read full question and options, know if they were right, see their rank | Answers all 15 questions without a lost connection or a scroll-hunt |
| **Visitor** (search traffic) | Discover quizzes, browse by sport, read a quiz page | Lands on `/quizzes`, sees structured data, can start a room in one click |

### 1.3 Non-goals (v1)

- No passwords, no sign-up form: everybody (host and player) signs in with Supabase Google OAuth, restricted to the email domains in `ALLOWED_HOST_DOMAINS`.
- No team accounts, no sharing of a login: each player's participant row is bound to their own auth user, so one user cannot occupy two seats in a room.
- No payments, no prize redemption, no anti-cheat beyond server-side scoring.
- No native apps, no offline play, no team mode.
- No per-question media upload. Questions accept an external image **URL** only.
- No analytics dashboard beyond the room's own answer breakdown.

### 1.4 Definition of done for the first session

1. Host signs in with Google from an allowed institute domain, opens "Sportify Kabaddi Championship", clicks **Create room**.
2. Host copies the invite and pastes it into the Google Meet chat.
3. At least 5 players join from phones; each appears in the lobby roster within 1 second.
4. Host starts the quiz. All players see question 1 simultaneously; the countdown bar runs.
5. A player answers; the button locks, feedback appears, and their rank updates.
6. Host reveals, shows the leaderboard, advances. This repeats for 15 questions.
7. Host shows the final podium; the top 3 are visible on the shared screen.
8. No page reload is required at any point, on host or player device.

---

## 2. Stack and conventions

### 2.1 Versions

| Package | Version | Notes |
|---|---|---|
| `next` | `^16.0.0` | App Router. `params` and `searchParams` are **async**. `middleware.ts` is replaced by `proxy.ts`. |
| `react` / `react-dom` | `^19.0.0` | Server Components by default |
| `typescript` | `^5.7.0` | `strict: true` |
| `tailwindcss` | `^4.0.0` | CSS-first config via `@theme` in `globals.css`; `@tailwindcss/postcss` |
| `framer-motion` | `^12.0.0` | Client components only |
| `lucide-react` | `^0.500.0` | Icons |
| `@supabase/supabase-js` | `^2.49.0` | Browser, server, and admin clients |
| `@supabase/ssr` | `^0.6.0` | Cookie-based server client (host session only) |
| `zod` | `^3.24.0` | All action input validation |
| `clsx` + `tailwind-merge` | latest | `cn()` helper |

### 2.2 Environment variables

```bash
# .env.example
NEXT_PUBLIC_SITE_URL=http://localhost:3000
NEXT_PUBLIC_SUPABASE_URL=https://<project-ref>.supabase.co
NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=sb_publishable_...
SUPABASE_SECRET_KEY=sb_secret_...

# Optional legacy key names, read as fallbacks during the 2026 transition
NEXT_PUBLIC_SUPABASE_ANON_KEY=
SUPABASE_SERVICE_ROLE_KEY=

# Host access: comma-separated Google email domains.
# `study.iitm.ac.in` matches that domain exactly, `.study.iitm.ac.in` matches
# it plus every subdomain.
ALLOWED_HOST_DOMAINS=study.iitm.ac.in,.study.iitm.ac.in

# Optional: Google Meet room shown in the invite text
NEXT_PUBLIC_MEET_URL=https://meet.google.com/xxx-xxxx-xxx
```

`src/lib/env.ts` validates these once at module load with Zod and exports a typed `env` object. `SUPABASE_SECRET_KEY` is server-only and must never be prefixed with `NEXT_PUBLIC_`. `ALLOWED_HOST_DOMAINS` is read directly from `process.env` (no Zod entry) so a missing value fails closed: nobody is a host.

### 2.3 Conventions

- **Server Components by default.** Add `"use client"` only for interaction, timers, animation, or realtime.
- **Mutations are Server Actions** in `src/actions/*.ts`. No `fetch` calls to route handlers for mutations.
- **Every action returns** `ActionResult<T>` and never throws to the client.
- **Every action validates** its input with Zod before touching the database.
- **Database writes** use the admin client only inside actions after authorization. Browser code never holds the secret key.
- **Class names** go through `cn()`.
- **Time** is always stored as `timestamptz` and sent to clients as ISO-8601 UTC strings. Countdowns are computed from `endsAt` on the client clock, corrected once by server offset.
- **IDs** are UUID v4 (`gen_random_uuid()`), except `answers.id` which is `bigint identity` for insert throughput.
- **Naming**: DB `snake_case`, TypeScript `camelCase`, components `PascalCase`, files `kebab-case` except components.

### 2.4 Design tokens

Defined in `src/app/globals.css` under `@theme`:

| Token | Value | Use |
|---|---|---|
| `--color-arena-950` | `#07120d` | Page background |
| `--color-arena-900` | `#0c1f17` | Card background |
| `--color-arena-800` | `#123026` | Elevated surface |
| `--color-lime-400` | `#b6f36a` | Primary action, correct |
| `--color-saffron-500` | `#ff8a3d` | Streak, highlight |
| `--color-coral-500` | `#ff5d5d` | Incorrect, destructive |
| `--color-mist-100` | `#eaf4ee` | Primary text |
| `--color-mist-400` | `#9db3a8` | Secondary text |
| `--radius-card` | `1.25rem` | Cards |
| `--font-display` | `"Bricolage Grotesque", sans-serif` | Headings, scores |
| `--font-body` | `"Inter", sans-serif` | Body |

Cover themes map to CSS gradient classes: `court_green`, `stadium_night`, `saffron_flare`, `ocean_blue`, `midnight_purple`, `sunset_orange`.

---

## 3. Folder structure

```
kabaddi-live-quiz/
├── .env.example
├── .env.local                        # git-ignored
├── .gitignore
├── README.md
├── SPEC.md
├── package.json
├── pnpm-lock.yaml
├── tsconfig.json
├── next.config.ts
├── postcss.config.mjs
├── eslint.config.mjs
├── public/
│   ├── favicon.ico
│   ├── sportify-mark.svg
│   ├── covers/
│   │   ├── court-green.svg
│   │   ├── stadium-night.svg
│   │   ├── saffron-flare.svg
│   │   ├── ocean-blue.svg
│   │   ├── midnight-purple.svg
│   │   └── sunset-orange.svg
│   └── sounds/
│       ├── tick.mp3
│       ├── correct.mp3
│       └── reveal.mp3
├── supabase/
│   ├── config.toml
│   ├── migrations/
│   │   ├── 20260101000000_init.sql   # §5.1–5.6
│   │   └── 20261128000000_player_auth.sql   # participants.user_id, join_room(p_user_id)
│   └── seed.sql                      # §5.7
└── src/
    ├── proxy.ts                      # Next.js 16 route protection (replaces middleware.ts)
    ├── app/
    │   ├── layout.tsx                # <html>, fonts, metadata base, Toaster
    │   ├── globals.css               # Tailwind v4 @theme tokens
    │   ├── not-found.tsx
    │   ├── error.tsx
    │   ├── sitemap.ts
    │   ├── robots.ts
    │   ├── manifest.ts
    │   ├── opengraph-image.tsx       # site-wide OG fallback
    │   ├── (marketing)/
    │   │   ├── layout.tsx            # public header + footer
    │   │   ├── page.tsx              # /
    │   │   └── quizzes/
    │   │       ├── page.tsx          # /quizzes
    │   │       └── [slug]/
    │   │           ├── page.tsx      # /quizzes/[slug]
    │   │           ├── opengraph-image.tsx
    │   │           └── not-found.tsx
    │   ├── (host)/
    │   │   ├── layout.tsx            # host shell, noindex
    │   │   ├── host/
    │   │   │   ├── login/page.tsx    # /host/login
    │   │   │   ├── page.tsx          # /host (quiz + room list)
    │   │   │   └── [roomCode]/
    │   │   │       ├── page.tsx      # /host/[roomCode] (server shell)
    │   │   │       ├── loading.tsx
    │   │   │       └── host-room.tsx # "use client" dashboard
    │   │   ├── create/page.tsx       # /create
    │   │   └── edit/[quizId]/page.tsx# /edit/[quizId]
    │   ├── (play)/
    │   │   ├── layout.tsx            # full-bleed mobile shell, noindex
    │   │   └── play/
    │   │       ├── page.tsx          # /play (enter code)
    │   │       └── [roomCode]/page.tsx # /play/[roomCode] (server shell)
    │   └── api/
    │       ├── health/route.ts
    │       └── cron/purge-rooms/route.ts
    ├── actions/
    │   ├── auth.ts
    │   ├── quizzes.ts
    │   ├── rooms.ts
    │   ├── play.ts
    │   └── answers.ts
    ├── components/
    │   ├── ui/
    │   │   ├── button.tsx
    │   │   ├── input.tsx
    │   │   ├── textarea.tsx
    │   │   ├── select.tsx
    │   │   ├── card.tsx
    │   │   ├── badge.tsx
    │   │   ├── dialog.tsx
    │   │   ├── toast.tsx
    │   │   ├── progress.tsx
    │   │   ├── switch.tsx
    │   │   └── skeleton.tsx
    │   ├── layout/
    │   │   ├── site-header.tsx
    │   │   ├── site-footer.tsx
    │   │   └── container.tsx
    │   ├── quiz/
    │   │   ├── quiz-card.tsx
    │   │   ├── quiz-grid.tsx
    │   │   ├── category-filter.tsx
    │   │   ├── quiz-hero.tsx
    │   │   └── quiz-facts.tsx
    │   ├── builder/
    │   │   ├── quiz-form.tsx
    │   │   ├── question-editor.tsx
    │   │   ├── question-row.tsx
    │   │   ├── cover-picker.tsx
    │   │   ├── visibility-picker.tsx
    │   │   └── json-importer.tsx
    │   ├── host/
    │   │   ├── room-code-card.tsx
    │   │   ├── meet-invite.tsx
    │   │   ├── lobby-roster.tsx
    │   │   ├── host-controls.tsx
    │   │   ├── question-preview.tsx
    │   │   ├── answer-breakdown.tsx
    │   │   ├── live-leaderboard.tsx
    │   │   └── podium.tsx
    │   ├── play/
    │   │   ├── join-form.tsx
    │   │   ├── player-lobby.tsx
    │   │   ├── question-card.tsx
    │   │   ├── option-button.tsx
    │   │   ├── countdown-bar.tsx
    │   │   ├── answer-feedback.tsx
    │   │   ├── player-rank.tsx
    │   │   └── final-podium.tsx
    │   └── seo/
    │       └── json-ld.tsx
    ├── hooks/
    │   ├── use-room-channel.ts
    │   ├── use-host-room.ts
    │   ├── use-player-session.ts
    │   ├── use-countdown.ts
    │   └── use-server-clock.ts
    ├── lib/
    │   ├── supabase/
    │   │   ├── browser.ts            # createBrowserClient (publishable key)
    │   │   ├── server.ts             # createServerClient (cookies, host session)
    │   │   ├── admin.ts              # createClient (secret key, server-only)
    │   │   └── realtime.ts           # channel helpers + httpSend
    │   ├── types.ts                  # §9
    │   ├── database.types.ts         # generated: supabase gen types typescript
    │   ├── constants.ts              # categories, themes, limits, copy
    │   ├── env.ts
    │   ├── auth.ts                   # host email allow-list + session lookup
    │   ├── room-code.ts              # digits, format, generate, normalize
    │   ├── scoring.ts                # client-side preview of §8 (display only)
    │   ├── validation.ts             # Zod schemas
    │   ├── seo.ts                    # metadata builders, JSON-LD builders
    │   ├── queries/
    │   │   ├── quizzes.ts            # server-side reads (admin client)
    │   │   └── rooms.ts
    │   └── utils.ts                  # cn, formatScore, clamp, safeImageUrl
    └── styles/
        └── animations.css
```

All `app/...` paths in this document are relative to `src/`, because the project uses the `src` directory. `src/app/sitemap.ts` and `src/app/robots.ts` are the App Router metadata routes required by the brief.

### 3.1 Route map

| Route | Rendering | Auth | Indexable |
|---|---|---|---|
| `/` | Static + ISR 1h | Public | Yes |
| `/quizzes` | Static + ISR 1h, `searchParams` for category | Public | Yes |
| `/quizzes/[slug]` | `generateStaticParams` + ISR 1h | Public | Yes, if `visibility = 'public'` |
| `/play` | Static shell | Public | No |
| `/play/[roomCode]` | Dynamic | Public (room code is the secret) | No |
| `/host/login` | Static | Public | No |
| `/host` | Dynamic | Host cookie | No |
| `/host/[roomCode]` | Dynamic | Host cookie | No |
| `/create` | Dynamic | Host cookie | No |
| `/edit/[quizId]` | Dynamic | Host cookie | No |
| `/api/health` | Route handler | Public | No |
| `/api/cron/purge-rooms` | Route handler | `CRON_SECRET` bearer | No |
| `/sitemap.xml` | Generated | Public | — |
| `/robots.txt` | Generated | Public | — |

### 3.2 `next.config.ts`

```ts
import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  images: {
    remotePatterns: [{ protocol: "https", hostname: "**" }],
  },
  experimental: {
    serverActions: { bodySizeLimit: "2mb" },
  },
};

export default nextConfig;
```

### 3.3 `src/proxy.ts`

Next.js 16 runs Proxy on the Node.js runtime by default and replaces `middleware.ts`.

```ts
import { NextResponse, type NextRequest } from "next/server";
import { createServerClient } from "@supabase/ssr";
import { isAllowedHostEmail, safeNextPath } from "@/lib/auth";
import { supabasePublicConfig } from "@/lib/supabase/config";

export default async function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;

  if (pathname === "/host/login") return NextResponse.next();

  const { url, publishableKey } = supabasePublicConfig();
  let response = NextResponse.next({ request });

  const supabase = createServerClient(url, publishableKey, {
    cookies: {
      getAll: () => request.cookies.getAll(),
      setAll(cookiesToSet) {
        for (const { name, value } of cookiesToSet) request.cookies.set(name, value);
        response = NextResponse.next({ request });
      },
    },
  });

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user || !isAllowedHostEmail(user.email)) {
    const login = request.nextUrl.clone();
    login.pathname = "/host/login";
    login.search = `?next=${encodeURIComponent(safeNextPath(pathname))}&error=${user ? "unauthorized_domain" : "auth_required"}`;
    return NextResponse.redirect(login);
  }

  return response;
}

export const config = {
  matcher: ["/create/:path*", "/edit/:path*", "/host/:path*"],
};
```

Defense in depth: every mutating action in `src/actions/quizzes.ts` and `src/actions/rooms.ts` calls `requireHost()` again before writing.

---

## 4. Data model

### 4.1 Entity relationships

```
quizzes 1 ──── * questions
   │                  │
   │                  │ (question_id, denormalised for query speed)
   *                  *
rooms 1 ──── * participants
   │                  │
   │                  │
   *                  *
answers ──────────────┘
```

- A **quiz** owns an ordered list of **questions**. `questions.position` is 0-based and contiguous.
- A **room** is one live playthrough of a quiz. Many rooms can reference the same quiz.
- A **participant** belongs to exactly one room. Identity is `(room_id, session_token)`; there is no auth user.
- An **answer** is unique per `(participant_id, question_id)`. Correctness and points are computed server-side at insert time and never recomputed.

### 4.2 Enums

| Enum | Values |
|---|---|
| `sport_category` | `cricket`, `football`, `kabaddi`, `athletics`, `fun_trivia` |
| `quiz_visibility` | `draft`, `unlisted`, `public` |
| `cover_theme` | `court_green`, `stadium_night`, `saffron_flare`, `ocean_blue`, `midnight_purple`, `sunset_orange` |
| `room_status` | `lobby`, `question`, `reveal`, `leaderboard`, `finished` |

### 4.3 Invariants

| # | Invariant | Enforced by |
|---|---|---|
| I1 | A quiz has 1–100 questions; positions are unique per quiz | unique index + action validation |
| I2 | Every question has exactly 4 non-empty options of ≤ 120 chars | `is_valid_options()` check |
| I3 | `correct_index` ∈ [0,3] | check constraint |
| I4 | `timer_seconds` ∈ [10,60]; `points_multiplier` ∈ {1,2} | check constraints |
| I5 | A room's `code` is exactly 6 digits | check + generator |
| I6 | `rooms.current_question_index = -1` only while `status = 'lobby'` | `advance_room()` |
| I7 | One answer per participant per question | unique constraint |
| I8 | An answer is accepted only while `status = 'question'`, for the current question, within `timer + 750 ms` | `submit_answer()` |
| I9 | `correct_index` is never returned to a player while `status = 'question'` | `get_room_snapshot()` |
| I10 | Only one host transition succeeds per `rooms.version` | optimistic lock in `advance_room()` |
| I11 | A room expires 6 h after creation | `expires_at` default + guards |
| I12 | Display names are unique per room, case-insensitively | unique expression index |

### 4.4 Capacity and limits

| Limit | Value | Rationale |
|---|---|---|
| Questions per quiz | 100 | UI and payload sanity |
| Options per question | 4 (fixed) | Design requirement |
| Timer | 10–60 s | Design requirement |
| Participants per room | 200 | Presence fan-out and Postgres row locks stay cheap |
| Rooms per quiz (concurrent) | unlimited | Each room is independent |
| Display name | 1–24 chars after whitespace collapse | Phone keyboards |
| Room lifetime | 6 h | Prevents code reuse collisions and stale data |
| Leaderboard payload | top 10 players | Bandwidth on 3G |
| Answer grace window | 750 ms after `endsAt` | Network jitter |

---

## 5. SQL: schema, functions, RLS, seed

SQL lives in `supabase/migrations/` (`20260101000000_init.sql`, then `20261128000000_player_auth.sql`). Run with `supabase db reset` locally and `supabase db push` for production.

### 5.1 Extensions and enums

```sql
-- ============================================================
-- 0. Extensions
-- ============================================================
create extension if not exists pgcrypto;      -- gen_random_uuid()

-- ============================================================
-- 1. Enums
-- ============================================================
create type public.sport_category as enum
  ('cricket', 'football', 'kabaddi', 'athletics', 'fun_trivia');

create type public.quiz_visibility as enum
  ('draft', 'unlisted', 'public');

create type public.cover_theme as enum
  ('court_green', 'stadium_night', 'saffron_flare',
   'ocean_blue', 'midnight_purple', 'sunset_orange');

create type public.room_status as enum
  ('lobby', 'question', 'reveal', 'leaderboard', 'finished');
```

### 5.2 Tables

```sql
-- ============================================================
-- 2. Helper: option-array validation (immutable, usable in CHECK)
-- ============================================================
create or replace function public.is_valid_options(p_options jsonb)
returns boolean
language sql
immutable
parallel safe
as $$
  select jsonb_typeof(p_options) = 'array'
     and jsonb_array_length(p_options) = 4
     and not exists (
       select 1
       from jsonb_array_elements(p_options) as e(v)
       where jsonb_typeof(v) <> 'string'
          or char_length(v #>> '{}') not between 1 and 120
     );
$$;

-- ============================================================
-- 3. quizzes
-- ============================================================
create table public.quizzes (
  id            uuid primary key default gen_random_uuid(),
  slug          text not null unique,
  title         text not null,
  description   text not null default '',
  category      public.sport_category not null,
  cover_theme   public.cover_theme not null default 'court_green',
  visibility    public.quiz_visibility not null default 'draft',
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  published_at  timestamptz,

  constraint quizzes_slug_format
    check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$' and char_length(slug) between 3 and 80),
  constraint quizzes_title_len
    check (char_length(title) between 3 and 120),
  constraint quizzes_description_len
    check (char_length(description) <= 500),
  constraint quizzes_published_consistency
    check (visibility <> 'public' or published_at is not null)
);

comment on table public.quizzes is
  'A reusable quiz. visibility=public is listed and indexable; unlisted is playable by link; draft is hidden.';

-- ============================================================
-- 4. questions
-- ============================================================
create table public.questions (
  id                uuid primary key default gen_random_uuid(),
  quiz_id           uuid not null references public.quizzes(id) on delete cascade,
  position          integer not null,
  prompt            text not null,
  image_url         text,
  options           jsonb not null,
  correct_index     smallint not null,
  explanation       text not null default '',
  timer_seconds     smallint not null default 20,
  points_multiplier smallint not null default 1,
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now(),

  constraint questions_position_non_negative check (position >= 0),
  constraint questions_position_unique unique (quiz_id, position),
  constraint questions_prompt_len check (char_length(prompt) between 3 and 300),
  constraint questions_options_valid check (public.is_valid_options(options)),
  constraint questions_correct_index check (correct_index between 0 and 3),
  constraint questions_explanation_len check (char_length(explanation) <= 600),
  constraint questions_timer check (timer_seconds between 10 and 60),
  constraint questions_multiplier check (points_multiplier in (1, 2)),
  constraint questions_image_url_https
    check (image_url is null or image_url ~ '^https://')
);

-- ============================================================
-- 5. rooms
-- ============================================================
create table public.rooms (
  id                     uuid primary key default gen_random_uuid(),
  code                   text not null unique,
  quiz_id                uuid not null references public.quizzes(id) on delete cascade,
  status                 public.room_status not null default 'lobby',
  current_question_index integer not null default -1,
  question_started_at    timestamptz,
  question_ends_at       timestamptz,
  revealed_at            timestamptz,
  version                integer not null default 0,
  created_at             timestamptz not null default now(),
  started_at             timestamptz,
  finished_at            timestamptz,
  expires_at             timestamptz not null default (now() + interval '6 hours'),

  constraint rooms_code_format check (code ~ '^[0-9]{6}$'),
  constraint rooms_index_range check (current_question_index between -1 and 99),
  constraint rooms_lobby_index
    check (status <> 'lobby' or current_question_index = -1),
  constraint rooms_version_non_negative check (version >= 0)
);

comment on column public.rooms.version is
  'Optimistic concurrency token. Every host transition increments it; callers must pass the version they last saw.';

-- ============================================================
-- 6. participants
-- ============================================================
create table public.participants (
  id                uuid primary key default gen_random_uuid(),
  room_id           uuid not null references public.rooms(id) on delete cascade,
  display_name      text not null,
  session_token     uuid not null default gen_random_uuid(),
  score             integer not null default 0,
  streak            integer not null default 0,
  best_streak       integer not null default 0,
  correct_count     integer not null default 0,
  answered_count    integer not null default 0,
  total_response_ms bigint not null default 0,
  joined_at         timestamptz not null default now(),
  last_seen_at      timestamptz not null default now(),

  constraint participants_name_len
    check (char_length(display_name) between 1 and 24),
  constraint participants_score_non_negative check (score >= 0),
  constraint participants_streak_non_negative check (streak >= 0)
);

-- Case-insensitive uniqueness per room.
create unique index participants_room_name_key
  on public.participants (room_id, lower(display_name));

-- ============================================================
-- 7. answers
-- ============================================================
create table public.answers (
  id             bigint generated always as identity primary key,
  room_id        uuid not null references public.rooms(id) on delete cascade,
  question_id    uuid not null references public.questions(id) on delete cascade,
  participant_id uuid not null references public.participants(id) on delete cascade,
  selected_index smallint not null,
  is_correct     boolean not null,
  response_ms    integer not null,
  points_awarded integer not null default 0,
  streak_bonus   integer not null default 0,
  created_at     timestamptz not null default now(),

  constraint answers_selected_index check (selected_index between 0 and 3),
  constraint answers_response_ms check (response_ms >= 0),
  constraint answers_points_non_negative check (points_awarded >= 0),
  constraint answers_one_per_question unique (participant_id, question_id)
);
```

### 5.3 Indexes

```sql
-- Public discovery
create index quizzes_public_category_idx
  on public.quizzes (category, published_at desc)
  where visibility = 'public';

create index quizzes_public_published_idx
  on public.quizzes (published_at desc)
  where visibility = 'public';

-- Question ordering
create index questions_quiz_position_idx
  on public.questions (quiz_id, position);

-- Room lookup and housekeeping
create index rooms_status_expires_idx
  on public.rooms (status, expires_at);
create index rooms_quiz_idx
  on public.rooms (quiz_id, created_at desc);

-- Leaderboard reads
create index participants_leaderboard_idx
  on public.participants (room_id, score desc, total_response_ms asc, joined_at asc);

-- Answer aggregation for the host breakdown
create index answers_room_question_idx
  on public.answers (room_id, question_id);
create index answers_participant_idx
  on public.answers (participant_id);
```

### 5.4 Triggers

```sql
-- Keep updated_at fresh.
create or replace function public.touch_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

create trigger quizzes_touch_updated_at
  before update on public.quizzes
  for each row execute function public.touch_updated_at();

create trigger questions_touch_updated_at
  before update on public.questions
  for each row execute function public.touch_updated_at();

-- Stamp published_at exactly once when a quiz first becomes public.
create or replace function public.stamp_published_at()
returns trigger
language plpgsql
as $$
begin
  if new.visibility = 'public' and new.published_at is null then
    new.published_at := now();
  end if;
  return new;
end;
$$;

create trigger quizzes_stamp_published_at
  before insert or update of visibility on public.quizzes
  for each row execute function public.stamp_published_at();

-- Reject question reordering that would create gaps or duplicates.
create or replace function public.assert_contiguous_positions(p_quiz_id uuid)
returns void
language plpgsql
as $$
declare
  v_count int;
  v_min int;
  v_max int;
  v_distinct int;
begin
  select count(*), min(position), max(position), count(distinct position)
    into v_count, v_min, v_max, v_distinct
  from public.questions
  where quiz_id = p_quiz_id;

  if v_count = 0 then return; end if;
  if v_min <> 0 or v_max <> v_count - 1 or v_distinct <> v_count then
    raise exception 'QUESTIONS_NOT_CONTIGUOUS'
      using errcode = 'P0001',
            hint = 'Positions must be 0..n-1 with no gaps or duplicates.';
  end if;
end;
$$;
```

Reordering is done inside a single transaction: temporarily offset all positions by `+1000`, then rewrite `0..n-1`, then call `assert_contiguous_positions`. The unique index is deferred by the offset step.

### 5.5 Row Level Security

**Model:** deny by default. Anonymous clients never read `questions`, `rooms`, `participants`, or `answers` directly — those tables are only reachable through `SECURITY DEFINER` functions with narrow return shapes, or through server-side code holding the secret key. This is what keeps `correct_index` off the wire during a live question.

```sql
-- ============================================================
-- 8. Enable RLS everywhere
-- ============================================================
alter table public.quizzes      enable row level security;
alter table public.questions    enable row level security;
alter table public.rooms        enable row level security;
alter table public.participants enable row level security;
alter table public.answers      enable row level security;

-- Remove Supabase's default table grants so RLS is the only gate.
revoke all on public.quizzes      from anon, authenticated;
revoke all on public.questions    from anon, authenticated;
revoke all on public.rooms        from anon, authenticated;
revoke all on public.participants from anon, authenticated;
revoke all on public.answers      from anon, authenticated;

-- Public discovery: published quizzes only.
grant select on public.quizzes to anon, authenticated;

create policy "published quizzes are readable"
  on public.quizzes
  for select
  to anon, authenticated
  using (visibility = 'public');

-- No policies are created for questions / rooms / participants / answers.
-- With RLS enabled and no policy, every anon/authenticated access is denied.
-- The service role bypasses RLS and is used only in server actions.
```

| Table | anon SELECT | anon INSERT/UPDATE/DELETE | Reachable via |
|---|---|---|---|
| `quizzes` | `visibility = 'public'` | denied | direct (discovery), RPC, server |
| `questions` | denied | denied | server action (secret key) |
| `rooms` | denied | denied | `get_room_public`, `get_room_snapshot`, server |
| `participants` | denied | denied | `join_room`, `get_room_snapshot`, server |
| `answers` | denied | denied | `submit_answer` only |

### 5.6 Functions (RPCs)

All functions are `SECURITY DEFINER` with a pinned `search_path`. Public functions are granted to `anon`; host-only functions are revoked from everyone and called with the secret key.

#### 5.6.1 Room code generation

```sql
create or replace function public.generate_room_code()
returns text
language sql
volatile
as $$
  -- Six digits, zero-padded: 000000–999999.
  select lpad(floor(random() * 1000000)::int::text, 6, '0');
$$;
```

#### 5.6.2 `create_room` (host only)

```sql
create or replace function public.create_room(p_quiz_id uuid)
returns public.rooms
language plpgsql
security definer
set search_path = public
as $$
declare
  v_room    public.rooms;
  v_code    text;
  v_attempt int := 0;
begin
  if not exists (
    select 1 from public.quizzes
    where id = p_quiz_id and visibility <> 'draft'
  ) then
    raise exception 'QUIZ_NOT_FOUND' using errcode = 'P0002';
  end if;

  if not exists (select 1 from public.questions where quiz_id = p_quiz_id) then
    raise exception 'QUIZ_EMPTY' using errcode = 'P0002';
  end if;

  loop
    v_attempt := v_attempt + 1;
    v_code := public.generate_room_code();
    begin
      insert into public.rooms (code, quiz_id)
      values (v_code, p_quiz_id)
      returning * into v_room;
      return v_room;
    exception when unique_violation then
      if v_attempt >= 10 then
        raise exception 'ROOM_CODE_EXHAUSTED' using errcode = 'P0001';
      end if;
    end;
  end loop;
end;
$$;

revoke all on function public.create_room(uuid) from public, anon, authenticated;
grant execute on function public.create_room(uuid) to service_role;
```

#### 5.6.3 `join_room` (public)

```sql
create or replace function public.join_room(
  p_code          text,
  p_display_name  text,
  p_user_id       uuid default null,
  p_session_token uuid default null
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_room        public.rooms;
  v_participant public.participants;
  v_name        text;
  v_count       int;
begin
  select * into v_room
  from public.rooms
  where code = upper(trim(p_code));

  if not found then
    raise exception 'ROOM_NOT_FOUND' using errcode = 'P0002';
  end if;
  if v_room.expires_at <= now() then
    raise exception 'ROOM_EXPIRED' using errcode = 'P0002';
  end if;

  -- Reconnect path: a valid token always wins, at any phase.
  if p_session_token is not null then
    select * into v_participant
    from public.participants
    where room_id = v_room.id and session_token = p_session_token;

    if found then
      update public.participants
      set last_seen_at = now()
      where id = v_participant.id;

      return jsonb_build_object(
        'participantId', v_participant.id,
        'sessionToken',  v_participant.session_token,
        'displayName',   v_participant.display_name,
        'reconnected',   true,
        'roomStatus',    v_room.status
      );
    end if;
  end if;

  -- Authenticated path: one participant row per auth user per room, at any
  -- phase. The server action derives p_user_id from the Supabase session, so a
  -- client cannot claim somebody else's identity.
  if p_user_id is not null then
    select * into v_participant
    from public.participants
    where room_id = v_room.id and user_id = p_user_id;

    if found then
      update public.participants
      set last_seen_at = now()
      where id = v_participant.id;

      return jsonb_build_object(
        'participantId', v_participant.id,
        'sessionToken',  v_participant.session_token,
        'displayName',   v_participant.display_name,
        'reconnected',   true,
        'roomStatus',    v_room.status
      );
    end if;
  end if;

  if v_room.status <> 'lobby' then
    raise exception 'ROOM_ALREADY_STARTED' using errcode = 'P0001';
  end if;

  v_name := regexp_replace(trim(p_display_name), '[[:cntrl:]]', '', 'g');
  v_name := regexp_replace(v_name, '\s+', ' ', 'g');

  if char_length(v_name) < 1 or char_length(v_name) > 24 then
    raise exception 'INVALID_NAME' using errcode = '22023';
  end if;

  select count(*) into v_count
  from public.participants
  where room_id = v_room.id;

  if v_count >= 200 then
    raise exception 'ROOM_FULL' using errcode = 'P0001';
  end if;

  begin
    insert into public.participants (room_id, display_name, user_id)
    values (v_room.id, v_name, p_user_id)
    returning * into v_participant;
  exception when unique_violation then
    -- Lost a race for the same (room, user): hand back the winning row.
    if p_user_id is not null then
      select * into v_participant
      from public.participants
      where room_id = v_room.id and user_id = p_user_id;

      if found then
        return jsonb_build_object(
          'participantId', v_participant.id,
          'sessionToken',  v_participant.session_token,
          'displayName',   v_participant.display_name,
          'reconnected',   true,
          'roomStatus',    v_room.status
        );
      end if;
    end if;
    raise exception 'NAME_TAKEN' using errcode = '23505';
  end;

  return jsonb_build_object(
    'participantId', v_participant.id,
    'sessionToken',  v_participant.session_token,
    'displayName',   v_participant.display_name,
    'reconnected',   false,
    'roomStatus',    v_room.status
  );
end;
$$;

grant execute on function public.join_room(text, text, uuid, uuid) to authenticated;
```

Sign-in is required to play, so `anon` no longer gets the RPC. `participants.user_id` (nullable, `references auth.users(id) on delete cascade`) is added by `20261128000000_player_auth.sql` together with a partial unique index on `(room_id, user_id)`, so one auth user holds at most one row per room.

#### 5.6.4 `get_room_public` (public)

Used by `/play/[roomCode]` before joining and by `generateMetadata`. Returns no answers.

```sql
create or replace function public.get_room_public(p_code text)
returns jsonb
language sql
stable
security definer
set search_path = public
as $$
  select jsonb_build_object(
    'code',             r.code,
    'status',           r.status,
    'quizTitle',        q.title,
    'quizSlug',         q.slug,
    'category',         q.category,
    'coverTheme',       q.cover_theme,
    'questionCount',    (select count(*) from public.questions qq where qq.quiz_id = q.id),
    'participantCount', (select count(*) from public.participants p where p.room_id = r.id),
    'joinable',         (r.status = 'lobby' and r.expires_at > now())
  )
  from public.rooms r
  join public.quizzes q on q.id = r.quiz_id
  where r.code = upper(trim(p_code));
$$;

grant execute on function public.get_room_public(text) to anon, authenticated;
```

#### 5.6.5 `get_room_snapshot` (public)

The single source of truth for every client. It is the reconnect path, the polling fallback, and the payload the host broadcasts.

```sql
create or replace function public.get_room_snapshot(
  p_code          text,
  p_session_token uuid default null
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_room        public.rooms;
  v_quiz        public.quizzes;
  v_q           public.questions;
  v_p           public.participants;
  v_total       int;
  v_answered    int;
  v_rank        int;
  v_question    jsonb;
  v_breakdown   jsonb;
  v_leaderboard jsonb := '[]'::jsonb;
  v_revealed    boolean;
begin
  select * into v_room
  from public.rooms
  where code = upper(trim(p_code));

  if not found then
    raise exception 'ROOM_NOT_FOUND' using errcode = 'P0002';
  end if;

  select * into v_quiz from public.quizzes where id = v_room.quiz_id;

  select count(*) into v_total
  from public.questions
  where quiz_id = v_room.quiz_id;

  if p_session_token is not null then
    select * into v_p
    from public.participants
    where room_id = v_room.id and session_token = p_session_token;

    if found then
      update public.participants set last_seen_at = now() where id = v_p.id;
    end if;
  end if;

  v_revealed := v_room.status in ('reveal', 'leaderboard', 'finished');

  if v_room.current_question_index >= 0 then
    select * into v_q
    from public.questions
    where quiz_id = v_room.quiz_id
      and position = v_room.current_question_index;

    if found then
      if v_revealed then
        select jsonb_agg(
                 jsonb_build_object('index', g.i, 'count', coalesce(c.cnt, 0))
                 order by g.i
               )
        into v_breakdown
        from generate_series(0, 3) as g(i)
        left join (
          select selected_index, count(*) as cnt
          from public.answers
          where room_id = v_room.id and question_id = v_q.id
          group by selected_index
        ) c on c.selected_index = g.i;
      end if;

      v_question := jsonb_build_object(
        'id',               v_q.id,
        'position',         v_q.position,
        'prompt',           v_q.prompt,
        'imageUrl',         v_q.image_url,
        'options',          v_q.options,
        'timerSeconds',     v_q.timer_seconds,
        'pointsMultiplier', v_q.points_multiplier,
        'startedAt',        v_room.question_started_at,
        'endsAt',           v_room.question_ends_at,
        -- Deliberately withheld until reveal.
        'correctIndex',     case when v_revealed then v_q.correct_index else null end,
        'explanation',      case when v_revealed then v_q.explanation   else null end,
        'breakdown',        case when v_revealed then v_breakdown       else null end
      );
    end if;
  end if;

  if v_p.id is not null then
    select count(*) + 1 into v_rank
    from public.participants p
    where p.room_id = v_room.id
      and (
        p.score > v_p.score
        or (p.score = v_p.score and p.total_response_ms < v_p.total_response_ms)
        or (p.score = v_p.score and p.total_response_ms = v_p.total_response_ms
            and p.joined_at < v_p.joined_at)
      );
  end if;

  if v_revealed then
    select coalesce(jsonb_agg(row_to_json(l)), '[]'::jsonb)
    into v_leaderboard
    from (
      select
        row_number() over (
          order by score desc, total_response_ms asc, joined_at asc
        ) as rank,
        display_name      as name,
        score,
        streak,
        correct_count     as "correctCount"
      from public.participants
      where room_id = v_room.id
      order by score desc, total_response_ms asc, joined_at asc
      limit 10
    ) l;
  end if;

  if v_q.id is not null then
    select count(*) into v_answered
    from public.answers
    where room_id = v_room.id and question_id = v_q.id;
  else
    v_answered := 0;
  end if;

  return jsonb_build_object(
    'room', jsonb_build_object(
      'code',                 v_room.code,
      'status',               v_room.status,
      'version',              v_room.version,
      'currentQuestionIndex', v_room.current_question_index,
      'totalQuestions',       v_total,
      'participantCount',     (select count(*) from public.participants where room_id = v_room.id),
      'answeredCount',        v_answered
    ),
    'quiz', jsonb_build_object(
      'title',      v_quiz.title,
      'slug',       v_quiz.slug,
      'category',   v_quiz.category,
      'coverTheme', v_quiz.cover_theme
    ),
    'question',    v_question,
    'me', case when v_p.id is null then null else jsonb_build_object(
      'participantId', v_p.id,
      'displayName',   v_p.display_name,
      'score',         v_p.score,
      'streak',        v_p.streak,
      'correctCount',  v_p.correct_count,
      'rank',          v_rank
    ) end,
    'leaderboard', v_leaderboard
  );
end;
$$;

grant execute on function public.get_room_snapshot(text, uuid) to anon, authenticated;
```

#### 5.6.6 `submit_answer` (public)

This is the only write path available to a player, and the only place points are computed.

```sql
create or replace function public.submit_answer(
  p_code          text,
  p_session_token uuid,
  p_question_id   uuid,
  p_selected_index smallint
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_room      public.rooms;
  v_q         public.questions;
  v_p         public.participants;
  v_elapsed   int;
  v_limit_ms  int;
  v_factor    numeric;
  v_base      int;
  v_bonus     int := 0;
  v_points    int := 0;
  v_correct   boolean;
  v_streak    int;
  v_answered  int;
  v_total     int;
begin
  if p_selected_index is null or p_selected_index not between 0 and 3 then
    raise exception 'INVALID_OPTION' using errcode = '22023';
  end if;

  select * into v_room
  from public.rooms
  where code = upper(trim(p_code));

  if not found then
    raise exception 'ROOM_NOT_FOUND' using errcode = 'P0002';
  end if;
  if v_room.status <> 'question' then
    raise exception 'NOT_ACCEPTING_ANSWERS' using errcode = 'P0001';
  end if;

  -- Lock the participant row so concurrent submissions cannot double-count.
  select * into v_p
  from public.participants
  where room_id = v_room.id and session_token = p_session_token
  for update;

  if not found then
    raise exception 'INVALID_SESSION' using errcode = 'P0001';
  end if;

  select * into v_q
  from public.questions
  where id = p_question_id
    and quiz_id = v_room.quiz_id
    and position = v_room.current_question_index;

  if not found then
    raise exception 'QUESTION_MISMATCH' using errcode = 'P0001';
  end if;

  v_limit_ms := v_q.timer_seconds * 1000;

  v_elapsed := floor(
    extract(epoch from (now() - v_room.question_started_at)) * 1000
  )::int;

  if v_elapsed > v_limit_ms + 750 then
    raise exception 'TOO_LATE' using errcode = 'P0001';
  end if;

  v_elapsed  := greatest(0, least(v_limit_ms, v_elapsed));
  v_correct  := (p_selected_index = v_q.correct_index);
  v_factor   := greatest(0.25::numeric, 1 - 0.75 * (v_elapsed::numeric / v_limit_ms));
  v_base     := round(1000 * v_factor)::int * v_q.points_multiplier;

  if v_correct then
    v_streak := v_p.streak + 1;
    v_bonus  := least(500, greatest(0, (v_streak - 1) * 100));
    v_points := v_base + v_bonus;
  else
    v_streak := 0;
    v_bonus  := 0;
    v_points := 0;
  end if;

  insert into public.answers (
    room_id, question_id, participant_id,
    selected_index, is_correct, response_ms, points_awarded, streak_bonus
  ) values (
    v_room.id, v_q.id, v_p.id,
    p_selected_index, v_correct, v_elapsed, v_points, v_bonus
  );

  update public.participants
  set score             = score + v_points,
      streak            = v_streak,
      best_streak       = greatest(best_streak, v_streak),
      correct_count     = correct_count + case when v_correct then 1 else 0 end,
      answered_count    = answered_count + 1,
      total_response_ms = total_response_ms + v_elapsed,
      last_seen_at      = now()
  where id = v_p.id;

  select count(*) into v_answered
  from public.answers
  where room_id = v_room.id and question_id = v_q.id;

  select count(*) into v_total
  from public.participants
  where room_id = v_room.id;

  return jsonb_build_object(
    'isCorrect',       v_correct,
    'pointsAwarded',   v_points,
    'streakBonus',     v_bonus,
    'streak',          v_streak,
    'totalScore',      v_p.score + v_points,
    'responseMs',      v_elapsed,
    'answeredCount',   v_answered,
    'participantCount', v_total
  );
exception
  when unique_violation then
    raise exception 'ALREADY_ANSWERED' using errcode = 'P0001';
end;
$$;

grant execute on function public.submit_answer(text, uuid, uuid, smallint)
  to anon, authenticated;
```

#### 5.6.7 `advance_room` (host only)

```sql
create or replace function public.advance_room(
  p_code             text,
  p_expected_version int,
  p_action           text
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_room  public.rooms;
  v_q     public.questions;
  v_next  int;
  v_total int;
  v_now   timestamptz := clock_timestamp();
begin
  select * into v_room
  from public.rooms
  where code = upper(trim(p_code))
  for update;

  if not found then
    raise exception 'ROOM_NOT_FOUND' using errcode = 'P0002';
  end if;
  if v_room.expires_at <= now() then
    raise exception 'ROOM_EXPIRED' using errcode = 'P0002';
  end if;
  if v_room.version <> p_expected_version then
    raise exception 'STALE_VERSION' using errcode = 'P0001',
      hint = 'Reload the room before retrying.';
  end if;

  select count(*) into v_total
  from public.questions
  where quiz_id = v_room.quiz_id;

  if p_action = 'start' then
    if v_room.status <> 'lobby' then
      raise exception 'INVALID_TRANSITION' using errcode = 'P0001';
    end if;

    select * into v_q
    from public.questions
    where quiz_id = v_room.quiz_id
    order by position
    limit 1;

    update public.rooms
    set status                 = 'question',
        current_question_index = 0,
        question_started_at    = v_now,
        question_ends_at       = v_now + make_interval(secs => v_q.timer_seconds),
        started_at             = coalesce(started_at, v_now),
        version                = version + 1
    where id = v_room.id
    returning * into v_room;

  elsif p_action = 'next' then
    if v_room.status not in ('reveal', 'leaderboard') then
      raise exception 'INVALID_TRANSITION' using errcode = 'P0001';
    end if;

    v_next := v_room.current_question_index + 1;
    if v_next >= v_total then
      raise exception 'NO_MORE_QUESTIONS' using errcode = 'P0001';
    end if;

    select * into v_q
    from public.questions
    where quiz_id = v_room.quiz_id and position = v_next;

    update public.rooms
    set status                 = 'question',
        current_question_index = v_next,
        question_started_at    = v_now,
        question_ends_at       = v_now + make_interval(secs => v_q.timer_seconds),
        revealed_at            = null,
        version                = version + 1
    where id = v_room.id
    returning * into v_room;

  elsif p_action = 'reveal' then
    if v_room.status <> 'question' then
      raise exception 'INVALID_TRANSITION' using errcode = 'P0001';
    end if;

    update public.rooms
    set status      = 'reveal',
        revealed_at = v_now,
        version     = version + 1
    where id = v_room.id
    returning * into v_room;

  elsif p_action = 'leaderboard' then
    if v_room.status <> 'reveal' then
      raise exception 'INVALID_TRANSITION' using errcode = 'P0001';
    end if;

    update public.rooms
    set status  = 'leaderboard',
        version = version + 1
    where id = v_room.id
    returning * into v_room;

  elsif p_action = 'finish' then
    if v_room.status not in ('reveal', 'leaderboard') then
      raise exception 'INVALID_TRANSITION' using errcode = 'P0001';
    end if;

    update public.rooms
    set status      = 'finished',
        finished_at = v_now,
        version     = version + 1
    where id = v_room.id
    returning * into v_room;

  else
    raise exception 'UNKNOWN_ACTION' using errcode = '22023';
  end if;

  return jsonb_build_object(
    'status',               v_room.status,
    'version',              v_room.version,
    'currentQuestionIndex', v_room.current_question_index,
    'totalQuestions',       v_total,
    'questionEndsAt',       v_room.question_ends_at
  );
end;
$$;

revoke all on function public.advance_room(text, int, text) from public, anon, authenticated;
grant execute on function public.advance_room(text, int, text) to service_role;
```

#### 5.6.8 `reorder_questions` (host only)

```sql
create or replace function public.reorder_questions(
  p_quiz_id     uuid,
  p_ordered_ids uuid[]
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_count int;
begin
  select count(*) into v_count
  from public.questions where quiz_id = p_quiz_id;

  if v_count <> coalesce(array_length(p_ordered_ids, 1), 0) then
    raise exception 'ORDER_LENGTH_MISMATCH' using errcode = '22023';
  end if;

  if (select count(distinct x) from unnest(p_ordered_ids) as x) <> v_count then
    raise exception 'ORDER_DUPLICATE_IDS' using errcode = '22023';
  end if;

  if exists (
    select 1 from unnest(p_ordered_ids) as x
    where not exists (
      select 1 from public.questions q
      where q.id = x and q.quiz_id = p_quiz_id
    )
  ) then
    raise exception 'ORDER_FOREIGN_ID' using errcode = '22023';
  end if;

  update public.questions
  set position = position + 1000
  where quiz_id = p_quiz_id;

  update public.questions q
  set position = u.ord - 1
  from unnest(p_ordered_ids) with ordinality as u(id, ord)
  where q.id = u.id and q.quiz_id = p_quiz_id;

  perform public.assert_contiguous_positions(p_quiz_id);
end;
$$;

revoke all on function public.reorder_questions(uuid, uuid[])
  from public, anon, authenticated;
grant execute on function public.reorder_questions(uuid, uuid[]) to service_role;
```

#### 5.6.9 `purge_expired_rooms`

```sql
create or replace function public.purge_expired_rooms()
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  v_deleted int;
begin
  delete from public.rooms where expires_at < now() - interval '1 hour';
  get diagnostics v_deleted = row_count;
  return v_deleted;
end;
$$;

revoke all on function public.purge_expired_rooms() from public, anon, authenticated;
grant execute on function public.purge_expired_rooms() to service_role;
```

### 5.7 Realtime authorization

Private channels require `config.private = true` on the client and RLS policies on `realtime.messages`. `SELECT` gates what a client may **receive**; `INSERT` gates what it may **send** (Presence and client Broadcast).

```sql
-- ============================================================
-- 9. Realtime channel authorization
-- ============================================================
alter table realtime.messages enable row level security;

-- Hosted projects grant these by default. Run this only if Realtime returns
-- "permission denied for table messages".
grant select, insert on realtime.messages to anon, authenticated;

-- A topic is authorized if it names a live room: 'room:<CODE>'.
create or replace function public.is_room_topic(p_topic text)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.rooms r
    where p_topic = 'room:' || r.code
      and r.expires_at > now()
  );
$$;

grant execute on function public.is_room_topic(text) to anon, authenticated;

-- Receive broadcast + presence on a live room topic.
create policy "room topic read"
  on realtime.messages
  for select
  to anon, authenticated
  using (public.is_room_topic(realtime.topic()));

-- Clients may only write Presence. Game-state Broadcasts come from the
-- server with the secret key, which bypasses RLS.
create policy "room topic presence write"
  on realtime.messages
  for insert
  to anon, authenticated
  with check (
    public.is_room_topic(realtime.topic())
    and realtime.messages.extension = 'presence'
  );
```

> If your Supabase project already has policies on `realtime.messages`, keep them and add these alongside. Verify with `select * from pg_policies where schemaname = 'realtime';`.

### 5.8 Seed: Sportify Kabaddi Championship

`supabase/seed.sql` — idempotent; safe to run repeatedly.

```sql
do $$
declare
  v_quiz_id uuid;
begin
  insert into public.quizzes
    (slug, title, description, category, cover_theme, visibility)
  values (
    'sportify-kabaddi-championship',
    'Sportify Kabaddi Championship',
    'Fifteen questions on court dimensions, raid rules, Pro Kabaddi milestones and the Indian stars who took kabaddi to the world.',
    'kabaddi',
    'court_green',
    'public'
  )
  on conflict (slug) do update set
    title       = excluded.title,
    description = excluded.description,
    category    = excluded.category,
    cover_theme = excluded.cover_theme,
    visibility  = excluded.visibility
  returning id into v_quiz_id;

  delete from public.questions where quiz_id = v_quiz_id;

  insert into public.questions
    (quiz_id, position, prompt, options, correct_index, explanation, timer_seconds, points_multiplier)
  values
    (v_quiz_id, 0,
     'How many players from each team are on the mat during a standard kabaddi match?',
     '["5","6","7","8"]'::jsonb, 2,
     'Seven players per side, with up to five substitutes. A raider must return to their half within 30 seconds.',
     15, 1),

    (v_quiz_id, 1,
     'What is the maximum duration of a single raid?',
     '["20 seconds","25 seconds","30 seconds","45 seconds"]'::jsonb, 2,
     'The raider has 30 seconds to cross the baulk line, touch a defender and get back to their own half.',
     15, 1),

    (v_quiz_id, 2,
     'What are the standard court dimensions for a men''s kabaddi match?',
     '["13 m × 10 m","12 m × 8 m","14 m × 11 m","11 m × 9 m"]'::jsonb, 0,
     'Men play on a 13 m × 10 m court; the women''s court is smaller at 12 m × 8 m.',
     20, 1),

    (v_quiz_id, 3,
     'What are the standard court dimensions for a women''s kabaddi match?',
     '["13 m × 10 m","12 m × 8 m","12 m × 10 m","10 m × 8 m"]'::jsonb, 1,
     'The women''s court measures 12 m × 8 m, with a 3 m baulk line instead of the men''s 3.75 m.',
     20, 1),

    (v_quiz_id, 4,
     'In the men''s game, how far is the baulk line from the midline?',
     '["2.75 m","3.00 m","3.75 m","4.50 m"]'::jsonb, 2,
     'The baulk line is 3.75 m from the midline for men and 3 m for women. A raider must cross it for the raid to count.',
     20, 2),

    (v_quiz_id, 5,
     'The bonus line lies how far beyond the baulk line?',
     '["0.5 m","1 m","1.5 m","2 m"]'::jsonb, 1,
     'A bonus point needs the raider to cross the bonus line with at least six defenders on the mat and the trailing foot in the air.',
     25, 2),

    (v_quiz_id, 6,
     'How many points is a super tackle worth?',
     '["1 point","2 points","3 points","4 points"]'::jsonb, 1,
     'When a team with three or fewer defenders stops a raid, it earns a super tackle — 2 points.',
     20, 1),

    (v_quiz_id, 7,
     'How many points are awarded for an all-out?',
     '["1 point","2 points","3 points","5 points"]'::jsonb, 1,
     'An all-out is worth 2 points, and the team that was cleared revives all seven players.',
     15, 1),

    (v_quiz_id, 8,
     'In kabaddi, "Lona" is another name for which event?',
     '["A super raid","An all-out","A do-or-die raid","A bonus point"]'::jsonb, 1,
     'Lona is the traditional term for an all-out — putting every opposing player out in one sequence.',
     20, 2),

    (v_quiz_id, 9,
     'In which year did kabaddi debut as a medal sport at the Asian Games?',
     '["1982","1986","1990","1994"]'::jsonb, 2,
     'Kabaddi became a medal event at the 1990 Beijing Asian Games, where India won the men''s gold.',
     20, 2),

    (v_quiz_id, 10,
     'Which Indian captain, nicknamed "Captain Cool", led the national team to multiple international titles?',
     '["Anup Kumar","Pardeep Narwal","Ajay Thakur","Rakesh Kumar"]'::jsonb, 0,
     'Anup Kumar captained India to gold at the 2014 Asian Games and to the 2016 Kabaddi World Cup title.',
     25, 2),

    (v_quiz_id, 11,
     'Which city hosted the 2016 Kabaddi World Cup?',
     '["Mumbai","Ahmedabad","Jaipur","Hyderabad"]'::jsonb, 1,
     'The 2016 Kabaddi World Cup was played at the TransStadia Arena in Ahmedabad, where India beat Iran in the final.',
     25, 2),

    (v_quiz_id, 12,
     'Which team won the inaugural Pro Kabaddi League title in 2014?',
     '["Patna Pirates","U Mumba","Jaipur Pink Panthers","Bengaluru Bulls"]'::jsonb, 2,
     'Jaipur Pink Panthers, owned by Abhishek Bachchan, beat U Mumba in the 2014 final.',
     20, 1),

    (v_quiz_id, 13,
     'Which franchise has won the most Pro Kabaddi League titles?',
     '["U Mumba","Patna Pirates","Bengaluru Bulls","Dabang Delhi"]'::jsonb, 1,
     'Patna Pirates hold the record with three titles, all won between 2016 and 2017.',
     20, 2),

    (v_quiz_id, 14,
     'Smita Kumari was part of India''s gold-medal women''s kabaddi team at which Asian Games?',
     '["2006 Doha","2010 Guangzhou","2014 Incheon","2018 Jakarta"]'::jsonb, 1,
     'Women''s kabaddi debuted at the 2010 Guangzhou Asian Games, where India took gold; Smita Kumari was in that squad.',
     25, 2);
end;
$$;
```

**Seed verification**

```sql
select q.title, count(*) as questions
from public.quizzes q
join public.questions qq on qq.quiz_id = q.id
where q.slug = 'sportify-kabaddi-championship'
group by q.title;
-- expect: Sportify Kabaddi Championship | 15
```

---

## 6. Realtime contract

### 6.1 Channel

| Property | Value |
|---|---|
| Topic | `room:{CODE}` (6 digits), e.g. `room:482913` |
| Privacy | `private: true` — requires the anon/publishable key and passes `realtime.messages` RLS |
| Created by | Host dashboard on mount; players on join |
| Closed by | `supabase.removeChannel()` on unmount, room finish, or 6 h expiry |

```ts
// src/lib/supabase/realtime.ts
export const roomTopic = (code: string) => `room:${code.trim()}`;

export function createRoomChannel(code: string) {
  return supabase.channel(roomTopic(code), {
    config: {
      private: true,
      presence: { key: undefined }, // supabase-js generates a UUID per client
      broadcast: { self: false, ack: false },
    },
  });
}
```

`self: false` is important: the host must not re-render from its own broadcast; it already has the authoritative result from the Server Action.

### 6.2 Division of responsibility

| Concern | Mechanism | Why |
|---|---|---|
| Game state (question, reveal, leaderboard, finish) | **Server → Broadcast** via `httpSend` | Host cannot be trusted to emit state the DB does not agree with; broadcast happens only after commit |
| Lobby roster | **Presence** | Ephemeral, self-healing on disconnect |
| Answers | **RPC `submit_answer`** | Must be scored server-side; never broadcast from a client |
| Reconnect / missed events | **`get_room_snapshot`** RPC | Broadcast is fire-and-forget |
| Host's own view | Server Action return value | Avoids round-trip through Realtime |

**Players never broadcast game events.** The `realtime.messages` INSERT policy allows `extension = 'presence'` only.

### 6.3 Presence

Players track:

```ts
{
  participantId: string;   // uuid from join_room
  name: string;            // display name
  joinedAt: string;        // ISO
  role: "player";
}
```

Host tracks:

```ts
{ role: "host"; joinedAt: string; }
```

Lobby rendering rules:

- Roster is derived from `channel.presenceState()` on `sync`, `join`, and `leave`.
- De-duplicate by `participantId`; a reconnect produces a new presence key but the same participant id.
- Sort by `joinedAt` ascending, then name.
- Cap the rendered roster at 50 with a "+N more" chip; the header shows the true count.
- A player who drops keeps their score and answers. They are removed from the roster only after `leave`; a rejoin with the stored token restores them.

### 6.4 Broadcast events

All payloads include `version` (the `rooms.version` after the transition). Clients ignore any payload whose `version` is **less than or equal to** the last applied version.

#### `QUESTION_STARTED`

```ts
{
  version: number;
  question: {
    id: string;
    position: number;
    prompt: string;
    imageUrl: string | null;
    options: [string, string, string, string];
    timerSeconds: number;
    pointsMultiplier: 1 | 2;
    startedAt: string;   // ISO
    endsAt: string;      // ISO
  };
  questionNumber: number;   // 1-based, for display
  totalQuestions: number;
  participantCount: number;
}
```

No `correctIndex`, no `explanation`. This is enforced upstream by `get_room_snapshot`.

#### `REVEAL`

```ts
{
  version: number;
  questionId: string;
  questionNumber: number;
  totalQuestions: number;
  correctIndex: 0 | 1 | 2 | 3;
  explanation: string;
  breakdown: [number, number, number, number]; // answers per option
  answeredCount: number;
  participantCount: number;
  leaderboard: LeaderboardEntry[];              // top 5
}
```

#### `LEADERBOARD`

```ts
{
  version: number;
  questionNumber: number;
  totalQuestions: number;
  leaderboard: LeaderboardEntry[];  // top 5
  isLastQuestion: boolean;
}
```

#### `FINISHED`

```ts
{
  version: number;
  podium: LeaderboardEntry[];  // top 3
  leaderboard: LeaderboardEntry[]; // top 10
  totalQuestions: number;
  participantCount: number;
}
```

#### `ROOM_CLOSED`

```ts
{ reason: "expired" | "closed_by_host" }
```

`LeaderboardEntry` is defined in §9.

### 6.5 Server-side send

The secret key is used, so RLS is bypassed and the message is delivered to a private channel.

```ts
// src/lib/supabase/realtime.ts  (server-only)
import { createAdminClient } from "./admin";
import { roomTopic } from "./realtime-shared";

export async function broadcastRoomEvent(
  code: string,
  event: string,
  payload: unknown,
) {
  const admin = createAdminClient();
  const channel = admin.channel(roomTopic(code), { config: { private: true } });
  await channel.httpSend({ type: "broadcast", event, payload });
}
```

`channel.httpSend()` performs a REST call and does not open or hold a WebSocket. If the installed supabase-js version lacks `httpSend`, call the endpoint directly:

```http
POST {SUPABASE_URL}/realtime/v1/api/broadcast
Authorization: Bearer {SUPABASE_SECRET_KEY}
Content-Type: application/json

{
  "messages": [
    {
      "topic": "room:482913",
      "event": "QUESTION_STARTED",
      "payload": { "...": "..." },
      "private": true
    }
  ]
}
```

### 6.6 Client subscription lifecycle

```ts
// src/hooks/use-room-channel.ts (shape, not final code)
useEffect(() => {
  const channel = createRoomChannel(code)
    .on("presence", { event: "sync" }, renderRoster)
    .on("broadcast", { event: "QUESTION_STARTED" }, onQuestion)
    .on("broadcast", { event: "REVEAL" }, onReveal)
    .on("broadcast", { event: "LEADERBOARD" }, onLeaderboard)
    .on("broadcast", { event: "FINISHED" }, onFinished)
    .subscribe(async (status) => {
      if (status === "SUBSCRIBED") {
        setConnected(true);
        if (role === "player") await channel.track(presencePayload);
        await resync(); // get_room_snapshot
      } else {
        setConnected(false);
      }
    });

  return () => { void supabase.removeChannel(channel); };
}, [code, role]);
```

### 6.7 Fallback and recovery

| Situation | Behaviour |
|---|---|
| Channel not `SUBSCRIBED` | Poll `get_room_snapshot` every 4 s while the tab is visible |
| Tab becomes visible after being hidden | Immediate `get_room_snapshot`, then resume polling only if disconnected |
| Version gap detected (`payload.version > lastVersion + 1`) | Call `get_room_snapshot` and replace local state |
| Player reloads mid-question | `join_room(code, name, token)` reconnects; snapshot returns the live question and `endsAt`; the countdown resumes from the server timestamp |
| Host reloads | `/host/[roomCode]` server-renders from the DB; the dashboard re-subscribes and resumes at the current phase |
| Broadcast lost entirely | Polling converges within 4 s; no state is only-in-broadcast |
| Clock skew | `use-server-clock` measures offset from the snapshot's `Date` header / `startedAt` and corrects the countdown once |

**No server-side auto-advance.** When `endsAt` passes, players see "Time's up — waiting for the host." Only the host's `reveal` moves the room forward. This avoids a cron/worker dependency and keeps the presenter in control during a live meeting.

---

## 7. Room state machine

### 7.1 States

| State | Meaning | Player sees | Host sees |
|---|---|---|---|
| `lobby` | Room open, accepting joins | Roster, quiz title, "Waiting for host" | Code, invite, roster, **Start quiz** |
| `question` | One question live, timer running | Prompt, options, countdown | Prompt, answered counter, option tally, **Force reveal** |
| `reveal` | Answer and explanation shown | Correct option, own result, breakdown, rank | Breakdown, correct answer, **Show leaderboard** / **Next question** |
| `leaderboard` | Standings shown | Top 5, own rank | Top 5, **Next question** / **Finish** |
| `finished` | Terminal | Final podium, own placement | Podium, **Close room** |

### 7.2 Transitions

| # | From | Action | To | Guard | Side effects |
|---|---|---|---|---|---|
| T1 | `lobby` | `start` | `question` | quiz has ≥ 1 question | `index = 0`, `started_at`, `question_started_at`, `question_ends_at`, `version + 1` |
| T2 | `question` | `reveal` | `reveal` | — | `revealed_at`, `version + 1` |
| T3 | `reveal` | `leaderboard` | `leaderboard` | — | `version + 1` |
| T4 | `reveal` | `next` | `question` | `index + 1 < total` | new index/timestamps, `revealed_at = null`, `version + 1` |
| T5 | `leaderboard` | `next` | `question` | `index + 1 < total` | same as T4 |
| T6 | `reveal` / `leaderboard` | `finish` | `finished` | — | `finished_at`, `version + 1` |
| T7 | any | *(none)* | — | `finished` is terminal | — |

```
        start              reveal            leaderboard
lobby ─────────► question ─────────► reveal ────────────► leaderboard
                    ▲                   │                      │
                    │      next         │        next          │
                    └───────────────────┴──────────────────────┘
                                        │
                                        │ finish (from reveal or leaderboard)
                                        ▼
                                     finished
```

### 7.3 Rules

1. **Version lock.** The host sends the version it last rendered. A mismatch raises `STALE_VERSION` and the action returns a non-fatal error; the dashboard refetches. This makes double-clicks and two open tabs safe.
2. **No skipping.** `next` is rejected from `question`; the host must reveal first. This guarantees every question produces a reveal moment.
3. **No early finish.** `finish` is rejected from `question` and `lobby`.
4. **Last question.** After question 15, `next` raises `NO_MORE_QUESTIONS`; the host's primary button becomes **Show final podium** (`finish`).
5. **Force reveal** is just `reveal` from `question`; it does not require the timer to have expired.
6. **Broadcast after commit.** The Server Action calls the RPC, then reads the snapshot, then broadcasts. If the broadcast fails, the DB is still correct and polling converges.
7. **Idempotency.** Re-sending the same action with the same version after a successful commit returns `STALE_VERSION`, which the UI treats as "already applied" and refreshes rather than showing an error.

### 7.4 Transition error codes

| Code | HTTP-ish meaning | UI response |
|---|---|---|
| `STALE_VERSION` | 409 | Silent refresh |
| `INVALID_TRANSITION` | 409 | Toast: "That action isn't available right now." |
| `NO_MORE_QUESTIONS` | 409 | Swap primary button to **Show final podium** |
| `ROOM_EXPIRED` | 410 | Full-screen "This room has closed." |
| `ROOM_NOT_FOUND` | 404 | Redirect to `/host` |

---

## 8. Scoring

### 8.1 Formula

For a correct answer:

```
elapsed     = clamp(now - question_started_at, 0, timer_seconds * 1000)   // ms
speedFactor = clamp(1 - 0.75 * (elapsed / (timer_seconds * 1000)), 0.25, 1)
basePoints  = round(1000 * speedFactor) * points_multiplier
streakBonus = min(500, max(0, (newStreak - 1) * 100))
total       = basePoints + streakBonus
```

Incorrect or no answer: `0` points, `streak = 0`.

### 8.2 Speed curve

| Answer at | % of timer | `speedFactor` | Base (1x) | Base (2x) |
|---|---|---|---|---|
| 0 s | 0% | 1.000 | 1000 | 2000 |
| 2 s | 10% | 0.925 | 925 | 1850 |
| 5 s | 25% | 0.8125 | 813 | 1626 |
| 10 s | 50% | 0.625 | 625 | 1250 |
| 15 s | 75% | 0.4375 | 438 | 876 |
| 20 s | 100% | 0.250 | 250 | 500 |

A player who answers instantly always beats a player who answers at the buzzer, but a late correct answer still beats a wrong one.

### 8.3 Streak bonus

| Consecutive correct answers | Bonus |
|---|---|
| 1st | 0 |
| 2nd | +100 |
| 3rd | +200 |
| 4th | +300 |
| 5th | +400 |
| 6th and beyond | +500 (cap) |

The streak is per room and per participant. It resets on any incorrect answer or timeout. `best_streak` is retained for the final summary.

### 8.4 Bounds

| Case | Points |
|---|---|
| Minimum correct (last millisecond, 1x) | 250 |
| Maximum single question (instant, 2x, 6+ streak) | 2500 |
| Maximum across 15 questions | 37,500 (theoretical) |

### 8.5 Tie-breaking

Order by, in sequence:

1. `score` DESC
2. `total_response_ms` ASC — faster cumulative answering wins
3. `joined_at` ASC — earlier joiner wins

Rank is computed with the same ordering in `get_room_snapshot` and the leaderboard query, so host and player always agree.

### 8.6 Client-side display only

`src/lib/scoring.ts` mirrors the formula so the player can see a live "potential points" preview as the bar drains. **It is never authoritative.** The number that counts is the one returned by `submit_answer`.

```ts
export function previewPoints(
  elapsedMs: number,
  timerSeconds: number,
  multiplier: 1 | 2,
  streak: number,
): { base: number; bonus: number; total: number } {
  const limit = timerSeconds * 1000;
  const ratio = Math.min(1, Math.max(0, elapsedMs / limit));
  const factor = Math.min(1, Math.max(0.25, 1 - 0.75 * ratio));
  const base = Math.round(1000 * factor) * multiplier;
  const bonus = Math.min(500, Math.max(0, (streak + 1 - 1) * 100));
  return { base, bonus, total: base + bonus };
}
```

---

## 9. Shared TypeScript types

`src/lib/types.ts` — imported by server and client code. Database row types come from `src/lib/database.types.ts` (generated); these are the app-facing shapes.

```ts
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

export type RealtimeEvent =
  | { event: "QUESTION_STARTED"; payload: QuestionStartedPayload }
  | { event: "REVEAL"; payload: RevealPayload }
  | { event: "LEADERBOARD"; payload: LeaderboardPayload }
  | { event: "FINISHED"; payload: FinishedPayload }
  | { event: "ROOM_CLOSED"; payload: RoomClosedPayload };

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
```

---

## 10. Server Actions

All actions live in `src/actions/*.ts`, start with `"use server"`, validate with Zod, and return `ActionResult<T>`.

### 10.1 Common helpers

```ts
// src/actions/_helpers.ts
import { getHostIdentity } from "@/lib/auth";

export async function requireHost(): Promise<void> {
  const host = await getHostIdentity();
  if (!host) {
    throw new ActionFailure("UNAUTHORIZED", "Host session expired.");
  }
}

export function ok<T>(data: T): ActionResult<T> {
  return { ok: true, data };
}

export function fail(code: ActionErrorCode, error: string): ActionResult<never> {
  return { ok: false, code, error };
}
```

Every action body is wrapped:

```ts
try {
  // validate → authorize → mutate → revalidate → return ok(...)
} catch (err) {
  if (err instanceof ActionFailure) return fail(err.code, err.message);
  console.error(err);
  return fail("UNKNOWN", "Something went wrong. Please try again.");
}
```

Postgres error codes raised by the RPCs (`ROOM_NOT_FOUND`, `NAME_TAKEN`, `STALE_VERSION`, …) are mapped to `ActionErrorCode` by a `mapPgError()` helper.

### 10.2 `src/actions/auth.ts`

```ts
"use server";

/** Sign the Supabase host session out and clear its cookies. */
export async function hostSignOut(): Promise<void>;
```

Behaviour:

- Sign-in itself is Google OAuth: the client calls `supabase.auth.signInWithOAuth({ provider: "google" })` from `/host/login` and Google returns to `/auth/callback?code=…`.
- `/auth/callback` exchanges the code (`exchangeCodeForSession`) and only lets a host through when `isAllowedHostEmail(user.email)` matches `ALLOWED_HOST_DOMAINS`; otherwise the session is signed out immediately and the browser is sent to `/host/login?error=unauthorized_domain`.
- No `queryParams.hd` is sent to Google, so every subdomain of an allowed domain can sign in; the allow-list is enforced on our side.
- `next` is accepted only if it starts with `/` and not `//` (open-redirect guard); default `/host`.

### 10.3 `src/actions/quizzes.ts`

```ts
"use server";

export async function createQuiz(
  input: QuizInput,
): Promise<ActionResult<{ quizId: string; slug: string }>>;

export async function updateQuiz(
  quizId: string,
  input: QuizInput,
): Promise<ActionResult<{ slug: string }>>;

export async function setQuizVisibility(
  quizId: string,
  visibility: QuizVisibility,
): Promise<ActionResult<{ visibility: QuizVisibility }>>;

export async function deleteQuiz(quizId: string): Promise<ActionResult>;

export async function duplicateQuiz(
  quizId: string,
): Promise<ActionResult<{ quizId: string }>>;

export async function upsertQuestion(
  quizId: string,
  input: QuestionInput,
  questionId?: string,
): Promise<ActionResult<{ questionId: string }>>;

export async function deleteQuestion(
  questionId: string,
): Promise<ActionResult>;

export async function reorderQuestions(
  quizId: string,
  orderedIds: string[],
): Promise<ActionResult>;

export async function importQuestions(
  quizId: string,
  json: string,
  mode: "append" | "replace",
): Promise<ActionResult<{ imported: number }>>;
```

Rules:

| Action | Rules |
|---|---|
| `createQuiz` | Slug generated from title (`slugify`) with `-2`, `-3` suffix on collision. New quizzes start as `draft`. Max 200 quizzes. |
| `updateQuiz` | Title change does **not** change the slug once published (protects SEO). |
| `setQuizVisibility` | `public` requires ≥ 1 question; sets `published_at` via trigger. |
| `deleteQuiz` | Refused with `ROOM_ACTIVE` if a non-expired room references it; otherwise cascades questions and rooms. |
| `upsertQuestion` | `position` auto-assigned to `max + 1` when inserting. Max 100 questions. |
| `reorderQuestions` | Calls `reorder_questions()`; array must be a permutation of the quiz's ids. |
| `importQuestions` | Parses with `z.array(importedQuestionSchema).max(100)`. `replace` deletes existing questions in the same transaction. Returns a per-row error report on partial failure (all-or-nothing). |

`revalidatePath("/quizzes")`, `revalidatePath(\`/quizzes/${slug}\`)`, and `revalidatePath("/")` run after any change to a public quiz.

### 10.4 `src/actions/rooms.ts`

```ts
"use server";

export async function createRoom(
  quizId: string,
): Promise<ActionResult<{ code: string }>>;

export async function startQuiz(
  code: string,
  version: number,
): Promise<ActionResult<RoomSnapshot>>;

export async function nextQuestion(
  code: string,
  version: number,
): Promise<ActionResult<RoomSnapshot>>;

export async function forceReveal(
  code: string,
  version: number,
): Promise<ActionResult<RoomSnapshot>>;

export async function showLeaderboard(
  code: string,
  version: number,
): Promise<ActionResult<RoomSnapshot>>;

export async function finishQuiz(
  code: string,
  version: number,
): Promise<ActionResult<RoomSnapshot>>;

export async function closeRoom(
  code: string,
): Promise<ActionResult>;

export async function getHostRoom(
  code: string,
): Promise<ActionResult<{
  snapshot: RoomSnapshot;
  quiz: Quiz;
  questions: Question[];
}>>;

export async function getAnswerBreakdown(
  code: string,
  questionId: string,
): Promise<ActionResult<{
  counts: [number, number, number, number];
  correctIndex: 0 | 1 | 2 | 3;
  answered: number;
  participants: number;
}>>;
```

Every transition follows the same shape:

```ts
await requireHost();

const parsed = transitionSchema.parse({ code, version });
const { data: state, error } = await admin.rpc("advance_room", {
  p_code: parsed.code,
  p_expected_version: parsed.version,
  p_action: "reveal",
});
if (error) return fail(mapPgError(error), error.message);

const snapshot = await fetchSnapshot(parsed.code); // get_room_snapshot
await broadcastRoomEvent(parsed.code, "REVEAL", buildRevealPayload(snapshot));
revalidatePath(`/host/${parsed.code}`);

return ok(snapshot);
```

Broadcast mapping:

| Action | Event | Payload builder |
|---|---|---|
| `startQuiz` | `QUESTION_STARTED` | `buildQuestionStarted(snapshot)` |
| `nextQuestion` | `QUESTION_STARTED` | `buildQuestionStarted(snapshot)` |
| `forceReveal` | `REVEAL` | `buildReveal(snapshot)` |
| `showLeaderboard` | `LEADERBOARD` | `buildLeaderboard(snapshot)` |
| `finishQuiz` | `FINISHED` | `buildFinished(snapshot)` |
| `closeRoom` | `ROOM_CLOSED` | `{ reason: "closed_by_host" }` |

`createRoom`:

```ts
await requireHost();
const { data, error } = await admin.rpc("create_room", { p_quiz_id: quizId });
if (error) return fail(mapPgError(error), error.message);
redirect(`/host/${data.code}`);
```

`getAnswerBreakdown` is the host's live counter. The dashboard calls it every 2 s while `status = 'question'` (paused when the tab is hidden), then once more after reveal. During the question it renders only `answered`; the per-option `counts` are rendered at reveal, so the host cannot accidentally leak the distribution on a shared screen.

`getHostRoom` is used by the `/host/[roomCode]` Server Component; it uses the admin client to read the quiz and all questions (including answers), because the host UI needs the full question set for the preview rail.

`closeRoom` is idempotent. It broadcasts `ROOM_CLOSED` **first**, then sets `expires_at = now()` with the admin client. The order matters: the Realtime read policy requires `expires_at > now()`, so expiring first could drop the final message.

### 10.5 `src/actions/play.ts`

```ts
"use server";

export async function joinRoom(input: {
  code: string;
  displayName: string;
  sessionToken?: string | null;
}): Promise<ActionResult<JoinRoomResult>>;

export async function getSnapshot(input: {
  code: string;
  sessionToken?: string | null;
}): Promise<ActionResult<RoomSnapshot>>;

export async function leaveRoom(input: {
  code: string;
  sessionToken: string;
}): Promise<ActionResult>;
```

`joinRoom` requires an approved-domain session: the player's auth user id is read from the **server-side Supabase session** (never from client input) and passed as `p_user_id`, so one user maps to one participant row per room. It then calls the `join_room` RPC with the **publishable** key (no secret needed) and maps errors:

| Postgres | `ActionErrorCode` | Player copy |
|---|---|---|
| `ROOM_NOT_FOUND` | `ROOM_NOT_FOUND` | "We couldn't find that room. Check the code." |
| `ROOM_EXPIRED` | `ROOM_EXPIRED` | "This room has closed." |
| `ROOM_ALREADY_STARTED` | `ROOM_ALREADY_STARTED` | "This quiz has already started." |
| `NAME_TAKEN` | `NAME_TAKEN` | "That name is taken. Try another." |
| `ROOM_FULL` | `ROOM_FULL` | "This room is full." |
| `INVALID_NAME` | `VALIDATION` | "Use 1–24 characters." |
| no session / disallowed domain | `UNAUTHORIZED` | "Sign in with an approved account to join a room." |

### 10.6 `src/actions/answers.ts`

```ts
"use server";

export async function submitAnswer(input: {
  code: string;
  sessionToken: string;
  questionId: string;
  selectedIndex: 0 | 1 | 2 | 3;
}): Promise<ActionResult<SubmitAnswerResult>>;
```

- Calls `submit_answer` with the publishable key.
- Client optimistically locks the chosen option; on failure it unlocks and shows the mapped message.
- `ALREADY_ANSWERED` is treated as success by refetching the snapshot (handles double-tap and retries).
- Never returns `correctIndex`; the player learns the answer at `REVEAL`.

### 10.7 `revalidatePath` summary

| Mutation | Paths |
|---|---|
| Quiz create/update/visibility/delete | `/`, `/quizzes`, `/quizzes/[slug]` |
| Question create/update/delete/reorder/import | `/quizzes/[slug]` |
| Room create/advance/finish | `/host/[roomCode]`, `/host` |

---

## 11. Routes and UI

### 11.1 Global shell

`src/app/layout.tsx`:

- Loads `Bricolage Grotesque` and `Inter` via `next/font/google` with `display: "swap"`.
- Sets `metadataBase: new URL(env.NEXT_PUBLIC_SITE_URL)`.
- Default metadata: title template `"%s · Sportify Arena"`, description, `openGraph`, `twitter: { card: "summary_large_image" }`.
- Renders `<Toaster />` and a skip-link.
- `viewport`: `width=device-width, initial-scale=1, viewport-fit=cover`, `themeColor: "#07120d"`.

### 11.2 `/` — home

| Section | Content |
|---|---|
| Hero | Headline "The arena is live." Subcopy about zero-install quizzes. Primary CTA **Browse quizzes**, secondary **Host a quiz**. Animated court-line background (CSS) over a deep-void WebGL energy field (`TesseractHero` — four additive glow layers: hypersphere dust shell, curved edge ribbons + particle beads, vertex flares, bloom). Client-only canvas, paused when the hero scrolls out of view; rotation/breathing/twinkle calm down under `prefers-reduced-motion`. |
| Live strip | If any room is active for a public quiz: "A room is open · Join with code XXXX". Server-rendered, 30 s revalidate. |
| Featured quizzes | Up to 6 public quizzes, newest first, `QuizCard` grid. |
| Categories | Five chips with counts: Kabaddi, Cricket, Football, Athletics, Fun Trivia. Links to `/quizzes?category=…`. |
| How it works | Three steps: pick a quiz → share the code → play live. |
| Footer | Sportify mark, links, "Built for live sport." |

Motion: hero copy fades up 12 px over 400 ms; cards stagger 60 ms. All motion respects `prefers-reduced-motion`.

### 11.3 `/quizzes`

- Server Component; reads `searchParams.category` (async).
- Validates against the enum; unknown category → 404 via `notFound()`.
- Header: "All quizzes" + result count.
- `CategoryFilter`: horizontal scroll chips on mobile, inline row on desktop. Each chip is a `<Link>` preserving other params. Active chip uses `aria-current="page"`.
- Grid: 1 col < 640 px, 2 cols < 1024 px, 3 cols ≥ 1024 px.
- Empty state: "No quizzes in this category yet." + link to `/quizzes`.
- `generateMetadata` reflects the active category.

### 11.4 `/quizzes/[slug]`

- `generateStaticParams` returns all public slugs; `revalidate = 3600`.
- `notFound()` for drafts and unknown slugs. `unlisted` is reachable by direct URL but `robots: noindex`.
- Hero: cover theme gradient, category badge, title, description, question count, estimated duration (`sum(timer)/60`, rounded up).
- **Start a room** button → if a host session is present, calls `createRoom`; otherwise routes to `/host/login?next=/quizzes/[slug]`.
- Preview: first 3 prompts with options blurred and a "Play to reveal" overlay. No answers in the HTML.
- JSON-LD: `Quiz` + `BreadcrumbList` (§12.4).
- Related quizzes: same category, up to 3.

### 11.5 `/play`

- Minimal centered card: 6-digit code input (`inputMode="numeric"`, `pattern="[0-9]*"`, `autoComplete="off"`, `maxLength=6`, auto-advance focus).
- Validates the code locally, then routes to `/play/[code]`.
- "Scan the QR on the host screen" hint (the host dashboard renders a QR of the join URL).
- Requires a signed-in Supabase user from an approved domain (proxy + page guard); otherwise 307 → `/host/login?next=/play`.

### 11.6 `/play/[roomCode]`

Server shell guards the session first (an approved-domain Google account is required, so a shared `/play/123456` link lands on the sign-in screen and comes straight back), then fetches `get_room_public`; `notFound()` if missing. `robots: noindex`.

Client state machine (`use-player-session` + `use-room-channel`):

| Phase | UI |
|---|---|
| **Join** | Quiz title, "You're joining", name input (24 max, autofocus, `enterKeyHint="go"`), **Let's play**. The name is prefilled from the signed-in Google profile (`user_metadata.full_name`, else the email prefix) and stays editable. The signed-in account is shown under the title. If `localStorage["sportify:session:{CODE}"]` exists, auto-reconnect silently. |
| **Lobby** | "You're in, {name}", animated pulse, player count, "Waiting for the host to start". Shows the quiz title and category. |
| **Question** | Full prompt (up to 300 chars, `text-balance`), optional image (`next/image`, max-h 40vh, `object-contain`), 4 options. 1 column on mobile, 2×2 from `md`. Each option is a large tap target (min 56 px), letter badge A–D. Countdown bar across the top, colour shifts lime → saffron → coral under 5 s. Timer text in seconds. |
| **Answered** | Chosen option stays highlighted; others dim. **Instant feedback**: a "Correct! +813" chip or a "Not this time" chip, plus the live rank ("You're 4th"). The correct option is *not* highlighted until reveal, so a wrong player still doesn't learn the answer. |
| **Reveal** | Correct option turns lime with a check; the player's wrong choice turns coral with an X; explanation card; "+{points} · {streak} streak"; breakdown bars per option; own rank. |
| **Leaderboard** | Top 5 with rank medals, own row pinned if outside top 5. |
| **Finished** | Podium for top 3, own placement card, "Play again" → `/play`. |

Answer submission:

1. Tap → optimistic lock, `submitAnswer()`.
2. Success → show instant feedback ("Correct! +813" or "Not this time"), update score and rank, fire `correct.mp3` immediately.
3. `ALREADY_ANSWERED` → refetch snapshot.
4. `TOO_LATE` → lock all options, show "Time's up".

Accessibility:

- Options are `role="radiogroup"` with `role="radio"` buttons, `aria-checked`.
- Countdown uses `aria-live="off"`; a separate visually-hidden `aria-live="polite"` announces "10 seconds left" once.
- Colour is never the only signal: check/X icons plus text.
- Focus moves to the question heading on phase change.

### 11.7 `/host/login`

- Centered card, **Sign in with Google** button (`supabase.auth.signInWithOAuth`, `redirectTo` → `/auth/callback`), `robots: noindex`.
- Error banners for `?error=unauthorized_domain` (signed in, but the email domain is not in `ALLOWED_HOST_DOMAINS`) and `?error=auth_failed` (code exchange failed / no code returned).
- On success Google returns to `/auth/callback`, which routes the host to `next ?? "/host"`.

### 11.8 `/host`

- Lists quizzes (draft/unlisted/public badges) with **Edit**, **Create room**, **View public page**.
- Lists active rooms with code, quiz, status, player count, **Open dashboard**.
- Primary CTA **New quiz** → `/create`.

### 11.9 `/host/[roomCode]`

Two-column on ≥ 1024 px; stacked on mobile. `robots: noindex`.

| Area | Contents |
|---|---|
| Header | Quiz title, room code in a large monospace chip, status pill, connection dot |
| Invite card | **Copy invite** button. Payload: `🎯 Sportify Arena — {quiz title}\nJoin: {siteUrl}/play/{code}\nCode: {code}` plus `NEXT_PUBLIC_MEET_URL` on its own line when set. Also a QR code of the join URL. |
| Roster | Presence list with initials avatars, live count, "joined" animation. Empty state: "Waiting for players — share the invite." |
| Controls | Phase-dependent primary button: **Start quiz** → **Force reveal** → **Show leaderboard** → **Next question** / **Show final podium**. Secondary: **Close room**. All buttons disable while a transition is in flight and carry the current `version`. |
| Question panel | Current prompt, options with live counts after reveal, correct answer badge, explanation, timer remaining, "answered X of Y" progress (refreshed every 2 s during the question). |
| Leaderboard | Top 5 always visible once reveal begins; highlight the biggest mover. |
| Podium | Final screen: 1st/2nd/3rd cards, confetti (CSS only, reduced-motion safe), **Close room**. |

Host never needs to reload: the Server Action returns the new snapshot and the component swaps phase locally; the broadcast keeps players in sync.

### 11.10 `/create` and `/edit/[quizId]`

Single-page builder, host-only.

| Block | Fields |
|---|---|
| Quiz details | Title (3–120), description (≤ 500), category select, cover theme picker (6 swatches), visibility segmented control |
| Questions | Ordered list. Each row: drag handle, position, prompt excerpt, timer, multiplier, correct answer badge, edit/delete. Collapsed by default. |
| Question editor | Prompt (≤ 300), image URL (https only), 4 option inputs, correct-answer radio, explanation (≤ 600), timer slider 10–60, multiplier toggle 1x/2x, **Save question** |
| Import | Textarea or file drop for JSON, mode `append`/`replace`, live validation preview, **Import** |
| Sticky footer | **Save**, **Preview**, **Create room** (disabled until ≥ 1 question and saved) |

Reordering uses `@dnd-kit/core` + `@dnd-kit/sortable` on desktop and up/down buttons on mobile (drag is unreliable on touch). On drop, optimistic order updates, then `reorderQuestions()`; failure restores the previous order.

Unsaved-changes guard: `beforeunload` listener plus an in-app confirm dialog.

Bulk JSON format:

```json
[
  {
    "prompt": "How many players are on the mat per team?",
    "options": ["5", "6", "7", "8"],
    "correctIndex": 2,
    "explanation": "Seven players per side.",
    "timerSeconds": 20,
    "pointsMultiplier": 1
  }
]
```

### 11.11 Responsive and motion rules

| Breakpoint | Layout |
|---|---|
| `< 640px` | Single column, 16 px gutters, sticky bottom action bar in play/host |
| `640–1023px` | Two-column quiz grid, host single column with sticky header |
| `≥ 1024px` | Three-column quiz grid, host 2-column (controls left, roster right) |

Motion (Framer Motion):

- Phase transitions: `AnimatePresence mode="wait"`, 180 ms fade + 8 px rise.
- Option select: 120 ms scale to 0.98 and back.
- Correct reveal: 300 ms spring on the lime fill; wrong: 200 ms shake (disabled under reduced motion).
- Leaderboard rows: `layout` animation, 250 ms.
- Podium: staggered 120 ms rise.

All variants are wrapped by `useReducedMotion()`; when true, durations collapse to 0.

---

## 12. SEO

### 12.1 Indexing matrix

| Path | Indexable | `robots` meta | In sitemap | Canonical |
|---|---|---|---|---|
| `/` | Yes | `index, follow` | Yes | `{site}/` |
| `/quizzes` | Yes | `index, follow` | Yes | `{site}/quizzes` |
| `/quizzes?category=kabaddi` | Yes | `index, follow` | No (canonical to `/quizzes`) | `{site}/quizzes` |
| `/quizzes/[slug]` (public) | Yes | `index, follow` | Yes | `{site}/quizzes/[slug]` |
| `/quizzes/[slug]` (unlisted) | No | `noindex, follow` | No | self |
| `/play`, `/play/[code]` | No | `noindex, nofollow` | No | — |
| `/host`, `/host/login`, `/host/[code]` | No | `noindex, nofollow` | No | — |
| `/create`, `/edit/[id]` | No | `noindex, nofollow` | No | — |
| `/api/*` | No | — | No | — |

`src/app/(host)/layout.tsx` and `src/app/(play)/layout.tsx` each export:

```ts
export const metadata: Metadata = {
  robots: { index: false, follow: false, nocache: true },
};
```

### 12.2 `src/app/sitemap.ts`

```ts
import type { MetadataRoute } from "next";
import { env } from "@/lib/env";
import { getPublicQuizSlugs } from "@/lib/queries/quizzes";

export const revalidate = 3600;

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const base = env.NEXT_PUBLIC_SITE_URL.replace(/\/$/, "");
  const quizzes = await getPublicQuizSlugs();

  const staticRoutes: MetadataRoute.Sitemap = [
    {
      url: `${base}/`,
      lastModified: new Date(),
      changeFrequency: "weekly",
      priority: 1,
    },
    {
      url: `${base}/quizzes`,
      lastModified: new Date(),
      changeFrequency: "daily",
      priority: 0.9,
    },
  ];

  const quizRoutes: MetadataRoute.Sitemap = quizzes.map((quiz) => ({
    url: `${base}/quizzes/${quiz.slug}`,
    lastModified: new Date(quiz.updatedAt),
    changeFrequency: "weekly",
    priority: 0.8,
  }));

  return [...staticRoutes, ...quizRoutes];
}
```

`getPublicQuizSlugs()` uses the admin client with `select slug, updated_at where visibility = 'public' order by published_at desc`. Draft and unlisted quizzes never enter the sitemap.

### 12.3 `src/app/robots.ts`

```ts
import type { MetadataRoute } from "next";
import { env } from "@/lib/env";

export default function robots(): MetadataRoute.Robots {
  const base = env.NEXT_PUBLIC_SITE_URL.replace(/\/$/, "");

  return {
    rules: [
      {
        userAgent: "*",
        allow: ["/", "/quizzes", "/quizzes/"],
        disallow: ["/play", "/host", "/create", "/edit", "/api"],
      },
    ],
    sitemap: `${base}/sitemap.xml`,
    host: base,
  };
}
```

### 12.4 Metadata builders

`src/lib/seo.ts`:

```ts
export function quizMetadata(quiz: Quiz): Metadata {
  const url = `${env.NEXT_PUBLIC_SITE_URL}/quizzes/${quiz.slug}`;
  const indexable = quiz.visibility === "public";

  return {
    title: quiz.title,
    description: quiz.description,
    alternates: { canonical: url },
    robots: indexable ? { index: true, follow: true } : { index: false, follow: true },
    openGraph: {
      type: "website",
      url,
      title: `${quiz.title} · Sportify Arena`,
      description: quiz.description,
      siteName: "Sportify Arena",
      images: [{ url: `${url}/opengraph-image`, width: 1200, height: 630 }],
    },
    twitter: {
      card: "summary_large_image",
      title: quiz.title,
      description: quiz.description,
    },
  };
}
```

Every public page exports either a static `metadata` or `generateMetadata`. `metadataBase` is set once in the root layout, so relative canonical paths are safe.

### 12.5 JSON-LD

`src/components/seo/json-ld.tsx` renders a `<script type="application/ld+json">` with `JSON.stringify` and escapes `<` as `\u003c`.

**Home**

```json
{
  "@context": "https://schema.org",
  "@graph": [
    {
      "@type": "WebSite",
      "name": "Sportify Arena",
      "url": "https://arena.sportify.example",
      "inLanguage": "en-IN"
    },
    {
      "@type": "Organization",
      "name": "Sportify",
      "url": "https://arena.sportify.example",
      "logo": "https://arena.sportify.example/sportify-mark.svg"
    }
  ]
}
```

**Quiz detail**

```json
{
  "@context": "https://schema.org",
  "@graph": [
    {
      "@type": "Quiz",
      "name": "Sportify Kabaddi Championship",
      "description": "Fifteen questions on court dimensions, raid rules, Pro Kabaddi milestones and the Indian stars who took kabaddi to the world.",
      "url": "https://arena.sportify.example/quizzes/sportify-kabaddi-championship",
      "isAccessibleForFree": true,
      "educationalLevel": "beginner",
      "numberOfQuestions": 15,
      "timeRequired": "PT6M",
      "inLanguage": "en-IN",
      "about": { "@type": "Thing", "name": "Kabaddi" },
      "publisher": {
        "@type": "Organization",
        "name": "Sportify",
        "url": "https://arena.sportify.example"
      }
    },
    {
      "@type": "BreadcrumbList",
      "itemListElement": [
        { "@type": "ListItem", "position": 1, "name": "Home", "item": "https://arena.sportify.example/" },
        { "@type": "ListItem", "position": 2, "name": "Quizzes", "item": "https://arena.sportify.example/quizzes" },
        { "@type": "ListItem", "position": 3, "name": "Sportify Kabaddi Championship" }
      ]
    }
  ]
}
```

`timeRequired` is computed as `PT{ceil(totalSeconds / 60)}M`.

### 12.6 Open Graph images

`src/app/(marketing)/quizzes/[slug]/opengraph-image.tsx` uses `ImageResponse`:

```tsx
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";
export const alt = "Sportify Arena quiz";

export default async function Image({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const quiz = await getPublicQuizBySlug(slug);
  // gradient per coverTheme, big title, category badge, "15 questions · Sportify Arena"
}
```

The site-wide `app/opengraph-image.tsx` is the fallback for `/`, `/quizzes`, and `/play`.

### 12.7 `manifest.ts`

```ts
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Sportify Arena",
    short_name: "Arena",
    description: "Live multiplayer sports quizzes.",
    start_url: "/",
    display: "standalone",
    background_color: "#07120d",
    theme_color: "#07120d",
    icons: [{ src: "/favicon.ico", sizes: "any", type: "image/x-icon" }],
  };
}
```

### 12.8 Crawl and cache rules

- Public pages: `revalidate = 3600`, tagged `["quizzes", "quiz:{slug}"]`.
- Server Actions call `revalidateTag("quizzes")` and `revalidateTag(\`quiz:${slug}\`)` in addition to `revalidatePath`.
- `robots.txt` disallows crawling of live rooms, but `noindex` is still set — disallow alone does not prevent indexing of linked URLs.
- No `?category=` URLs are canonicalised into the sitemap; they canonicalise to `/quizzes`.
- `sitemap.xml` is regenerated hourly and on publish.

---

## 13. Security

### 13.1 Secret handling

| Secret | Exposure | Used by |
|---|---|---|
| `ALLOWED_HOST_DOMAINS` | Server only | `isAllowedHostEmail` in `src/lib/auth.ts` |
| `SUPABASE_SECRET_KEY` | Server only | actions, server queries, broadcasts, cron |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | Public | browser Realtime, `join_room`, `submit_answer`, `get_room_snapshot` |
| `CRON_SECRET` | Server only | `/api/cron/purge-rooms` |

`src/lib/env.ts` throws at boot if a server secret is imported into a client module. `src/lib/supabase/admin.ts` starts with `import "server-only";`.

### 13.2 Host session

The host session is a Supabase Auth session written by `@supabase/ssr` as cookies (`sb-<ref>-auth-token`, chunked, plus the PKCE code verifier while the OAuth exchange is in flight).

| Attribute | Value |
|---|---|
| `HttpOnly` | true |
| `Secure` | true in production |
| `SameSite` | `Lax` |
| `Path` | `/` |

`proxy.ts` (Next 16 Proxy) calls `supabase.auth.getUser()` and redirects to `/host/login` when there is no session or when `isAllowedHostEmail(user.email)` is false — it also refreshes the cookies on the way through. `requireHost()` in `src/actions/_helpers.ts` re-checks the same session server-side on every mutation, and the host is signed out the moment an exchange yields a non-allow-listed email.

### 13.3 Threat model

| Threat | Impact | Mitigation |
|---|---|---|
| Player reads the correct answer from the network | Cheating | `get_room_snapshot` returns `correctIndex: null` until `reveal`; `questions` table is not readable by anon |
| Player forges a score | Fake leaderboard | Points are computed only inside `submit_answer`; no client-supplied score is accepted |
| Player submits twice | Double points | `unique (participant_id, question_id)` + row lock + `ALREADY_ANSWERED` |
| Player answers after time | Unfair advantage | Server checks `now() <= question_ends_at + 750 ms`; `response_ms` is clamped |
| Player joins after start to see questions | Disruption | `join_room` rejects new participants unless `status = 'lobby'`; reconnect tokens still work |
| Name squatting / impersonation | Confusion | Case-insensitive unique name per room; 24-char cap; control characters stripped |
| Room code brute force | Gate-crashing | 10^6 = 1,000,000 codes; 6 h expiry; rate limit on `join_room`; codes are not enumerable and never listed publicly |
| Non-approved Google account | Full control | `/auth/callback` signs out any session whose email fails `isAllowedHostEmail`; the proxy re-checks on every `/host`, `/create`, `/edit/*`, `/play`, `/play/*` request |
| Player joins the same room twice | Double seat on the leaderboard | `participants.user_id` is bound to the auth user (server-verified in the action) with a partial unique index on `(room_id, user_id)`; `join_room` returns the existing row instead of inserting a second one |
| Open redirect after login | Phishing | `next` must match `^/(?!/)` and resolve within the site |
| Stored XSS via quiz text or names | Session theft | React escaping everywhere; no `dangerouslySetInnerHTML` except JSON-LD with `<` escaped; names stripped of control chars |
| SSRF / tracking via image URL | Privacy | `image_url` must be `https://`; rendered through `next/image` with a strict `remotePatterns` allowlist; `data:` and `http:` rejected |
| Secret key leaks to the browser | Full DB access | `server-only` import guard, env naming rule, no secret in any `NEXT_PUBLIC_*` |
| Broadcast spoofing | Fake reveal | Anon clients may only write `presence` on `realtime.messages`; game events come from the server |
| Replay of a host action | Skipped question | `version` optimistic lock; replay returns `STALE_VERSION` |
| Enumeration of unlisted quizzes | Leak | No anon select on `questions`; unlisted slugs are not in the sitemap and are `noindex` |

### 13.4 Rate limits

| Surface | Limit | Enforcement |
|---|---|---|
| `startRoom` (public CTA) | 10 / hour / session | action counter; falls back to `/host/login` when there is no host session |
| `joinRoom` | 20 joins / min / IP; 1 join / 2 s / room | in-memory bucket in the action |
| Rejoining the same room as the same user | extra row | `join_room` returns the existing `(room_id, user_id)` row — no new seat is created |
| `submitAnswer` | 1 / question / participant | DB unique constraint |
| `createRoom` | 10 / hour / host session | action counter |
| `getSnapshot` polling | client caps at 1 request / 4 s | client hook + `Cache-Control: no-store` |

In-memory buckets are per server instance. For multi-region or high-traffic deployments, move them to a `rate_limits` table or Upstash Redis; the interface stays the same.

### 13.5 Input validation

Every action validates with Zod **before** any DB call:

```ts
export const displayNameSchema = z
  .string()
  .trim()
  .min(1, "Enter a name")
  .max(24, "Keep it under 24 characters")
  .regex(/^[\p{L}\p{N} ._'-]+$/u, "Letters, numbers, spaces and . _ ' - only");

export const roomCodeSchema = z
  .string()
  .trim()
  .regex(/^[0-9]{6}$/, "That code doesn't look right");

export const questionInputSchema = z.object({
  prompt: z.string().trim().min(3).max(300),
  imageUrl: z.string().url().startsWith("https://").nullable(),
  options: z.tuple([
    z.string().trim().min(1).max(120),
    z.string().trim().min(1).max(120),
    z.string().trim().min(1).max(120),
    z.string().trim().min(1).max(120),
  ]),
  correctIndex: z.union([z.literal(0), z.literal(1), z.literal(2), z.literal(3)]),
  explanation: z.string().trim().max(600),
  timerSeconds: z.number().int().min(10).max(60),
  pointsMultiplier: z.union([z.literal(1), z.literal(2)]),
});
```

Names allow Unicode letters so Devanagari and other scripts work.

### 13.6 Security headers

`next.config.ts` adds:

```ts
async headers() {
  return [
    {
      source: "/(.*)",
      headers: [
        { key: "X-Content-Type-Options", value: "nosniff" },
        { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
        { key: "X-Frame-Options", value: "DENY" },
        { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
        {
          key: "Content-Security-Policy",
          value: [
            "default-src 'self'",
            "img-src 'self' https: data:",
            "script-src 'self' 'unsafe-inline'",
            "style-src 'self' 'unsafe-inline'",
            "connect-src 'self' https://*.supabase.co wss://*.supabase.co",
            "font-src 'self' data:",
            "frame-ancestors 'none'",
          ].join("; "),
        },
      ],
    },
  ];
}
```

`'unsafe-inline'` for scripts is required by Next.js inline bootstrap in this configuration; tighten with nonces in a later iteration.

---

## 14. Build order and acceptance

### 14.1 Milestones

| # | Milestone | Deliverables | Exit criteria |
|---|---|---|---|
| **M0** | Scaffold | `create-next-app` (TS, Tailwind, App Router, `src/`), deps, `env.ts`, design tokens, `cn()`, base UI primitives | `pnpm dev` renders a themed empty page; `pnpm typecheck` passes |
| **M1** | Data layer | Migration §5.1–5.7, seed §5.8, generated DB types, Supabase clients | `supabase db reset` succeeds; seed returns 15 questions; RLS denies anon reads of `questions` |
| **M2** | Public site | `/`, `/quizzes`, `/quizzes/[slug]`, sitemap, robots, JSON-LD, OG images | Lighthouse SEO ≥ 95; `/sitemap.xml` lists the seeded quiz; draft quiz returns 404 |
| **M3** | Builder | `/host/login`, `/host`, `/create`, `/edit/[quizId]`, CRUD actions, reorder, JSON import | Create a quiz with 5 questions, reorder, publish, see it on `/quizzes` |
| **M4** | Room + lobby | `createRoom`, `/host/[roomCode]` shell, invite copy + QR, `/play/[roomCode]` join, Presence roster | Two devices join; roster updates within 1 s; duplicate name rejected |
| **M5** | Gameplay | `startQuiz`, `submitAnswer`, countdown, reveal, leaderboard, all broadcasts, snapshot polling | 5 players complete 15 questions without reload; scores match the SQL formula |
| **M6** | Finish | Podium, final leaderboard, `closeRoom`, room expiry | Podium matches DB; closing shows "room closed" on players |
| **M7** | Hardening | Rate limits, a11y pass, reduced motion, error boundaries, loading skeletons, 404s | Keyboard-only play works; axe reports no critical issues |
| **M8** | Rehearsal | Full dry run over Google Meet, copy review, mobile QA on iOS + Android | §14.2 script passes twice in a row |

Estimated effort: **8–10 working days** for one developer.

### 14.2 Manual rehearsal script

Run with: host laptop (1440×900, shared screen), one phone on cellular, one phone on Wi-Fi, one desktop in a second browser profile.

1. Open `/host/login` in a fresh profile → 307 to `/host/login?next=/host&error=auth_required`, banner shown.
2. Sign in with Google from an allowed institute domain → back on `/host` with the dashboard.
3. (Optional) Sign in with a non-allowed Google account → `/host/login?error=unauthorized_domain` and no session left behind.
3. Open `/quizzes`, filter to Kabaddi → exactly one quiz.
4. Open the quiz page, confirm no answers appear in the HTML source (`Ctrl+U`, search `correct`).
5. `/create` → new quiz "Rehearsal", category Fun Trivia, 3 questions, one ×2, publish.
6. Confirm it appears on `/quizzes` immediately (the action revalidates) and in `/sitemap.xml` after the next hourly regeneration.
7. Back on `/host`, create a room for the Kabaddi quiz. Copy the invite.
8. Open the invite on both phones. Join as "Asha" and "Ravi". Try a third join as "asha" → rejected.
9. Host roster shows 2 players. Start the quiz.
10. Both phones show question 1 within 1 s. Timer bar drains.
11. Asha answers immediately, Ravi answers at 10 s. Both see "Locked in".
12. Host sees "answered 2 of 2". Force reveal.
13. Asha's correct answer is lime, Ravi's wrong one is coral, explanation visible on both.
14. Show leaderboard → Asha is 1st with ~1000 + 0, Ravi 2nd with 0.
15. Next question. Ravi answers correctly → streak bonus 0 (streak restarted).
16. Answer 3 correctly in a row on one device → bonuses +100, +200, +300 visible.
17. Reload a player mid-question → same question, countdown resumes correctly, previous answer still locked.
18. Put a phone in airplane mode for 20 s, restore → snapshot converges to the current phase.
19. Open a second host tab, click Next in both → only one advances; the other refreshes silently.
20. Finish the quiz → podium shows 1st/2nd/3rd; player devices show their placement.
21. Reload `/host/[code]` → dashboard restores the finished state.
22. Check `/robots.txt` disallows `/play` and `/host`; check `/play/[code]` has `noindex`.

### 14.3 Acceptance checklist

**Functional**

- [ ] Host can create, edit, reorder, import, publish, and delete quizzes.
- [ ] A quiz with zero questions cannot be published or used to create a room.
- [ ] Room codes are exactly 6 digits, unique, and copied with one tap.
- [ ] Lobby roster reflects joins and leaves in under 1 s.
- [ ] Joining after start is blocked; reconnecting with a stored token works at any phase.
- [ ] Every player sees the same question, options order, and `endsAt`.
- [ ] Answer submission is one-per-question, server-timed, and server-scored.
- [ ] Correct index is absent from every pre-reveal payload.
- [ ] Reveal shows the correct option, the player's choice, points, streak, and breakdown.
- [ ] Leaderboard ordering matches §8.5 exactly.
- [ ] Finish shows a podium and is terminal.
- [ ] Expired rooms return a clear closed state.

**Quality**

- [ ] `pnpm typecheck`, `pnpm lint`, `pnpm build` pass with no errors.
- [ ] No `any` in application code; DB types generated.
- [ ] All actions validate with Zod and return `ActionResult`.
- [ ] All secrets are server-only; `grep -r "SUPABASE_SECRET_KEY" src/app` returns nothing.
- [ ] RLS verified: anon `select` on `questions`, `rooms`, `participants`, `answers` returns zero rows / permission denied.
- [ ] Realtime policies verified: anon can receive `room:{code}` and send presence, cannot send broadcast.
- [ ] Play flow usable at 360×640 with one hand; tap targets ≥ 44 px.
- [ ] `prefers-reduced-motion` disables non-essential animation.
- [ ] No layout shift when the question image loads (reserved aspect ratio).
- [ ] Errors are human-readable, never raw Postgres messages.

**SEO**

- [ ] `/`, `/quizzes`, `/quizzes/[slug]` have unique titles, descriptions, canonicals.
- [ ] JSON-LD validates in the Rich Results test.
- [ ] Sitemap contains only public quizzes.
- [ ] Private routes return `noindex` and are disallowed in `robots.txt`.
- [ ] OG image renders at 1200×630 for home and each public quiz.

### 14.4 Risks and mitigations

| Risk | Likelihood | Impact | Mitigation |
|---|---|---|---|
| Conference Wi-Fi drops Realtime | Medium | Players miss a question | 4 s polling fallback + snapshot on tab focus; answers are RPCs, not broadcasts |
| Host shares a 1280×720 screen | High | Dashboard clipped | Host layout designed at 1280×720; critical controls top-left; no horizontal scroll |
| Device clock skew | Medium | Countdown wrong | `use-server-clock` offset correction from `startedAt`/`endsAt` |
| Players answer in the last 200 ms | Medium | "Too late" complaints | 750 ms grace window |
| Supabase key rename (anon/service_role → publishable/secret) | Certain (2027) | Boot failure | `env.ts` reads new names first, falls back to legacy |
| Someone leaks the room code publicly | Low | Strangers join | Lobby-only join, 200 cap, host can close the room |
| Long names or emoji break layout | Medium | Visual glitch | 24-char cap, `truncate`, Unicode-aware validation |
| Autoplay blocks sounds | High | Silent feedback | Sounds only after the first tap; visuals carry all information |

### 14.5 Future work (explicitly out of scope for v1)

1. **Team mode** — two squads, combined scores.
2. **Question types** — true/false, multi-select, image-answer, ordering.
3. **Media uploads** — Supabase Storage with signed URLs instead of external image URLs.
4. **Accounts** — real host auth, quiz ownership, collaborator editing.
5. **Analytics** — per-question difficulty, drop-off, average response time.
6. **Scheduled rooms** — auto-start at a timestamp.
7. **Localisation** — Hindi and Marathi question sets.
8. **Bots** — practice mode with simulated opponents.

---

## Appendix A: UI copy

| Key | Copy |
|---|---|
| Join CTA | "Let's play" |
| Lobby wait | "You're in. Waiting for the host to start." |
| Question locked | "Locked in" |
| Time up | "Time's up — waiting for the host." |
| Correct | "Correct!" |
| Incorrect | "Not this time." |
| Streak | "{n} in a row" |
| Rank | "You're {ordinal}" |
| Empty roster | "Waiting for players — share the invite." |
| Host start | "Start quiz" |
| Host reveal | "Force reveal" |
| Host next | "Next question" |
| Host finish | "Show final podium" |
| Host last question | "Show final podium" replaces Next |
| Room closed | "This room has closed." |
| Not found | "We couldn't find that room. Check the code." |
| Name taken | "That name is taken. Try another." |
| Already started | "This quiz has already started." |
| Stale action | "Refreshing the room…" |

## Appendix B: scripts

```json
{
  "scripts": {
    "dev": "next dev",
    "build": "next build",
    "start": "next start",
    "lint": "eslint .",
    "typecheck": "tsc --noEmit",
    "db:start": "supabase start",
    "db:reset": "supabase db reset",
    "db:push": "supabase db push",
    "db:types": "supabase gen types typescript --local > src/lib/database.types.ts"
  }
}
```

## Appendix C: environment checklist before the live session

1. `NEXT_PUBLIC_SITE_URL` points at the deployed HTTPS origin (not localhost).
2. Supabase project is unpaused; `realtime` is enabled for the project.
3. Migration and seed applied; `/quizzes` shows the Kabaddi quiz.
4. `ALLOWED_HOST_DOMAINS` is set in Vercel, and `https://<origin>/auth/callback` is on the Supabase Auth redirect allow-list.
5. `NEXT_PUBLIC_MEET_URL` is set if the invite should include the Meet link.
6. A room created 10 minutes before the meeting shows `lobby` and accepts joins.
7. Host laptop is signed in; the dashboard is open in a second tab as a fallback.
8. Phones have the invite link; sound is tested with one tap.
9. Room is closed after the session so the code cannot be reused.

---

*End of specification.*

