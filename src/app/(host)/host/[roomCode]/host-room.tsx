"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { ArrowLeft, Settings2, Wifi, WifiOff } from "lucide-react";
import Link from "next/link";
import { useHostRoom } from "@/hooks/use-host-room";
import { useRoomChannel } from "@/hooks/use-room-channel";
import { useCountdown } from "@/hooks/use-countdown";
import {
  getAnswerBreakdown,
  getRoomRoster,
  kickPlayer,
  tickRoom,
  updateRoomSettings,
} from "@/actions/rooms";
import { RoomCodeCard } from "@/components/host/room-code-card";
import { MeetInvite } from "@/components/host/meet-invite";
import { LobbyRoster } from "@/components/host/lobby-roster";
import { HostControls } from "@/components/host/host-controls";
import { QuestionPreview } from "@/components/host/question-preview";
import { LiveLeaderboard } from "@/components/host/live-leaderboard";
import { Podium } from "@/components/host/podium";
import { RoomSettingsFields, roomSettingsFromSnapshot } from "@/components/host/room-settings";
import { STATUS_LABELS } from "@/components/host/status-labels";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { useToast } from "@/components/ui/toast";
import { POLLING } from "@/lib/constants";
import { nextPacingTarget } from "@/lib/pacing";
import { cn } from "@/lib/utils";
import type {
  Quiz,
  RealtimeEvent,
  RoomSettings,
  RoomSnapshot,
  RosterEntry,
} from "@/lib/types";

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
  const { snapshot, busy, lastError, refresh } = controls;

  const [roster, setRoster] = useState<RosterEntry[]>([]);
  const [kickingId, setKickingId] = useState<string | null>(null);
  const [live, setLive] = useState<{ answered: number; participants: number } | null>(null);
  const [closedReason, setClosedReason] = useState<"expired" | "closed_by_host" | null>(null);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [settings, setSettings] = useState<RoomSettings>(() =>
    roomSettingsFromSnapshot(initialSnapshot.room),
  );
  const [savingSettings, setSavingSettings] = useState(false);

  const { room, question, leaderboard } = snapshot;
  const revealed = room.status === "reveal" || room.status === "leaderboard" || room.status === "finished";
  // A terminal transition error also means the room is no longer usable.
  const closed =
    closedReason ??
    (lastError?.code === "ROOM_EXPIRED" || lastError?.code === "ROOM_NOT_FOUND" ? "expired" : null);
  const { remainingSeconds } = useCountdown(question?.endsAt ?? null);

  // The same transition `tick_room` will apply, shown as a countdown.
  const pacing = useMemo(
    () =>
      nextPacingTarget({
        status: room.status,
        autoAdvance: room.autoAdvance,
        showAnswers: room.showAnswers,
        questionEndsAt: question?.endsAt ?? null,
        revealedAt: room.revealedAt,
        interQuestionSeconds: room.interQuestionSeconds,
      }),
    [
      room.status,
      room.autoAdvance,
      room.showAnswers,
      room.revealedAt,
      room.interQuestionSeconds,
      question?.endsAt,
    ],
  );
  const { remainingSeconds: pacingSeconds } = useCountdown(pacing?.at ?? null);
  const pacingLabel =
    pacing === null
      ? null
      : pacingSeconds > 0
        ? `${pacing.kind === "reveal" ? "Auto-advance" : "Next"} in ${pacingSeconds}s`
        : "Advancing…";

  // ---------- Roster (DB-backed, kickable) ----------
  const loadRoster = useCallback(async () => {
    const result = await getRoomRoster(code);
    if (result.ok) setRoster(result.data);
  }, [code]);

  // ---------- Channel ----------
  const onEvent = useCallback(
    (event: RealtimeEvent) => {
      if (event.event === "ROOM_CLOSED") {
        setClosedReason(event.payload.reason);
        return;
      }
      void refresh();
      if (event.event === "PARTICIPANT_KICKED") void loadRoster();
    },
    [refresh, loadRoster],
  );

  const { connected } = useRoomChannel({ code, role: "host", onEvent });

  // Ticks are needed even if every player's tab is asleep; the host drives the
  // clock too. Players tick in parallel, so a dropped tick is harmless.
  useEffect(() => {
    if (!room.autoAdvance) return;
    if (room.status !== "question" && room.status !== "reveal") return;

    let active = true;
    const run = async () => {
      if (document.visibilityState === "hidden") return;
      const result = await tickRoom(code);
      if (!active || !result.ok) return;
      if (result.data.changed) await refresh();
    };
    void run();
    const id = window.setInterval(() => void run(), POLLING.tickMs);
    return () => {
      active = false;
      window.clearInterval(id);
    };
  }, [code, refresh, room.autoAdvance, room.status]);

  // ---------- Roster (DB-backed, kickable) ----------
  useEffect(() => {
    if (closed) return;
    // Async fetch: the state update lands after the network round-trip.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void loadRoster();
    if (room.status === "finished") return;
    const id = window.setInterval(() => void loadRoster(), POLLING.rosterMs);
    return () => window.clearInterval(id);
  }, [loadRoster, room.status, room.participantCount, closed]);

  const kick = useCallback(
    async (entry: RosterEntry) => {
      setKickingId(entry.participantId);
      const result = await kickPlayer({ code, participantId: entry.participantId });
      setKickingId(null);
      if (!result.ok) {
        toast({ tone: "error", title: "Couldn't remove player", description: result.error });
        return;
      }
      toast({ tone: "success", title: `${entry.displayName} removed from this room` });
      await loadRoster();
      await refresh();
    },
    [code, loadRoster, refresh, toast],
  );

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

  // ---------- Settings ----------
  function openSettings() {
    setSettings(roomSettingsFromSnapshot(room));
    setSettingsOpen(true);
  }

  async function saveSettings() {
    setSavingSettings(true);
    const result = await updateRoomSettings(code, settings);
    setSavingSettings(false);
    if (!result.ok) {
      toast({ tone: "error", title: "Couldn't save settings", description: result.error });
      return;
    }
    setSettingsOpen(false);
    toast({ tone: "success", title: "Room settings saved" });
    await refresh();
  }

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

          {pacingLabel ? (
            <p className="mb-3 rounded-full border border-flux-400/25 bg-flux-400/10 px-3 py-1.5 text-center text-xs text-flux-400">
              {pacingLabel}
            </p>
          ) : room.status === "question" || room.status === "reveal" ? (
            <p className="mb-3 text-center text-xs text-mist-400">Manual pacing</p>
          ) : null}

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

          <Button
            variant="outline"
            size="sm"
            className="mt-3 w-full justify-center"
            onClick={openSettings}
            disabled={room.status === "finished"}
          >
            <Settings2 className="h-3.5 w-3.5" />
            Room settings
          </Button>
        </div>

        <LobbyRoster
          entries={roster}
          participantCount={room.participantCount}
          onKick={(entry) => void kick(entry)}
          kickingId={kickingId}
          disabled={room.status === "finished"}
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

      <Dialog
        open={settingsOpen}
        onClose={() => setSettingsOpen(false)}
        title="Room settings"
        description="Only this room changes. The quiz default is untouched."
        footer={
          <>
            <Button variant="ghost" onClick={() => setSettingsOpen(false)} disabled={savingSettings}>
              Cancel
            </Button>
            <Button onClick={() => void saveSettings()} loading={savingSettings}>
              Save settings
            </Button>
          </>
        }
      >
        <RoomSettingsFields
          value={settings}
          onChange={setSettings}
          disabled={savingSettings}
          idPrefix="live-room"
          className="pb-2"
        />
      </Dialog>
    </div>
  );
}
