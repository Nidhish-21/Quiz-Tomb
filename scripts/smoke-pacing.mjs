#!/usr/bin/env node
/**
 * Automated smoke test for the pacing / leaderboard / kick migration
 * (20261206120000_pacing_kicks.sql).
 *
 * Creates a throwaway quiz + auth users + rooms in whatever project
 * `.env.local` points at, runs all nine SMOKE.md scenarios through the real
 * RPCs, then deletes every artifact (rooms -> quiz -> users).
 *
 * Usage: node scripts/smoke-pacing.mjs
 * Requires: NEXT_PUBLIC_SUPABASE_URL, anon key, SUPABASE_SERVICE_ROLE_KEY.
 */

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const envFile = path.join(here, "..", ".env.local");

const env = {};
for (const line of fs.readFileSync(envFile, "utf8").split(/\r?\n/)) {
  const trimmed = line.trim();
  if (!trimmed || trimmed.startsWith("#")) continue;
  const eq = trimmed.indexOf("=");
  if (eq === -1) continue;
  env[trimmed.slice(0, eq).trim()] = trimmed
    .slice(eq + 1)
    .trim()
    .replace(/^["']|["']$/g, "");
}

const BASE = (env.NEXT_PUBLIC_SUPABASE_URL || "").replace(/\/$/, "");
const ANON =
  env.NEXT_PUBLIC_SUPABASE_ANON_KEY || env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
const SERVICE = env.SUPABASE_SERVICE_ROLE_KEY;

if (!BASE || !ANON || !SERVICE) {
  console.error("Missing Supabase env vars in .env.local");
  process.exit(1);
}

const UA = "node/22";
const authHeaders = (key, token) => ({
  "User-Agent": UA,
  apikey: key,
  Authorization: `Bearer ${token || key}`,
  "Content-Type": "application/json",
});

async function http(
  urlPath,
  { method = "GET", key = SERVICE, token, body, prefer } = {},
) {
  const res = await fetch(`${BASE}${urlPath}`, {
    method,
    headers: {
      ...authHeaders(key, token),
      ...(prefer ? { Prefer: prefer } : {}),
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const text = await res.text();
  let json = null;
  try {
    json = text ? JSON.parse(text) : null;
  } catch {
    /* non-JSON error body */
  }
  return { status: res.status, ok: res.ok, json, text };
}

const rpc = (name, args, opts = {}) =>
  http(`/rest/v1/rpc/${name}`, { method: "POST", body: args, ...opts });

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

const results = [];
function check(name, condition, detail = "") {
  results.push({ name, ok: Boolean(condition), detail });
  console.log(`${condition ? "✅" : "❌"} ${name}${detail ? ` — ${detail}` : ""}`);
  if (!condition) throw new Error(`FAILED: ${name}${detail ? ` (${detail})` : ""}`);
}

const createdRooms = [];
let quizId = null;
const userIds = [];
const stamp = Date.now().toString(36);

async function makeUser(tag) {
  const email = `iris-smoke-${stamp}-${tag}@example.com`;
  const password = `Smoke!${Math.random().toString(36).slice(2, 12)}Aa1`;
  const created = await http("/auth/v1/admin/users", {
    method: "POST",
    body: { email, password, email_confirm: true },
  });
  if (!created.ok) throw new Error(`create user ${tag}: ${created.text}`);
  userIds.push(created.json.id);
  const signin = await http(`/auth/v1/token?grant_type=password`, {
    method: "POST",
    key: ANON,
    body: { email, password },
  });
  if (!signin.ok) throw new Error(`signin ${tag}: ${signin.text}`);
  const claims = JSON.parse(
    Buffer.from(signin.json.access_token.split(".")[1], "base64url").toString("utf8"),
  );
  console.log(
    `  user ${tag}: role=${claims.role} sub_matches=${claims.sub === created.json.id}`,
  );
  return { id: created.json.id, token: signin.json.access_token };
}

async function seedQuiz() {
  const quiz = await http("/rest/v1/quizzes", {
    method: "POST",
    body: {
      slug: `smoke-pacing-${stamp}`,
      title: "IRIS smoke test (auto-delete)",
      description: "Temporary quiz created by scripts/smoke-pacing.mjs",
      category: "fun_trivia",
      cover_theme: "midnight_purple",
      visibility: "unlisted",
      auto_advance: true,
    },
    prefer: "return=representation",
  });
  if (!quiz.ok) throw new Error(`seed quiz: ${quiz.text}`);
  quizId = quiz.json[0].id;

  const questions = [
    { position: 0, prompt: "Smoke q0: pick A", correct_index: 0 },
    { position: 1, prompt: "Smoke q1: pick B", correct_index: 1 },
    { position: 2, prompt: "Smoke q2: pick C", correct_index: 2 },
  ];
  for (const q of questions) {
    const row = await http("/rest/v1/questions", {
      method: "POST",
      body: {
        quiz_id: quizId,
        position: q.position,
        prompt: q.prompt,
        options: ["Alpha", "Bravo", "Charlie", "Delta"],
        correct_index: q.correct_index,
        explanation: "smoke",
        timer_seconds: 5,
        points_multiplier: 1,
      },
    });
    if (!row.ok) throw new Error(`seed question p${q.position}: ${row.text}`);
  }
}

async function createRoom({
  autoAdvance = null,
  showAnswers = true,
  gap = 5,
  qSeconds = null,
} = {}) {
  const args = {
    p_quiz_id: quizId,
    p_show_answers: showAnswers,
    p_inter_question_seconds: gap,
    p_question_seconds: qSeconds,
  };
  if (autoAdvance !== null) args.p_auto_advance = autoAdvance;
  const res = await rpc("create_room", args);
  if (!res.ok) throw new Error(`create_room: ${res.text}`);
  createdRooms.push(res.json.code);
  return res.json;
}

const join = async (code, user, name) => {
  const res = await rpc(
    "join_room",
    { p_code: code, p_display_name: name, p_user_id: user.id, p_session_token: null },
    { key: ANON, token: user.token },
  );
  if (!res.ok) throw new Error(`join_room: ${res.text}`);
  return { ...res.json, token: user.token, userId: user.id };
};

const snapshot = async (code, token = null) => {
  const res = await rpc("get_room_snapshot", { p_code: code, p_session_token: token });
  if (!res.ok) throw new Error(`snapshot: ${res.text}`);
  return res.json;
};

const advance = async (code, version, action) => {
  const res = await rpc("advance_room", {
    p_code: code,
    p_expected_version: version,
    p_action: action,
  });
  if (!res.ok) throw new Error(`advance_room ${action}: ${res.text}`);
  return res.json;
};

const tick = (code) => rpc("tick_room", { p_code: code });

async function waitFor(code, predicate, { timeout = 15000, doTick = true } = {}) {
  const started = Date.now();
  const history = [];
  while (Date.now() - started < timeout) {
    if (doTick) await tick(code);
    const snap = await snapshot(code);
    const step = `${snap.room.status}:${snap.room.currentQuestionIndex}`;
    if (history[history.length - 1] !== step) history.push(step);
    if (predicate(snap)) return { snap, history };
    await sleep(250);
  }
  throw new Error(`timeout waiting; history=${history.join(" -> ")}`);
}

const answer = async (code, player, selectedIndex) => {
  const snap = await snapshot(code, player.sessionToken);
  const res = await rpc(
    "submit_answer",
    {
      p_code: code,
      p_session_token: player.sessionToken,
      p_question_id: snap.question.id,
      p_selected_index: selectedIndex,
    },
    { key: ANON, token: player.token },
  );
  return res;
};

async function main() {
  console.log(`\nTarget: ${BASE}`);
  console.log("Creating throwaway quiz + users...\n");
  await seedQuiz();
  const alice = await makeUser("a");
  const bob = await makeUser("b");

  // ---------- S6: quiz default inherited, per-room override wins ----------
  const inherited = await createRoom();
  check(
    "S6 quiz default inherited",
    inherited.auto_advance === true &&
      inherited.show_answers === true &&
      inherited.inter_question_seconds === 5 &&
      inherited.question_seconds === null,
    `auto=${inherited.auto_advance} show=${inherited.show_answers} gap=${inherited.inter_question_seconds} qsec=${inherited.question_seconds}`,
  );
  const overridden = await createRoom({ autoAdvance: false });
  check("S6 per-room override wins", overridden.auto_advance === false);

  // ---------- S1: auto-advance with no host click ----------
  const auto = await createRoom({ autoAdvance: true, gap: 1, qSeconds: 5 });
  const aliceAuto = await join(auto.code, alice, "Alice");
  await advance(auto.code, 0, "start");
  const answered = await answer(auto.code, aliceAuto, 0);
  check("S1 answer accepted", answered.ok, `HTTP ${answered.status} ${answered.text.slice(0, 160)}`);

  const reveal = await waitFor(
    auto.code,
    (s) => s.room.status === "reveal",
    { timeout: 12000 },
  );
  check("S1 auto reveals after timer", reveal.snap.room.status === "reveal");
  check(
    "S1 reveal timestamp exposed",
    typeof reveal.snap.room.revealedAt === "string",
    reveal.snap.room.revealedAt,
  );

  const nextQ = await waitFor(
    auto.code,
    (s) => s.room.status === "question" && s.room.currentQuestionIndex === 1,
    { timeout: 12000 },
  );
  const autoPath = [...reveal.history, ...nextQ.history];
  check(
    "S1 auto advances to next question",
    nextQ.snap.room.status === "question" && nextQ.snap.room.currentQuestionIndex === 1,
    nextQ.history.join(" -> "),
  );
  check(
    "S1 leaderboard never on auto path",
    !autoPath.some((step) => step.startsWith("leaderboard")),
    autoPath.slice(-6).join(" -> "),
  );

  // ---------- S2/S8/S9: manual waits, hidden answer key, no leaderboard ----------
  const manual = await createRoom({ autoAdvance: false, gap: 1, qSeconds: 5 });
  const bobManual = await join(manual.code, bob, "Bob");
  await advance(manual.code, 0, "start");

  const stillRunning = Date.now() + 7000;
  let manualHistory = [];
  while (Date.now() < stillRunning) {
    await tick(manual.code);
    const snap = await snapshot(manual.code);
    const step = `${snap.room.status}:${snap.room.currentQuestionIndex}`;
    if (manualHistory[manualHistory.length - 1] !== step) manualHistory.push(step);
    await sleep(300);
  }
  check(
    "S9 manual mode waits for the host",
    manualHistory.length === 1 && manualHistory[0] === "question:0",
    manualHistory.join(" -> "),
  );

  const beforeReveal = await snapshot(manual.code, bobManual.sessionToken);
  check(
    "S8 answer key withheld before reveal",
    beforeReveal.question.correctIndex === null &&
      beforeReveal.question.explanation === null &&
      beforeReveal.question.breakdown === null,
    `correct=${beforeReveal.question.correctIndex}`,
  );

  const manualVersion = beforeReveal.room.version;
  await advance(manual.code, manualVersion, "reveal");
  const afterReveal = await snapshot(manual.code, bobManual.sessionToken);
  check(
    "S8 answer key visible after reveal",
    afterReveal.question.correctIndex === 0 && Boolean(afterReveal.question.breakdown),
    `correct=${afterReveal.question.correctIndex}`,
  );

  await advance(manual.code, afterReveal.room.version, "next");
  const afterNext = await snapshot(manual.code);
  check(
    "S2 next without leaderboard",
    afterNext.room.status === "question" && afterNext.room.currentQuestionIndex === 1,
    `${afterNext.room.status}:${afterNext.room.currentQuestionIndex}`,
  );

  // ---------- S3: skip straight from question ----------
  await advance(manual.code, afterNext.room.version, "next");
  const afterSkip = await snapshot(manual.code);
  check(
    "S3 skip from question",
    afterSkip.room.status === "question" && afterSkip.room.currentQuestionIndex === 2,
    `${afterSkip.room.status}:${afterSkip.room.currentQuestionIndex}`,
  );

  // ---------- S4/S5: kick mid-question, room-scoped ban ----------
  const kickRoom = await createRoom({ autoAdvance: false, gap: 1, qSeconds: 5 });
  const aliceKick = await join(kickRoom.code, alice, "Alice");
  await join(kickRoom.code, bob, "Bob");
  await advance(kickRoom.code, 0, "start");
  const kickAnswer = await answer(kickRoom.code, aliceKick, 0);
  check("S4 kicked player answered first", kickAnswer.ok);

  const beforeKick = await snapshot(kickRoom.code);
  check(
    "S4 both players counted before kick",
    beforeKick.room.participantCount === 2 && beforeKick.room.answeredCount === 1,
    `players=${beforeKick.room.participantCount} answered=${beforeKick.room.answeredCount}`,
  );

  const kickedAt = new Date().toISOString();
  const kick = await http(
    `/rest/v1/participants?id=eq.${aliceKick.participantId}`,
    { method: "PATCH", body: { kicked_at: kickedAt } },
  );
  check("S4 kick applied", kick.ok, `HTTP ${kick.status}`);

  const afterKick = await snapshot(kickRoom.code);
  check(
    "S4 kicked player leaves every count",
    afterKick.room.participantCount === 1 && afterKick.room.answeredCount === 0,
    `players=${afterKick.room.participantCount} answered=${afterKick.room.answeredCount}`,
  );

  const kickedAnswer = await answer(kickRoom.code, aliceKick, 1).catch((err) => ({
    ok: false,
    text: String(err),
  }));
  check(
    "S4 kicked session can no longer answer",
    !kickedAnswer.ok && String(kickedAnswer.json?.message ?? kickedAnswer.text).includes("INVALID_SESSION"),
    kickedAnswer.json?.message ?? "",
  );

  await advance(kickRoom.code, afterKick.room.version, "reveal");
  const revealedKick = await snapshot(kickRoom.code);
  check(
    "S4 kicked player absent from leaderboard",
    revealedKick.leaderboard.length === 1 && revealedKick.leaderboard[0].name === "Bob",
    revealedKick.leaderboard.map((row) => row.name).join(","),
  );
  check(
    "S4 kicked player absent from breakdown",
    revealedKick.question.breakdown.every((bucket) => bucket.count === 0),
    JSON.stringify(revealedKick.question.breakdown),
  );

  const rejoin = await rpc(
    "join_room",
    { p_code: kickRoom.code, p_display_name: "Alice", p_user_id: alice.id, p_session_token: aliceKick.sessionToken },
    { key: ANON, token: alice.token },
  );
  check(
    "S5 kicked token blocked in this room",
    !rejoin.ok && rejoin.json?.message === "ROOM_BANNED",
    rejoin.json?.message ?? rejoin.text,
  );

  const otherRoom = await createRoom({ autoAdvance: false });
  const elsewhere = await rpc(
    "join_room",
    { p_code: otherRoom.code, p_display_name: "Alice", p_user_id: alice.id, p_session_token: null },
    { key: ANON, token: alice.token },
  );
  check("S5 same account joins a different room", elsewhere.ok);

  // ---------- S7: timer bounds + room override is the real limit ----------
  const bounds = [
    { timer: 4, expectOk: false },
    { timer: 301, expectOk: false },
    { timer: 5, expectOk: true },
    { timer: 300, expectOk: true },
  ];
  for (let i = 0; i < bounds.length; i += 1) {
    const { timer, expectOk } = bounds[i];
    const res = await http("/rest/v1/questions", {
      method: "POST",
      body: {
        quiz_id: quizId,
        position: 10 + i,
        prompt: `Smoke bounds ${timer}s`,
        options: ["Alpha", "Bravo", "Charlie", "Delta"],
        correct_index: 0,
        explanation: "",
        timer_seconds: timer,
        points_multiplier: 1,
      },
    });
    check(
      `S7 question timer ${timer}s ${expectOk ? "accepted" : "rejected"}`,
      expectOk ? res.ok : !res.ok,
      `HTTP ${res.status}`,
    );
  }

  const override = await createRoom({ autoAdvance: false, gap: 1, qSeconds: 60 });
  const aliceOverride = await join(override.code, alice, "Alice");
  await advance(override.code, 0, "start");
  await sleep(6200);
  const lateAnswer = await answer(override.code, aliceOverride, 0);
  check(
    "S7 60s override keeps a 5s question open",
    lateAnswer.ok && lateAnswer.json.responseMs > 5000,
    `HTTP ${lateAnswer.status} responseMs=${lateAnswer.json?.responseMs}`,
  );
  const overrideSnap = await snapshot(override.code);
  check(
    "S7 snapshot reports effective timer",
    overrideSnap.question.timerSeconds === 60,
    `timer=${overrideSnap.question.timerSeconds}`,
  );
}

let failure = null;
try {
  await main();
} catch (err) {
  failure = err;
} finally {
  console.log("\nCleaning up throwaway artifacts...");
  for (const code of createdRooms) {
    const res = await http(`/rest/v1/rooms?code=eq.${code}`, { method: "DELETE" });
    console.log(`  room ${code}: ${res.ok ? "deleted" : `FAILED (${res.status})`}`);
  }
  if (quizId) {
    const res = await http(`/rest/v1/quizzes?id=eq.${quizId}`, { method: "DELETE" });
    console.log(`  quiz: ${res.ok ? "deleted" : `FAILED (${res.status})`}`);
  }
  for (const id of userIds) {
    const res = await http(`/auth/v1/admin/users/${id}`, { method: "DELETE" });
    console.log(`  user ${id.slice(0, 8)}…: ${res.ok ? "deleted" : `FAILED (${res.status})`}`);
  }
}

const passed = results.filter((row) => row.ok).length;
console.log(`\n${passed}/${results.length} checks passed.`);
if (failure) {
  console.error(`\nSMOKE TEST FAILED: ${failure.message}`);
  process.exitCode = 1;
} else {
  console.log("SMOKE TEST PASSED — all nine scenarios green.");
}
