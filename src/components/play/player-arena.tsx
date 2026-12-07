"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { ArrowLeft } from "lucide-react";
import { usePlayerSession } from "@/hooks/use-player-session";
import { useRoomChannel } from "@/hooks/use-room-channel";
import { useServerClock } from "@/hooks/use-server-clock";
import { useCountdown } from "@/hooks/use-countdown";
import { joinRoom, getSnapshot } from "@/actions/play";
import { tickRoom } from "@/actions/rooms";
import { submitAnswer } from "@/actions/answers";
import { POLLING } from "@/lib/constants";
import { nextPacingTarget } from "@/lib/pacing";
import { cn, formatScore, ordinal } from "@/lib/utils";
import type {
  LeaderboardEntry,
  PresenceMeta,
  RealtimeEvent,
  RoomPublicInfo,
  RoomSnapshot,
  SubmitAnswerResult,
} from "@/lib/types";
import { JoinForm } from "./join-form";
import { PlayerLobby } from "./player-lobby";
import { QuestionCard } from "./question-card";
import { CountdownBar } from "./countdown-bar";
import { FinalPodium } from "./final-podium";
import { useToast } from "@/components/ui/toast";

type OptionIndex = 0 | 1 | 2 | 3;

export interface PlayerArenaProps {
  code: string;
  info: RoomPublicInfo;
  /** Display name seeded from the signed-in Google profile. */
  playerName?: string;
  /** Google account the player is signed in with. */
  accountEmail?: string | null;
}

