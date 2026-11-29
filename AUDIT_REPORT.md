# Security & QA Audit Report — Sportify Arena (kabaddi-live-quiz)

| | |
|---|---|
| **Target** | Next.js 16 app @ `http://localhost:3000` + Supabase project `asqqcwroggzkzspclgjo.supabase.co` (remote, referenced by `.env.local`) |
| **Date** | 2026-11-29 |
| **Reviewer** | Senior QA / Penetration-test engagement (static + dynamic) |
| **Tools** | Semgrep 1.136.0 (`--config auto`, `p/secrets`, `p/nextjs`, `p/security-audit`, `p/sql-injection`), Playwright MCP browser, `curl.exe` against the live PostgREST API |
| **Scope** | `src/proxy.ts`, `src/actions/`, `src/app/api/`, `src/lib/**`, `supabase/migrations/`, plus live browser testing of `/`, `/host/login`, `/host`, `/create`, `/play/**` and console/network/mobile (375×812) checks |

## 1. Executive summary

The application has a **good security skeleton** — RLS is deny-by-default on every table, table privileges are revoked from `anon`/`authenticated`, host-only RPCs are restricted to `service_role`, and the proxy gates every host/play route. However, the audit found **1 Critical, 4 High, 6 Medium and 6 Low** issues. Two of them are live-exploitable today against the configured Supabase project:

1. **The player-join path is broken in production** (C-1): the latest migration revoked `join_room` from `anon`, but the server action still calls it with the anonymous publishable client, so every join gets `401 → UNKNOWN`. The bad "fix" for this (re-granting `anon`) would open H-3.
2. **Unauthenticated room-state disclosure** (H-1): `get_room_snapshot` is granted to `anon` and the `getSnapshot` server action performs no authorization check. I retrieved a full live-room snapshot with **only the public publishable key** — no session, no cookie (proof in §3.2).

```text
Severity  Critical  High  Medium  Low   Total
Count     1         4     6       6     17
```

## 2. Findings index

