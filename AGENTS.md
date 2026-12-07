<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

## Quiz Tomb — Cosmic Tesseract Design System (never revert)

This theme is final and intentional. Every UI change must stay inside it — do not "improve" the vibe, do not default to Tailwind palette colors, and never revert to a generic light/clean look.

- **Base background:** `#070314` (dark, near-black violet)
- **Surfaces:** `#0E0A24` → `#18103A` (elevated panels/cards)
- **Signature gradients:** `#3B82F6` → `#8B5CF6` → `#D946EF` → `#EC4899` (blue → violet → fuchsia → pink)
- **Zero emerald/lime:** never introduce green accents of any kind — the palette stops at pink. Greens clash with the cosmic tesseract feel.

Design tokens live in `src/app/globals.css` (e.g., `--color-arena-950: #070314`) and `src/styles/tesseract.css` — update tokens, not one-off hex values. Before finishing any styling work, verify with `typecheck`, `lint`, and `build`.

## Security audit — ACTIVE (working document, Dec 6)
Flagged by Nidhish Nov 30; kickoff Dec 6. Foundation pre-verified clean on Nov 30: `src/lib/env.ts` is `server-only` guarded + zod-validated (secret keys never reach the client), `.env*` gitignored and untracked. This is a proper audit, not a rescue. Working checklist:

- [x] **Foundations** — env guard, zod, secrets untracked, `.env.example` placeholders only
- [x] **RLS policies (migration-level)** — RLS enabled on all 5 tables; `revoke all` from anon/authenticated; only policy = public-quiz SELECT (`visibility = 'public'`) + host ownership (`created_by = auth.uid()`); questions/rooms/participants/answers deny-by-default
- [x] **Server-side validation of scores/answers** — `submit_answer`: question-position match, server-side timer (+750 ms grace), `for update` row lock, one-answer-unique, session token bound to owner; never returns `correctIndex` pre-reveal
- [x] **RPC grants** — `create_room`/`advance_room`/`reorder_questions`/`purge_expired_rooms` service_role-only; `join_room`/`submit_answer`/`get_room_snapshot` authenticated-only, anon revoked
- [x] **Server actions** — `requireHost()` + `requireOwnedQuiz`/`requireOwnedRoom` gate every privileged action *before* the RPC; identity always from server session
- [x] **Rate limits (code-level)** — joins 20/min/IP + 1/2s/room, snapshots throttled, create-room 10/h/IP
- [x] **CRON_SECRET enforcement** — `timingSafeEqual` on `/api/cron/purge-rooms`
- [x] **npm audit** — 0 vulnerabilities / 521 deps (Nov 30)
- [ ] **Hosted verification (needs Supabase dashboard access)** — confirm hosted RLS state matches migrations (drift check), and confirm `realtime.messages` RLS is enabled on hosted (its `enable` line is commented out in the migration; hosted projects default-on, but verify)
- [ ] **FINDING #1 (room-code entropy)** — 6-digit codes (~1M space); join rate-limiters blunt single-IP brute force but distributed enumeration is possible. Fix: 8-char alphanumeric (CHECK constraint + `generate_room_code` + UI copy)
- [ ] **FINDING #2 (get_room_public anon-readable)** — leaks quiz title/room metadata for live rooms incl. non-public quizzes. Fix: revoke anon, require authenticated
- [ ] **Storage buckets** — none in migrations; confirm none configured on hosted
- [ ] **Fixes + re-verify** — implement findings 1–2, then rerun relevant checks and close

Order of attack: hosted verification first (truth source), then findings.
