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
import { submitAnswer } from "@/actions/answers";
import { POLLING } from "@/lib/constants";
import { cn, formatScore, ordinal } from "@/lib/utils";
import type { LeaderboardEntry, RealtimeEvent, RoomPublicInfo, RoomSnapshot, SubmitAnswerResult } from "@/lib/types";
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
  const bootedRef = useRef(false);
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

  const fetchSnapshot = useCallback(async () => {
    const result = await getSnapshot({ code, sessionToken: session?.sessionToken });
    if (result.ok) setSnapshot(result.data);
  }, [code, session?.sessionToken]);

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
      void fetchSnapshot();
    },
    [fetchSnapshot],
  );

  const { connected, resubscribed } = useRoomChannel({ code, role: "player", presence, onEvent });

  // Resync right after (re)subscribe, and when reconnect counter grows.
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (resubscribed > 0 && entered) void fetchSnapshot();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [resubscribed]);

  // Polling fallback while disconnected (SPEC §6.7).
  useEffect(() => {
    if (!entered || connected) return;
    const id = window.setInterval(() => void fetchSnapshot(), POLLING.snapshotMs);
    const onVisible = () => {
      if (document.visibilityState === "visible") void fetchSnapshot();
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      window.clearInterval(id);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [entered, connected, fetchSnapshot]);

  // Reset per-question transient state whenever the live question changes.
  useEffect(() => {
    if (!question) return;
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setChosen((prev) => (prev && prev.questionId === question.id ? prev : null));
    setFeedback(null);
    syncFrom(question.startedAt);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [question?.id, question?.startedAt]);

  const timeUp = expired && status === "question" && chosen === null;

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
          className="btn-sheen mt-6 inline-flex h-12 items-center gap-2 rounded-full bg-lime-400 px-6 text-sm font-semibold text-arena-950"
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
          participantCount={snapshot?.room.participantCount ?? info.participantCount}
          connected={connected}
        />
      );
    }

    if (status === "question" && question) {
      return (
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
      );
    }

    if ((status === "reveal" || status === "leaderboard") && question) {
      return (
        <div className="w-full max-w-lg">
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
              <p className="mono-code text-xs tracking-[0.28em] text-lime-400/80">
                {status === "leaderboard" ? "LEADERBOARD" : "REVEAL"} ·{" "}
                {snapshot!.room.currentQuestionIndex + 1}/{snapshot!.room.totalQuestions}
              </p>
            }
          />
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
        <p className="font-display text-2xl font-semibold text-lime-400">{formatScore(score)}</p>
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
  if (leaderboard.length === 0) return null;
  return (
    <div className="surface mt-4 rounded-card p-4">
      <h3 className="text-xs tracking-[0.18em] text-mist-400 uppercase">Top players</h3>
      <ol className="mt-3 space-y-1.5">
        {leaderboard.map((entry) => (
          <li
            key={entry.rank}
            className={cn(
              "flex items-center justify-between rounded-xl px-3 py-2 text-sm",
              meName && entry.name === meName ? "bg-lime-400/10 text-lime-400" : "text-mist-400",
            )}
          >
            <span className="flex items-center gap-2.5">
              <span className="mono-code w-5 text-right font-semibold">{entry.rank}</span>
              <span className="text-mist-100">{entry.name}</span>
            </span>
            <span className="font-semibold text-mist-100">{formatScore(entry.score)}</span>
          </li>
        ))}
      </ol>
    </div>
  );
}