export function PlayerArena({ code, info, playerName, accountEmail }: PlayerArenaProps) {
  const router = useRouter();
  const { toast } = useToast();
  const reduced = useReducedMotion();
  const { session, save, clear } = usePlayerSession(code);
  const { offsetMs, syncFrom } = useServerClock();

  const [snapshot, setSnapshot] = useState<RoomSnapshot | null>(null);
  const [entered, setEntered] = useState(false);
  const [joining, setJoining] = useState(false);
  const [joinError, setJoinError] = useState<string | null>(null);
  const [chosen, setChosen] = useState<{ questionId: string; index: OptionIndex } | null>(null);
  const [feedback, setFeedback] = useState<SubmitAnswerResult | null>(null);
  const [closedReason, setClosedReason] = useState<"expired" | "closed_by_host" | null>(null);
  const [kicked, setKicked] = useState(false);
  const [players, setPlayers] = useState<PresenceMeta[]>([]);
  // Floating "+points" popup: { id } re-keys the animation on every award.
  const [pointsPopup, setPointsPopup] = useState<{ id: number; points: number } | null>(null);
  const popupIdRef = useRef(0);
  const bootedRef = useRef(false);
  // Skip re-renders when a poll returns the same JSON (heartbeat-friendly).
  const lastSignatureRef = useRef<string>("");
  // A stable presence join timestamp for this client (no render-time ref access).
  const [joinedAt] = useState(() => new Date().toISOString());

  const status = snapshot?.room.status ?? info.status;
  const question = snapshot?.question ?? null;
  const me = snapshot?.me ?? null;
  const leaderboard = snapshot?.leaderboard ?? [];

  const { remainingMs, expired } = useCountdown(question?.endsAt ?? null, offsetMs);

  const presence = useMemo(() => {
    if (!session) return null;
    return {
      role: "player" as const,
      name: session.displayName,
      participantId: session.participantId,
      joinedAt,
    };
  }, [session, joinedAt]);

  const applySnapshot = useCallback((next: RoomSnapshot) => {
    // Include only the fields that drive UI; version alone would churn, and
    // `me`/leaderboard aside the question object is the heavy part.
    const signature = JSON.stringify({
      room: next.room,
      question: next.question,
      me: next.me,
      leaderboard: next.leaderboard,
    });
    if (signature === lastSignatureRef.current) return;
    lastSignatureRef.current = signature;
    setSnapshot(next);
  }, []);

  const fetchSnapshot = useCallback(async () => {
    const result = await getSnapshot({ code, sessionToken: session?.sessionToken });
    if (!result.ok) return;

    // A token that suddenly resolves to nobody means the host removed us while
    // we were disconnected: the room-scoped ban is authoritative.
    if (session?.sessionToken && entered && result.data.me === null && result.data.room.status !== "finished") {
      setKicked(true);
      clear();
      return;
    }
    applySnapshot(result.data);
  }, [applySnapshot, clear, code, entered, session?.sessionToken]);

  // ---------- Join / reconnect ----------
  const reconnect = useCallback(
    async (token: string) => {
      setJoining(true);
      const result = await joinRoom({ code, displayName: session?.displayName ?? "", sessionToken: token });
      setJoining(false);
      if (result.ok) {
        setEntered(true);
        setJoinError(null);
        await fetchSnapshot();
        return;
      }
      if (result.code === "ROOM_BANNED") {
        setKicked(true);
        clear();
        return;
      }
      if (result.code === "ROOM_EXPIRED" || result.code === "ROOM_NOT_FOUND") {
        setClosedReason("expired");
        clear();
        return;
      }
      clear();
      setJoinError(result.error);
    },
    [code, clear, fetchSnapshot, session?.displayName],
  );

  const join = useCallback(
    async (name: string) => {
      setJoining(true);
      setJoinError(null);
      const result = await joinRoom({ code, displayName: name });
      setJoining(false);
      if (result.ok) {
        save(result.data);
        setEntered(true);
        await fetchSnapshot();
        return;
      }
      if (result.code === "ROOM_BANNED") {
        setKicked(true);
        return;
      }
      setJoinError(result.error);
    },
    [code, fetchSnapshot, save],
  );

  // Auto-reconnect once a stored token is present.
  useEffect(() => {
    if (bootedRef.current) return;
    bootedRef.current = true;
    // Async bootstrap: the run() helpers intentionally set join state.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (session?.sessionToken) void reconnect(session.sessionToken);
  }, [reconnect, session?.sessionToken]);

  // ---------- Channel ----------
  const onEvent = useCallback(
    (event: RealtimeEvent) => {
      if (event.event === "ROOM_CLOSED") {
        setClosedReason(event.payload.reason);
        return;
      }
      if (event.event === "PARTICIPANT_KICKED" && event.payload.participantId === session?.participantId) {
        setKicked(true);
        clear();
        return;
      }
      void fetchSnapshot();
    },
    [clear, fetchSnapshot, session?.participantId],
  );

  const { connected, resubscribed } = useRoomChannel({
    code,
    role: "player",
    presence,
    onEvent,
    onPresence: setPlayers,
  });

  // Resync right after (re)subscribe, and when reconnect counter grows.
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (resubscribed > 0 && entered) void fetchSnapshot();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [resubscribed]);

  // Polling fallback while disconnected (SPEC §6.7).
  useEffect(() => {
    if (!entered || connected || kicked) return;
    const id = window.setInterval(() => void fetchSnapshot(), POLLING.snapshotMs);
    const onVisible = () => {
      if (document.visibilityState === "visible") void fetchSnapshot();
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      window.clearInterval(id);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [entered, connected, kicked, fetchSnapshot]);

  // Heartbeat while connected: 12s keeps last_seen_at fresh for the host roster
  // without hammering get_room_snapshot (and the per-IP snapshot limiter).
  useEffect(() => {
    if (!entered || !connected || kicked) return;
    const id = window.setInterval(() => {
      if (document.visibilityState === "visible") void fetchSnapshot();
    }, POLLING.heartbeatMs);
    return () => window.clearInterval(id);
  }, [entered, connected, kicked, fetchSnapshot]);

  // Auto-advance: every player helps drive the room clock while it's their turn.
  // The server locks the row and rate-limits to one transition per second/room.
  useEffect(() => {
    if (!entered || kicked) return;
    if (!snapshot?.room.autoAdvance) return;
    if (status !== "question" && status !== "reveal") return;

    let active = true;
    const run = async () => {
      if (document.visibilityState === "hidden") return;
      const result = await tickRoom(code);
      if (!active || !result.ok) return;
      if (result.data.changed) await fetchSnapshot();
    };
    void run();
    const id = window.setInterval(() => void run(), POLLING.tickMs);
    return () => {
      active = false;
      window.clearInterval(id);
    };
  }, [code, entered, kicked, fetchSnapshot, snapshot?.room.autoAdvance, status]);

  // Reset per-question transient state whenever the live question changes.
  useEffect(() => {
    if (!question) return;
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setChosen((prev) => (prev && prev.questionId === question.id ? prev : null));
    setFeedback(null);
    syncFrom(question.startedAt);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [question?.id, question?.startedAt]);

  const timeUp =
    expired && status === "question" && chosen === null && !snapshot?.room.autoAdvance;

  // Mirror tick_room for the "Waiting for the host…" / "Next in Xs" banner.
  const pacing = useMemo(() => {
    const room = snapshot?.room;
    if (!room) return null;
    return nextPacingTarget({
      status: room.status,
      autoAdvance: room.autoAdvance,
      showAnswers: room.showAnswers,
      questionEndsAt: question?.endsAt ?? null,
      revealedAt: room.revealedAt,
      interQuestionSeconds: room.interQuestionSeconds,
    });
  }, [snapshot?.room, question?.endsAt]);

  const { remainingSeconds: pacingSeconds } = useCountdown(pacing?.at ?? null, offsetMs);
  const autoWaitLabel =
    pacing && (status === "question" || status === "reveal") && expired
      ? pacingSeconds > 0
        ? pacing.kind === "reveal"
          ? `Revealing in ${pacingSeconds}s`
          : `Next question in ${pacingSeconds}s`
        : "Advancing…"
      : null;
  const waitLabel =
    autoWaitLabel ?? (expired && status === "question" ? "Waiting for the host…" : null);

  // ---------- Answering ----------
  const onSelect = useCallback(
    async (index: OptionIndex) => {
      if (!question || !session?.sessionToken || chosen) return;
      setChosen({ questionId: question.id, index });
      const result = await submitAnswer({
        code,
        sessionToken: session.sessionToken,
        questionId: question.id,
        selectedIndex: index,
      });
      if (result.ok) {
        setFeedback(result.data);
        // Floating "+points" celebration for a scoring answer.
        if (result.data.pointsAwarded > 0) {
          popupIdRef.current += 1;
          setPointsPopup({ id: popupIdRef.current, points: result.data.pointsAwarded });
        }
        await fetchSnapshot();
        return;
      }
      if (result.code === "ALREADY_ANSWERED") {
        await fetchSnapshot();
        return;
      }
      if (result.code === "TOO_LATE") {
        setChosen(null);
        return;
      }
      setChosen(null);
      toast({ tone: "error", title: "Answer not sent", description: result.error });
    },
    [chosen, code, fetchSnapshot, question, session, toast],
  );

  // ---------- Kicked (this room only) ----------
  if (kicked) {
    return (
      <div className="surface w-full max-w-md p-8 text-center">
        <h1 className="font-display text-2xl font-semibold">Removed from this room</h1>
        <p className="mt-3 text-sm text-mist-400">
          The host removed you from this room. This ban applies only here — you can still join any
          other room.
        </p>
        <Link
          href="/play"
          className="btn-sheen mt-6 inline-flex h-12 items-center gap-2 rounded-full bg-gradient-flux px-6 text-sm font-semibold text-white shadow-glow-flux"
        >
          <ArrowLeft className="h-4 w-4" />
          Join another room
        </Link>
      </div>
    );
  }

  // ---------- Closed ----------
  if (closedReason) {
    return (
      <div className="surface w-full max-w-md p-8 text-center">
        <h1 className="font-display text-2xl font-semibold">This room has closed.</h1>
        <p className="mt-3 text-sm text-mist-400">
          {closedReason === "closed_by_host" ? "The host closed this room." : "The room expired."}
        </p>
        <Link
          href="/play"
          className="btn-sheen mt-6 inline-flex h-12 items-center gap-2 rounded-full bg-gradient-flux px-6 text-sm font-semibold text-white shadow-glow-flux"
        >
          <ArrowLeft className="h-4 w-4" />
          Join another room
        </Link>
      </div>
    );
  }

  const body = (() => {
    if (!entered) {
      return (
        <JoinForm
          quizTitle={snapshot?.quiz.title ?? info.quizTitle}
          category={snapshot?.quiz.category ?? info.category}
          code={code}
          loading={joining}
          error={joinError}
          defaultName={playerName}
          accountEmail={accountEmail}
          onJoin={(name) => void join(name)}
        />
      );
    }

    if (status === "lobby") {
      return (
        <PlayerLobby
          quizTitle={snapshot?.quiz.title ?? info.quizTitle}
          category={snapshot?.quiz.category ?? info.category}
          displayName={session?.displayName ?? ""}
          participantCount={snapshot!.room.participantCount ?? info.participantCount}
          connected={connected}
          players={players}
        />
      );
    }

    if (status === "question" && question) {
      return (
        <div className="relative w-full max-w-lg">
          {waitLabel ? (
            <p className="mb-3 rounded-full border border-flux-400/25 bg-flux-400/10 px-4 py-2 text-center text-sm text-flux-400">
              {waitLabel}
            </p>
          ) : null}
          {/* Smooth slide between questions */}
          <AnimatePresence mode="wait" initial={false}>
            <motion.div
              key={question.id}
              initial={reduced ? { opacity: 0 } : { opacity: 0, x: 28 }}
              animate={{ opacity: 1, x: 0 }}
              exit={reduced ? { opacity: 0 } : { opacity: 0, x: -28 }}
              transition={{ duration: reduced ? 0 : 0.22, ease: [0.16, 1, 0.3, 1] }}
            >
              <QuestionCard
                questionNumber={snapshot!.room.currentQuestionIndex + 1}
                totalQuestions={snapshot!.room.totalQuestions}
                prompt={question.prompt}
                imageUrl={question.imageUrl}
                options={question.options}
                timerSeconds={question.timerSeconds}
                pointsMultiplier={question.pointsMultiplier}
                correctIndex={question.correctIndex}
                explanation={question.explanation}
                breakdown={question.breakdown}
                revealed={false}
                chosenIndex={chosen?.index ?? null}
                timeUp={timeUp}
                submitting={false}
                feedback={feedback}
                onSelect={(index) => void onSelect(index)}
                timer={<CountdownBar remainingMs={remainingMs} totalMs={question.timerSeconds * 1000} />}
              />
            </motion.div>
          </AnimatePresence>

          {/* Floating "+points" popup */}
          <div className="pointer-events-none absolute -top-2 left-1/2 h-0 w-0">
            <AnimatePresence>
              {pointsPopup ? (
                <motion.span
                  key={pointsPopup.id}
                  initial={reduced ? { opacity: 0 } : { opacity: 0, y: 6, scale: 0.85 }}
                  animate={reduced ? { opacity: 1 } : { opacity: 1, y: -34, scale: 1 }}
                  exit={reduced ? { opacity: 0 } : { opacity: 0, y: -56, scale: 0.95 }}
                  transition={{ duration: reduced ? 0.15 : 0.95, ease: [0.16, 1, 0.3, 1] }}
                  onAnimationComplete={() => setPointsPopup(null)}
                  className="mono-code absolute left-1/2 -translate-x-1/2 whitespace-nowrap text-lg font-bold text-flux-400 drop-shadow-[0_2px_10px_rgba(232,121,249,0.5)]"
                >
                  +{formatScore(pointsPopup.points)}
                </motion.span>
              ) : null}
            </AnimatePresence>
          </div>
        </div>
      );
    }

    if ((status === "reveal" || status === "leaderboard") && question) {
      return (
        <div className="w-full max-w-lg">
          {autoWaitLabel ? (
            <p className="mb-3 rounded-full border border-flux-400/25 bg-flux-400/10 px-4 py-2 text-center text-sm text-flux-400">
              {autoWaitLabel}
            </p>
          ) : null}
          <AnimatePresence mode="wait" initial={false}>
            <motion.div
              key={question.id}
              initial={reduced ? { opacity: 0 } : { opacity: 0, x: 28 }}
              animate={{ opacity: 1, x: 0 }}
              exit={reduced ? { opacity: 0 } : { opacity: 0, x: -28 }}
              transition={{ duration: reduced ? 0 : 0.22, ease: [0.16, 1, 0.3, 1] }}
            >
              <QuestionCard
                questionNumber={snapshot!.room.currentQuestionIndex + 1}
                totalQuestions={snapshot!.room.totalQuestions}
                prompt={question.prompt}
                imageUrl={question.imageUrl}
                options={question.options}
                timerSeconds={question.timerSeconds}
                pointsMultiplier={question.pointsMultiplier}
                correctIndex={question.correctIndex}
                explanation={question.explanation}
                breakdown={question.breakdown}
                revealed
                chosenIndex={chosen?.index ?? null}
                timeUp={false}
                submitting={false}
                feedback={feedback}
                onSelect={() => undefined}
                timer={
                  <p className="mono-code text-xs tracking-[0.28em] text-flux-400/80">
                    {status === "leaderboard" ? "LEADERBOARD" : "REVEAL"} ·{" "}
                    {snapshot!.room.currentQuestionIndex + 1}/{snapshot!.room.totalQuestions}
                  </p>
                }
              />
            </motion.div>
          </AnimatePresence>
          <PlayerScoreBar
            score={me?.score ?? 0}
            rank={me?.rank ?? 0}
            participantCount={snapshot!.room.participantCount}
          />
          <LeaderboardList leaderboard={leaderboard} meName={me?.displayName ?? null} />
        </div>
      );
    }

    if (status === "finished") {
      const podium = leaderboard.slice(0, 3);
      return (
        <div className="w-full max-w-lg">
          <FinalPodium
            podium={podium}
            leaderboard={leaderboard}
            me={me ? { displayName: me.displayName, score: me.score, rank: me.rank } : null}
            onPlayAgain={() => {
              router.push("/play");
            }}
          />
        </div>
      );
    }

    return (
      <div className="surface w-full max-w-md p-6 text-center text-sm text-mist-400">
        Connecting to the room…
      </div>
    );
  })();

  return (
    <AnimatePresence mode="wait" initial={false}>
      <motion.div
        key={entered ? status : "join"}
        initial={{ opacity: 0, y: reduced ? 0 : 8 }}
        animate={{ opacity: 1, y: 0 }}
        exit={{ opacity: 0, y: reduced ? 0 : -6 }}
        transition={{ duration: reduced ? 0 : 0.18 }}
        className="flex w-full flex-1 items-center justify-center px-4 py-6"
      >
        {body}
      </motion.div>
    </AnimatePresence>
  );
}

function PlayerScoreBar({ score, rank, participantCount }: { score: number; rank: number; participantCount: number }) {
  return (
    <div className="surface mt-4 flex items-center justify-between rounded-card px-5 py-4">
      <div>
        <p className="text-xs tracking-[0.18em] text-mist-400 uppercase">Score</p>
        <p className="font-display text-2xl font-semibold text-flux-400">{formatScore(score)}</p>
      </div>
      <p className="text-sm text-mist-400">
        You&apos;re <span className="font-semibold text-mist-100">{rank > 0 ? ordinal(rank) : "—"}</span>
        {participantCount > 0 ? ` of ${participantCount}` : ""}
      </p>
    </div>
  );
}

function LeaderboardList({
  leaderboard,
  meName,
}: {
  leaderboard: LeaderboardEntry[];
  meName: string | null;
}) {
  const reduced = useReducedMotion();
  if (leaderboard.length === 0) return null;

  const topScore = Math.max(1, ...leaderboard.map((entry) => entry.score));

  return (
    <div className="surface mt-4 rounded-card p-4">
      <h3 className="text-xs tracking-[0.18em] text-mist-400 uppercase">Top players</h3>
      <ol className="mt-3 space-y-1.5">
        {leaderboard.map((entry) => {
          const isMe = meName !== null && entry.name === meName;
          return (
            <motion.li
              key={entry.name}
              layout={!reduced}
              transition={
                reduced
                  ? { duration: 0.001 }
                  : { type: "spring", stiffness: 380, damping: 30 }
              }
              className={cn(
                "relative flex items-center justify-between overflow-hidden rounded-xl px-3 py-2 text-sm",
                isMe ? "bg-flux-400/10 text-flux-400" : "text-mist-400",
              )}
            >
              {/* Rank bar: width animates as scores move. */}
              <motion.span
                aria-hidden
                className={cn("absolute inset-y-0 left-0 rounded-xl", isMe ? "bg-flux-400/15" : "bg-mist-100/5")}
                initial={false}
                animate={{ width: `${(entry.score / topScore) * 100}%` }}
                transition={reduced ? { duration: 0.001 } : { duration: 0.45, ease: [0.16, 1, 0.3, 1] }}
              />
              <span className="relative flex items-center gap-2.5">
                <span className="mono-code w-5 text-right font-semibold">{entry.rank}</span>
                <span className="text-mist-100">{entry.name}</span>
              </span>
              <span className="relative font-semibold text-mist-100">{formatScore(entry.score)}</span>
            </motion.li>
          );
        })}
      </ol>
    </div>
  );
}