| ID | Severity | Title | Primary location |
|----|----------|-------|------------------|
| C-1 | Critical | `join_room` revoked from `anon` but the action still calls it with the anon key → all player joins fail | `supabase/migrations/20261128000000_player_auth.sql:154`, `src/actions/play.ts:40`, `src/lib/supabase/admin.ts:26-35` |
| H-1 | High | `get_room_snapshot` is `anon`-granted **and** `getSnapshot` has no auth check → IDOR / unauthenticated room-state disclosure | `supabase/migrations/20260101000000_init.sql:638`, `src/actions/play.ts:53-73` |
| H-2 | High | No resource-ownership checks in any host action (multi-tenant gap: any approved-domain user controls/deletes every room and quiz) | `src/actions/rooms.ts`, `src/actions/quizzes.ts`, `supabase/migrations/20260101000000_init.sql:49-69` |
| H-3 | High | `join_room` trusts the client-supplied `p_user_id` → authenticated identity takeover / session-token disclosure | `supabase/migrations/20261128000000_player_auth.sql:28-98` |
| H-4 | High | Realtime topic authorization relies on `realtime.messages` RLS that the migration never enables; blanket `anon` grants present | `supabase/migrations/20260101000000_init.sql:981-1021` |
| M-1 | Medium | `submit_answer` is `anon`-granted → session token is an unauthenticated bearer capability stored in `localStorage` | `supabase/migrations/20260101000000_init.sql:770-771`, `src/actions/answers.ts:24` |
| M-2 | Medium | 6-digit room codes + anon RPCs with no rate limit → room enumeration / roster scraping | `src/actions/play.ts:53-73`, `supabase/migrations/20260101000000_init.sql:478,638` |
| M-3 | Medium | Host pages perform no server-side identity re-check (single point of failure on the proxy) | `src/app/(host)/host/page.tsx:8`, `src/app/(host)/host/[roomCode]/page.tsx:13`, `src/app/(host)/create/page.tsx`, `src/app/(host)/edit/[quizId]/page.tsx` |
| M-4 | Medium | In-memory per-instance rate limiter (ineffective on serverless, unbounded map growth) and spoofable client IP | `src/actions/_helpers.ts:112-149` |
| M-5 | Medium | Mobile layout: primary nav overflows the 375 px viewport (horizontal page scroll on `/` and `/quizzes`) | `src/components/layout/site-header.tsx:31-49` |
| M-6 | Medium | No rate limiting on `getSnapshot` (asymmetric with `joinRoom`'s limiters) | `src/actions/play.ts:53-73` |
| L-1 | Low | `safeNextPath` does not normalize backslash paths (`/\evil.com` passes the filter) | `src/lib/auth.ts:81-86`, `src/lib/safe-path.ts:2-6` |
| L-2 | Low | `CRON_SECRET` compared with `!==` (not timing-safe) | `src/app/api/cron/purge-rooms/route.ts:12` |
| L-3 | Low | Semgrep: 3 × unsafe format-string in logging | `src/lib/queries/quizzes.ts:45`, `src/lib/queries/rooms.ts:27`, `src/lib/supabase/realtime.ts:22` |
| L-4 | Low | Unused legacy secrets still present in `.env.local` (`SPORTIFY_HOST_PIN`, `SPORTIFY_SESSION_SECRET`) | `.env.local` |
| L-5 | Low | `leaveRoom` is a no-op server action that always returns success | `src/actions/play.ts:75-86` |
| L-6 | Low | `clientIp()` trusts `x-forwarded-for` (client-controllable) | `src/actions/_helpers.ts:112-121` |

---

## 3. Critical

### C-1 — Player join is broken: `join_room` is revoked from `anon`, but the action calls it with the anon key

**Files / lines**
- `supabase/migrations/20261128000000_player_auth.sql:154-155` — `revoke all on function public.join_room(text, text, uuid, uuid) from public, anon;` / `grant execute … to authenticated;`
- `src/actions/play.ts:40` — `const supabase = createPublicClient();`
- `src/lib/supabase/admin.ts:26-35` — `createPublicClient()` builds a client with **only** `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`, no user JWT.

**Description.** The `20261128000000_player_auth` migration correctly restricts `join_room` to the `authenticated` role, but `joinRoom` still executes the RPC through the *anonymous* publishable client. PostgREST therefore resolves the role from the API key → `anon` → permission denied. `withAction` maps the failure to `UNKNOWN` and the player sees "Something went wrong. Please try again." on every join attempt, forever. The function-level authorization boundary and the client used to cross it disagree.

**Evidence (reproduced against the configured project).** Exact payload the server action sends, using only the public key:

```bash
ANON="$(printenv NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY)"
URL="$(printenv NEXT_PUBLIC_SUPABASE_URL)"
curl -s -X POST "$URL/rest/v1/rpc/join_room" \
  -H "apikey: $ANON" -H "Authorization: Bearer $ANON" \
  -H "Content-Type: application/json" \
  -d '{"p_code":"123456","p_display_name":"QA Probe","p_user_id":"3f5b1a2c-0000-4000-8000-000000000001","p_session_token":null}'
# → 401 {"code":"42501","message":"permission denied for function join_room"}
```

(The 4-argument signature resolving to this denial proves the migration *is* applied to the live project.)

**Impact.** Player-facing availability bug (joins always fail). Security-significant because the "obvious" workaround — re-granting `join_room` to `anon` — instantly makes H-3 exploitable by anyone holding the public key.

**Fix (two coordinated changes).**
1. In `src/actions/play.ts`, call the RPC with the **cookie-based server client** so the request runs as `authenticated`:
   ```ts
   const supabase = await createServerSupabaseClient(); // carries the user's access token
   const { data, error } = await supabase.rpc("join_room", { … });
   ```
   (Keep `createPublicClient` only for RPCs legitimately granted to `anon` — and after H-1/M-1 are fixed, ideally none.)
2. Harden the function itself so the identity can no longer be chosen by the caller:
   ```sql
   create or replace function public.join_room(
     p_code text, p_display_name text,
     p_user_id uuid default auth.uid(),          -- ignore client input
     p_session_token uuid default null) …
   ```
   plus an explicit `if p_user_id is null or p_user_id <> auth.uid() then raise exception 'UNAUTHORIZED' …`.

---

## 4. High

### H-1 — `get_room_snapshot` is granted to `anon` and `getSnapshot` performs no authorization (IDOR)

**Files / lines**
- `supabase/migrations/20260101000000_init.sql:638` — `grant execute on function public.get_room_snapshot(text, uuid) to anon, authenticated;`
- `src/actions/play.ts:53-73` — `getSnapshot` validates input and calls the RPC with **no** `getApprovedUser()` check (contrast with `joinRoom`, lines 27-30).

**Description.** The RPC is `SECURITY DEFINER` and returns room status/version, quiz title + slug, current question prompt/options, answer breakdown, leaderboard of display names and scores, participant counts. Because the publishable key ships inside every public JS bundle, any unauthenticated visitor (or any script that extracts the key from the page) can read the live state of **any** room whose 6-digit code it knows — including rooms for `draft`/`unlisted` quizzes and player display names/scores.

**Evidence (reproduced).** I created a throwaway room (code `769748`, deleted afterwards) and read its snapshot with the public key only — no cookies, no session:

```bash
curl -s -X POST "$URL/rest/v1/rpc/get_room_snapshot" \
  -H "apikey: $ANON" -H "Authorization: Bearer $ANON" \
  -H "Content-Type: application/json" -d '{"p_code":"769748"}'
# → 200 {"me":null,"quiz":{"slug":"kabaddi-quiz","title":"Kabaddi Quiz",…},
#        "room":{"code":"769748","status":"lobby","version":0,"totalQuestions":1,…}, …}
```

Control test: `join_room` under the same key returns `401 permission denied for function` — i.e. the denial is real and the snapshot grant is the anomaly.

**Impact.** Unauthenticated information disclosure / IDOR: live rosters and scores (personal data in a classroom deployment), answer-distribution data, and existence/metadata of unpublished quizzes. Combined with M-2 (6-digit space, no rate limit) it is mass-scrapable.

**Fix.**
- `supabase/migrations/<new>.sql`: `revoke all on function public.get_room_snapshot(text, uuid) from anon;` (keep `authenticated`), and re-check the dependency in `src/actions/play.ts`.
- Add the same auth check `joinRoom` uses (`const player = await getApprovedUser(); if (!player) return fail("UNAUTHORIZED", …)`) to `getSnapshot` — the action must not depend solely on RPC grants.

### H-2 — No ownership checks in host actions (any approved-domain user can control every room/quiz)

**Files / lines.** `src/actions/rooms.ts` (`requireHost()` at lines 145, 191, 221, 231, 241, 251, 261, 272, 295, 308, 366), `src/actions/quizzes.ts` (`requireHost()` at 68, 118, 176, 210, 249, 304, 371, 399, 440); `src/actions/_helpers.ts:16-21`; `supabase/migrations/20260101000000_init.sql:49-69` (no `created_by` column exists).

**Description.** `requireHost()` only asserts "signed-in user whose email is in `ALLOWED_HOST_DOMAINS`". Every mutation then operates on an arbitrary caller-supplied `quizId`/`code`/`questionId` with the `service_role` client, which bypasses RLS. Consequences: any student with an approved Google account can `createRoom` someone else's quiz, `startQuiz`/`forceReveal`/`finishQuiz`/`closeRoom` on any room code, and `deleteQuiz`/`deleteQuestion`/`updateQuiz` anyone's content. There is no `created_by`/`owner_id` anywhere in the schema, so the gap is structural, not a missed check.

**Repro (once signed in as any approved-domain account).** `startQuiz("<any 6-digit code>", <version>)` — the action authenticates, then calls `advance_room` with the secret key; nothing verifies the caller owns that room.

**Impact.** Full horizontal privilege escalation across all hosts; destructive (quiz/room deletion, forced reveals).

**Fix.**
- Add `created_by uuid references auth.users(id)` to `quizzes` (and derive room ownership through the quiz).
- In each action, resolve the row first and compare owner (e.g. `if (row.created_by !== host.id) return fail("UNAUTHORIZED", …)`).
- Belt-and-braces: add RLS policies for `authenticated` hosts (`using (created_by = auth.uid())`) so even the admin path is constrained.

### H-3 — `join_room` trusts the client-supplied `p_user_id` (identity takeover)

**Files / lines.** `supabase/migrations/20261128000000_player_auth.sql:28-33` (parameter), `80-98` (authenticated branch selects the participant row *by the parameter*), `143-149` (returns the row's `sessionToken`).

**Description.** Because the function is granted to `authenticated`, any signed-in user can call it directly (PostgREST/`curl` or a patched client) with `p_user_id` set to **someone else's** auth UUID. If a participant row exists for that `(room, user_id)`, the function hands back **that row's `sessionToken`** — the bearer token used by `submit_answer` and `get_room_snapshot` (`me` block). The comment at lines 78-79 claims "a client cannot claim somebody else's identity", but nothing in the function enforces it; the guarantee lives only in the server action, which is currently bypassable because the RPC is directly reachable.

**Impact.** Participant impersonation: submit answers as another player, read their score/rank, and (via the reconnect branch, lines 56-75) hijack any known `session_token`.

**Fix.** Default the parameter to `auth.uid()` and reject mismatches (see C-1 fix). Never return `sessionToken` for a row the caller does not own.

### H-4 — Realtime authorization depends on `realtime.messages` RLS that the migration never enables

**Files / lines.** `supabase/migrations/20260101000000_init.sql:981` (`-- alter table realtime.messages enable row level security;` — commented out), `985` (`grant select, insert on realtime.messages to anon, authenticated;`), `1006-1021` (the read/presence-write policies).

**Description.** The read and presence-write policies are only enforced if RLS is enabled on `realtime.messages`. The migration only *comments* the enabling statement. If RLS is off on the hosted project, the blanket grants at line 985 give `anon` **select + insert on every realtime topic in the project**, not just `room:<CODE>`. Even with RLS on, the insert policy (lines 1014-1021) lets any anonymous client publish arbitrary Presence payloads to any live room topic — spoofing roster entries (name/joinedAt) without joining, and flooding a room's roster.

**Repro sketch.** Open a WebSocket to the project with the anon key and `track({ name: "Spoofed", … })` on `room:<live code>` — accepted by policy `room topic presence write` because only topic liveness is checked, not membership.

**Impact.** Cross-room broadcast interception (private channels, other features) if RLS is off; roster spoofing/griefing and presence-based DoS if on.

**Fix.**
- Actually enable RLS: `alter table realtime.messages enable row level security;` in a new migration, and drop the line-985 grants in favour of least-privilege (`grant usage on schema realtime` + per-role policies).
- Require proof of membership for presence writes: validate the tracked `participantId`/`session_token` against the room, or move presence to server-issued ephemeral tokens.

---

## 5. Medium

### M-1 — `submit_answer` is `anon`-granted; the session token is an unauthenticated bearer capability

`supabase/migrations/20260101000000_init.sql:770-771` grants `submit_answer` to `anon`; `src/actions/answers.ts:24` calls it via the anon client with no `getApprovedUser()`. The token is a 122-bit UUID, so guessing is impractical, but it is stored in `localStorage` (`src/hooks/use-player-session.ts:56`) and remains valid until the room purge, and any anon holder of a token can score answers. **Fix:** grant `submit_answer` only to `authenticated`, bind the participant row to `user_id` server-side, and treat `session_token` as a short-lived capability (rotate on reveal/finish).

### M-2 — Room enumeration: 6-digit codes + anon RPCs, no throttling

`rooms_code_format` limits codes to `[0-9]{6}` (~20 bits). `get_room_public` (granted to `anon`, migration line 478) returns `quizTitle`/`participantCount`/`joinable` for a valid code and `null` otherwise — a clean oracle for a 10⁶-space sweep, and `get_room_snapshot` (H-1) has **no** rate limiter of its own (`joinRoom` has two — `src/actions/play.ts:10-12`). **Fix:** raise code entropy (8–10 chars), add a DB-level throttle (e.g. attempt counters per IP in a table, or Supabase's rate-limit edge config), and rate-limit `getSnapshot` symmetrically with `joinRoom`.

### M-3 — Host pages never re-check the identity server-side

`src/app/(host)/host/page.tsx:8` (`getAllQuizzesForHost()` + `getActiveRooms()` — service-role data incl. drafts), `src/app/(host)/host/[roomCode]/page.tsx:13` (`getHostRoomData`), `src/app/(host)/create/page.tsx`, `src/app/(host)/edit/[quizId]/page.tsx`. All four are protected **only** by the `proxy` matcher (`src/proxy.ts:65-72`); the code comments claim "defense in depth", but no `getHostIdentity()` call exists on these pages. A future proxy change, a new route outside the matcher, or a runtime hiccup exposes host data. **Fix:** add `const host = await getHostIdentity(); if (!host) redirect("/host/login?error=auth_required");` at the top of each of these pages (mirroring `src/app/(play)/play/[roomCode]/page.tsx:18-23`).

### M-4 — Rate limiter is per-instance, never cleaned, and keyed on a spoofable IP

`src/actions/_helpers.ts:124-149` — `RateLimiter` keeps a `Map<string, number[]>` per module instance; `reset()` (line 146) is never called, so buckets grow unbounded (memory-leak/DoS vector), and on serverless/edge each instance has its own buckets, so the limit is trivially bypassed by refreshing instances. `clientIp()` (lines 112-121) reads `x-forwarded-for` first, which the client controls unless a trusted proxy rewrites it. **Fix:** move to a shared store (Upstash/Redis or a Postgres counter table), prune stale windows, and derive the IP from the trusted proxy header only.

### M-5 — Mobile (375×812): primary nav causes horizontal overflow on `/` and `/quizzes`

`src/components/layout/site-header.tsx:31-49`. Measured with Playwright at 375×812: `document.documentElement.scrollWidth = 540` vs `clientWidth = 365`; the offender is `<nav class="flex items-center gap-1 sm:gap-2">` (392 px wide, `left:148 right:540`) containing three text links + the "Join a room" CTA + `HostNavButton` ("Host Sign In"). Nothing collapses below `sm`, so the whole page scrolls sideways (see `mobile-quizzes-overflow.png`). `/host/login` and `/play` measured clean. **Fix:** hide the link list and the host button under `md` (`className="hidden md:flex"`, icons-only compact variants), or add a hamburger sheet; also add `overflow-x-hidden`/`min-w-0` safeguards to `Container`.

### M-6 — `getSnapshot` has no rate limiting

`src/actions/play.ts:53-73` (compare `joinRoom`, lines 32-38). Even after H-1 is fixed, an authenticated user can hammer the RPC. Add the same `ipLimiter`/`roomLimiter` pattern.

---

## 6. Low

- **L-1 — `safeNextPath` backslash bypass.** `src/lib/auth.ts:81-86` and the duplicate implementation `src/lib/safe-path.ts:2-6` only reject `//`. `/auth/callback?next=/\evil.com` passes the filter and is reflected into the login URL (`Location: /host/login?error=auth_failed&next=%2F%5Cevil.com`). Today the callback always prefixes `origin` (route line 50), so no cross-origin redirect occurs — but the filter should be origin-anchored. **Fix:** `const path = next.replace(/\\/g, "/");` then require `path.startsWith("/") && !path.startsWith("//")`.
- **L-2 — Timing-unsafe secret comparison.** `src/app/api/cron/purge-rooms/route.ts:12` uses `provided !== env.CRON_SECRET`. Use `crypto.timingSafeEqual` over equal-length buffers.
- **L-3 — Semgrep log-forging (3 findings, informational).** `src/lib/queries/quizzes.ts:45`, `src/lib/queries/rooms.ts:27`, `src/lib/supabase/realtime.ts:22` concatenate non-literal strings into `console.*`. Pass the variable as a separate argument (`console.warn("[rooms] %s:", context, error)`).
- **L-4 — Stale secrets in `.env.local`.** `SPORTIFY_HOST_PIN` and `SPORTIFY_SESSION_SECRET` are unused since the Google-OAuth migration (`.env.example` marks them deprecated) yet still hold live values. Remove them and rotate. (`.gitignore` covers `.env*` and git history contains no env files — verified; no secret appears in any `.next/static` client bundle — verified.)
- **L-5 — `leaveRoom` is a no-op.** `src/actions/play.ts:75-86` always returns `ok: true` without touching the server (presence cleanup is handled by Realtime, per the comment). Either implement server-side removal or delete the action to avoid a misleading API surface.
- **L-6 — `clientIp()` trusts `x-forwarded-for`.** See M-4.

---

## 7. Semgrep results (as requested in step 1)

Semgrep is **not installed by default on this Windows/Python 3.15 host**; the source install fails (`ruamel.yaml.clib` → `ImportError: cannot import 'Str' from 'ast'`, and the resulting protobuf C-extension is incompatible with 3.15). It was installed into a Python 3.11 venv (`semgrep 1.136.0`) and run:

```bash
semgrep scan --config auto --json src supabase          # 3 findings (all L-3, log forging)
semgrep scan --config p/secrets --config p/nextjs \
             --config p/security-audit --config p/sql-injection src supabase   # 0 findings
```

Interpretation: no hardcoded secrets, no obvious injection sinks in the JS/TS layer. The findings in §3-§6 were **not** machine-detectable — they are Supabase RPC-grant/RLS and authorization issues that require reading `supabase/migrations/` and cross-checking every `src/actions/*` entry point. `src/proxy.ts` was reviewed line-by-line: the gate itself is correctly implemented (session check → domain check → redirect), its only weakness is *coverage* (M-3) and the fact that `/api/*` is intentionally outside the matcher (each route enforces its own check: `health` is public-by-design, `purge-rooms` requires `CRON_SECRET`).

---

## 8. Browser / dynamic QA results (Playwright)

| Test | Result |
|------|--------|
| `GET /` | 200, renders; **0 console errors**; all requests 200/304 |
| `GET /host/login` | 200, no console errors, no layout overflow at 375 px |
| `GET /host`, `/create`, `/play`, `/play/<invalid>` (`""`, `12345`, `abcdef`, `1234567`, `999999`) | All → `307 /host/login?next=<path>&error=auth_required` (gate + `next` preservation correct) |
| Invalid/expired codes at the join screen | Not reachable without sign-in (see Limitations); code path is defensive: `getRoomPublicInfo` → `notFound()` on unknown/expired, `joinRoom` maps `ROOM_NOT_FOUND`/`ROOM_EXPIRED`/`ROOM_ALREADY_STARTED`/`ROOM_FULL`/`NAME_TAKEN` to user-facing messages |
| XSS payloads in display names | **Not exploitable.** Input is constrained by `displayNameSchema` (`src/lib/validation.ts:38-44`, letters/numbers/space/`._'-` only), re-sanitized server-side (`sanitizeDisplayName`, `src/lib/auth.ts:92-100`) and in the RPC (`regexp_replace` of control chars, migration lines 104-108); every render site is a React text node (auto-escaped); the only `dangerouslySetInnerHTML` (`src/components/seo/json-ld.tsx:6-8`) escapes `<` → `\u003c` |
| Rapid double-click — join | Client-side guarded twice: `JoinForm` submit handler checks `!loading` (`join-form.tsx:39`) and `Button` sets `disabled={disabled \|\| loading}` (`ui/button.tsx:41`); server side: 1 join / 2 s per room + unique index `participants_room_user_key` |
| Rapid double-click — answer submit | `onSelect` early-returns while `chosen` is set (`player-arena.tsx:174`); DB enforces `answers_one_per_question` |
| Direct unauthenticated `POST` to a server action on `/play/123456` | `307` to login — the proxy gates server-action POSTs too |
| `GET /api/cron/purge-rooms` (no auth) | 401 ✔ |
| `GET /api/cron/purge-rooms` (wrong `Bearer`) | 401 ✔ |
| `POST /api/cron/purge-rooms` | 405 ✔ |
| `GET /api/health` | 200 (public by design) |
| `GET /auth/callback` (no `code`) | 307 → login with `error=auth_failed` ✔; `next=//evil.com` stripped ✔; `next=/\evil.com` preserved (L-1) |
| Direct unauthenticated RPC calls (anon key) | `get_room_snapshot` → **200 with full data (H-1)**; `submit_answer` → executes, `ROOM_NOT_FOUND` (M-1); `join_room`/`advance_room`/`create_room`/`reorder_questions`/`purge_expired_rooms` → correctly denied ✔ |
| Mobile 375×812 | Overflow on `/` and `/quizzes` (M-5); `/host/login`, `/play` clean |
| Failed network requests | None observed on any tested route |

Test artifacts: `.playwright-mcp/` (console/network logs), `mobile-quizzes-overflow.png`. A throwaway room (`769748`) was created via the service role to demonstrate H-1 and **deleted afterwards** (cleanup verified, `HTTP 204`).

## 9. Positive observations (worth preserving)

1. RLS enabled on all five tables with **zero** permissive policies except public quiz discovery (`init.sql:283-303`), and all table privileges revoked from `anon`/`authenticated`.
2. Host-only RPCs (`create_room`, `advance_room`, `reorder_questions`, `purge_expired_rooms`) are revoked from `anon`/`authenticated` and granted only to `service_role` (`init.sql:363-364, 905-906, 955-957, 975-976`).
3. Answer integrity is enforced in the database, not the client: `participants … for update` row lock, one-answer-per-question unique constraint, elapsed-time clamp, and the `correctIndex`/`explanation`/`breakdown` withheld until reveal in `get_room_snapshot` (invariant I9).
4. Optimistic concurrency (`version` + `STALE_VERSION`) prevents double-advance races.
5. Secret hygiene verified: `.env*` gitignored, no env file in git history, `SUPABASE_SECRET_KEY` absent from every client bundle, `server-only` guards on server modules.
6. OAuth callback signs out disallowed domains and never leaves a session behind (`src/app/auth/callback/route.ts:40-48`).
7. Proxy cookie refresh failures are swallowed without breaking the `getUser()` gate (`src/proxy.ts:43-45`).

## 10. Limitations

- **No authenticated session was available** (Google OAuth requires an approved-domain account I cannot complete in this environment), so the host dashboard, room-control UI, `/create`, `/edit/*`, the post-login `/play` flow and the `unauthorized_domain` path were **not exercised live**; those paths were verified by code review + unauthenticated negative tests.
- Realtime WebSocket RLS (H-4) was not directly confirmed against the hosted project — the commented-out `enable row level security` in the migration must be checked in the Supabase dashboard.
- Semgrep's Python-3.15 incompatibility forced a side venv; results are otherwise identical.

## 11. Recommended remediation order

1. **C-1 + H-3 together** (same function/client change) — restores the player flow without reopening the identity hole.
2. **H-1 + M-1 + M-2/M-6** — revoke the two anon RPC grants, add the auth check to `getSnapshot`, add rate limits.
3. **H-2** — introduce ownership (`created_by`) and enforce it in actions + RLS.
4. **M-3** — page-level re-auth; **M-4** — shared rate-limit store; **M-5** — responsive nav.
5. **H-4** — enable `realtime.messages` RLS and tighten presence writes; then the L-items.