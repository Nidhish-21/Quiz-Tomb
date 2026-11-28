# Sportify Arena

A reusable, SEO-friendly, real-time multiplayer live quiz platform. A host opens a quiz, creates a room, shares one link, and players compete live on their own phones — zero install, zero login.

The first event is the **Sportify Kabaddi Championship** — a 15-question live quiz presented over Google Meet — but the data model and UI support Cricket, Football, Athletics and Fun Trivia too.

See [`SPEC.md`](./SPEC.md) for the full technical specification.

## Stack

- **Next.js 16** (App Router, Turbopack) · React 19 · TypeScript (strict)
- **Tailwind CSS v4** (CSS-first `@theme` tokens) · Framer Motion · Lucide React
- **Supabase** — Postgres, Realtime Presence + Broadcast, `SECURITY DEFINER` RPCs with RLS
- **Zod** input validation on every server action
- Hosting: Vercel (app) · Supabase (database + realtime)

## Getting started

```bash
npm install
cp .env.example .env.local   # then fill in your Supabase + host values
npm run db:reset             # apply migration + seed (needs the Supabase CLI)
npm run dev
```

Open [http://localhost:3000](http://localhost:3000). Sign in as a host at `/host/login` with a Google account whose domain is listed in `ALLOWED_HOST_DOMAINS`.

## Scripts

| Script | What it does |
|---|---|
| `npm run dev` | Dev server |
| `npm run build` | Production build |
| `npm run start` | Serve the production build |
| `npm run lint` | ESLint |
| `npm run typecheck` | `tsc --noEmit` |
| `npm run db:reset` | Apply migration + seed locally |
| `npm run db:push` | Push migrations to the linked project |
| `npm run db:types` | Regenerate `src/lib/database.types.ts` |

## How it works

1. **Host** creates a quiz in `/create`, publishes it, then opens a room from `/host`.
2. The host copies the invite (or scans the QR) and shares it in the meeting chat.
3. **Players** open `/play`, enter the 6-digit code, type a name, and join in seconds.
4. The host controls the flow — start, force reveal, show leaderboard, next, finish. Players' answers are scored **server-side** and the correct answer is never sent to clients until reveal.
5. Realtime Presence drives the lobby roster; game-state changes are broadcast from the server with the secret key and fall back to snapshot polling when a connection drops.

`correct_index` is withheld from every pre-reveal payload (`get_room_snapshot` returns `null` until reveal), so the answer can't be read from the network during a live question.

## Project layout

- `src/app/(marketing)` — public, indexable: home, `/quizzes`, `/quizzes/[slug]`
- `src/app/(host)` — host-only, `noindex`: login, dashboard, room, create/edit
- `src/app/(play)` — player arena, `noindex`
- `src/actions` — server actions (auth, quizzes, rooms, play, answers)
- `src/lib` — Supabase clients, RPC-backed queries, types, scoring, SEO helpers
- `src/components` — UI primitives + marketing/host/play/builder components
- `src/hooks` — realtime channel, countdown, session, server-clock, host-room
- `supabase/` — migration, seed, config

> **Assets:** `public/favicon.ico`, `public/sportify-mark.svg`, `public/covers/*.svg` and `public/sounds/*.mp3` are production assets. Drop real `tick.mp3`, `correct.mp3` and `reveal.mp3` into `public/sounds/` if you want audio feedback — the UI already carries all feedback visually, so sound is optional.