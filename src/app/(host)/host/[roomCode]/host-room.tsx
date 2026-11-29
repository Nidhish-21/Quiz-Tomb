"use client";

import { useCallback, useEffect, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { ArrowLeft, Wifi, WifiOff } from "lucide-react";
import Link from "next/link";
import { useHostRoom } from "@/hooks/use-host-room";
import { useRoomChannel } from "@/hooks/use-room-channel";
import { useCountdown } from "@/hooks/use-countdown";
import { getAnswerBreakdown } from "@/actions/rooms";
import { RoomCodeCard } from "@/components/host/room-code-card";
import { MeetInvite } from "@/components/host/meet-invite";
import { LobbyRoster } from "@/components/host/lobby-roster";
import { HostControls } from "@/components/host/host-controls";
import { QuestionPreview } from "@/components/host/question-preview";
import { LiveLeaderboard } from "@/components/host/live-leaderboard";
import { Podium } from "@/components/host/podium";
import { STATUS_LABELS } from "@/components/host/status-labels";
import { useToast } from "@/components/ui/toast";
import { POLLING } from "@/lib/constants";
import { cn } from "@/lib/utils";
import type { PresenceMeta, Quiz, RealtimeEvent, RoomSnapshot } from "@/lib/types";

export interface HostRoomProps {
  code: string;
  initialSnapshot: RoomSnapshot;
  quiz: Quiz;
  meetUrl?: string;
}

export function HostRoom({ code, initialSnapshot, quiz, meetUrl }: HostRoomProps) {
  const { toast } = useToast();
  const reduced = useReducedMotion();
  const controls = useHostRoom(code, initialSnapshot);
  const { snapshot, busy, lastError } = controls;

  const [players, setPlayers] = useState<PresenceMeta[]>([]);
  const [live, setLive] = useState<{ answered: number; participants: number } | null>(null);
  const [closedReason, setClosedReason] = useState<"expired" | "closed_by_host" | null>(null);

  const { room, question, leaderboard } = snapshot;
  const revealed = room.status === "reveal" || room.status === "leaderboard" || room.status === "finished";
  // A terminal transition error also means the room is no longer usable.
  const closed =
    closedReason ??
    (lastError?.code === "ROOM_EXPIRED" || lastError?.code === "ROOM_NOT_FOUND" ? "expired" : null);
  const { remainingSeconds } = useCountdown(question?.endsAt ?? null, room.status === "question" ? 0 : 0);

  // ---------- Channel ----------
  const onEvent = useCallback(
    (event: RealtimeEvent) => {
      if (event.event === "ROOM_CLOSED") {
        setClosedReason(event.payload.reason);
        return;
      }
      void controls.refresh();
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [code],
  );

  const { connected } = useRoomChannel({ code, role: "host", onEvent, onPresence: setPlayers });

  // ---------- Errors ----------
  useEffect(() => {
    if (!lastError || lastError.code === "ROOM_EXPIRED" || lastError.code === "ROOM_NOT_FOUND") return;
    toast({ tone: lastError.code === "STALE_VERSION" ? "info" : "warning", title: lastError.message });
  }, [lastError, toast]);

  // ---------- Live answered counter during the question ----------
  useEffect(() => {
    if (room.status !== "question" || !question) return;
    let active = true;
    const tick = async () => {
      if (document.visibilityState === "hidden") return;
      const result = await getAnswerBreakdown(code, question.id);
      if (active && result.ok) {
        setLive({ answered: result.data.answered, participants: result.data.participants });
      }
    };
    void tick();
    const id = window.setInterval(() => void tick(), POLLING.breakdownMs);
    return () => {
      active = false;
      window.clearInterval(id);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [code, room.status, question?.id]);

  // ---------- Closed ----------
  if (closed) {
    return (
      <div className="surface mx-auto max-w-md p-8 text-center">
        <h1 className="font-display text-2xl font-semibold">This room has closed.</h1>
        <p className="mt-3 text-sm text-mist-400">
          {closed === "closed_by_host" ? "The room was closed." : "The room expired."}
        </p>
        <Link
          href="/host"
          className="btn-sheen mt-6 inline-flex h-12 items-center gap-2 rounded-full bg-gradient-flux px-6 text-sm font-semibold text-white shadow-glow-flux"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to dashboard
        </Link>
      </div>
    );
  }

  return (
    <div className="mx-auto grid max-w-6xl gap-6 px-4 py-6 sm:px-6 lg:grid-cols-3">
      <div className="lg:col-span-2 space-y-5">
        {/* Header */}
        <header className="flex flex-col gap-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <p className="text-xs tracking-[0.18em] text-mist-400 uppercase">Live room</p>
              <h1 className="font-display mt-1 text-2xl font-semibold">{quiz.title}</h1>
            </div>
            <span
              className={cn(
                "inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs",
                connected ? "border-flux-400/40 text-flux-400" : "border-mist-100/20 text-mist-400",
              )}
            >
              {connected ? <Wifi className="h-3.5 w-3.5" /> : <WifiOff className="h-3.5 w-3.5" />}
              {connected ? "Live" : "Reconnecting…"}
            </span>
          </div>
          <RoomCodeCard code={code} status={room.status} version={room.version} />
        </header>

        {/* Invite */}
        {room.status === "lobby" ? <MeetInvite quizTitle={quiz.title} code={code} meetUrl={meetUrl} /> : null}

        {/* Question panel — smooth slide between questions */}
        {question && room.status !== "lobby" ? (
          <AnimatePresence mode="wait" initial={false}>
            <motion.div
              key={question.id}
              initial={reduced ? { opacity: 0 } : { opacity: 0, x: 32 }}
              animate={{ opacity: 1, x: 0 }}
              exit={reduced ? { opacity: 0 } : { opacity: 0, x: -32 }}
              transition={{ duration: reduced ? 0 : 0.25, ease: [0.16, 1, 0.3, 1] }}
            >
              <QuestionPreview
                prompt={question.prompt}
                imageUrl={question.imageUrl}
                options={question.options}
                pointsMultiplier={question.pointsMultiplier}
                questionNumber={room.currentQuestionIndex + 1}
                totalQuestions={room.totalQuestions}
                answered={revealed ? room.answeredCount : (live?.answered ?? room.answeredCount)}
                participants={live?.participants ?? room.participantCount}
                remainingSeconds={remainingSeconds}
                revealed={revealed}
                correctIndex={question.correctIndex}
                explanation={question.explanation}
                breakdown={question.breakdown}
              />
            </motion.div>
          </AnimatePresence>
        ) : null}

        {/* Leaderboard / podium */}
        <AnimatePresence mode="wait" initial={false}>
          {room.status === "finished" ? (
            <motion.div
              key="podium"
              initial={{ opacity: 0, y: reduced ? 0 : 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: reduced ? 0 : 0.25 }}
            >
              <Podium
                podium={leaderboard.slice(0, 3)}
                leaderboard={leaderboard.slice(0, 10)}
                totalQuestions={room.totalQuestions}
                participantCount={room.participantCount}
                busy={busy}
                onClose={() => void controls.close()}
              />
            </motion.div>
          ) : revealed ? (
            <motion.div
              key="leaderboard"
              initial={{ opacity: 0, y: reduced ? 0 : 8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: reduced ? 0 : 0.2 }}
            >
              <LiveLeaderboard leaderboard={leaderboard.slice(0, 5)} />
            </motion.div>
          ) : null}
        </AnimatePresence>
      </div>

      {/* Sidebar: controls + roster */}
      <aside className="space-y-5">
        <div className="surface rounded-card p-5">
          <div className="mb-4 flex items-center justify-between">
            <h2 className="text-sm font-semibold text-mist-100">Controls</h2>
            <span className="text-xs text-mist-400">{STATUS_LABELS[room.status]}</span>
          </div>
          <HostControls
            status={room.status}
            currentIndex={room.currentQuestionIndex}
            totalQuestions={room.totalQuestions}
            busy={busy}
            onStart={() => void controls.start()}
            onForceReveal={() => void controls.forceReveal()}
            onShowLeaderboard={() => void controls.showLeaderboard()}
            onNext={() => void controls.next()}
            onFinish={() => void controls.finish()}
            onClose={() => void controls.close()}
          />
        </div>

        <LobbyRoster
          players={players.filter((player) => player.role !== "host")}
          trueCount={room.participantCount}
        />

        <div className="surface rounded-card p-4 text-center">
          <Link
            href={`/quizzes/${snapshot.quiz.slug}`}
            className="text-xs text-mist-400 transition-colors hover:text-flux-400"
          >
            View public quiz page →
          </Link>
        </div>
      </aside>
    </div>
  );
}