"use client";

import { useCallback, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { CopyPlus, DoorOpen, ExternalLink, Plus, Rocket, Trash2 } from "lucide-react";
import {
  deleteQuiz,
  duplicateQuiz,
  setQuizVisibility,
} from "@/actions/quizzes";
import { createRoom } from "@/actions/rooms";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Dialog } from "@/components/ui/dialog";
import { useToast } from "@/components/ui/toast";
import { STATUS_LABELS } from "./status-labels";
import { RoomSettingsFields, defaultRoomSettings } from "./room-settings";
import { CATEGORY_LABELS } from "@/lib/constants";
import { truncate } from "@/lib/utils";
import type { HostRoomSummary, Quiz, QuizVisibility, RoomSettings } from "@/lib/types";

const VISIBILITY_TONE: Record<QuizVisibility, "neutral" | "saffron" | "flux"> = {
  draft: "neutral",
  unlisted: "saffron",
  public: "flux",
};

export interface HostDashboardProps {
  quizzes: Quiz[];
  rooms: HostRoomSummary[];
}

export function HostDashboard({ quizzes, rooms }: HostDashboardProps) {
  const router = useRouter();
  const { toast } = useToast();
  const [busyId, setBusyId] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState<Quiz | null>(null);
  const [roomQuiz, setRoomQuiz] = useState<Quiz | null>(null);
  const [roomSettings, setRoomSettings] = useState<RoomSettings | null>(null);
  const [creatingRoom, setCreatingRoom] = useState(false);

  const run = useCallback(
    async (id: string, fn: () => Promise<{ ok: true } | { ok: false; error: string }>) => {
      setBusyId(id);
      const result = await fn();
      setBusyId(null);
      if (!result.ok) {
        toast({ tone: "error", title: "Action failed", description: result.error });
        return false;
      }
      return true;
    },
    [toast],
  );

  function openRoomDialog(quiz: Quiz) {
    setRoomQuiz(quiz);
    setRoomSettings(defaultRoomSettings(quiz));
  }

  function closeRoomDialog() {
    setRoomQuiz(null);
    setRoomSettings(null);
  }

  async function confirmCreateRoom() {
    if (!roomQuiz || !roomSettings) return;
    setCreatingRoom(true);
    const result = await createRoom(roomQuiz.id, roomSettings);
    setCreatingRoom(false);
    if (result.ok) {
      closeRoomDialog();
      router.push(`/host/${result.data.code}`);
      return;
    }
    toast({ tone: "error", title: "Couldn't open a room", description: result.error });
  }

  async function onConfirmDelete() {
    if (!confirmDelete) return;
    const quiz = confirmDelete;
    setConfirmDelete(null);
    const ok = await run(quiz.id, () => deleteQuiz(quiz.id));
    if (ok) {
      toast({ tone: "success", title: "Quiz deleted" });
      router.refresh();
    }
  }

  return (
    <div className="mx-auto grid max-w-6xl gap-8 px-4 py-8 sm:px-6">
      <header className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <p className="text-xs tracking-[0.18em] text-mist-400 uppercase">Host</p>
          <h1 className="font-display mt-1 text-3xl font-semibold">Dashboard</h1>
        </div>
        <Link
          href="/create"
          className="btn-sheen inline-flex h-12 items-center gap-2 rounded-full bg-gradient-flux px-6 text-sm font-semibold text-white shadow-glow-flux"
        >
          <Plus className="h-5 w-5" />
          New quiz
        </Link>
      </header>

      {/* Active rooms */}
      <section>
        <h2 className="text-sm font-semibold text-mist-100">Active rooms</h2>
        {rooms.length === 0 ? (
          <div className="surface mt-3 rounded-card p-6 text-sm text-mist-400">
            No live rooms. Create one from a quiz below.
          </div>
        ) : (
          <ul className="mt-3 grid gap-3 sm:grid-cols-2">
            {rooms.map((room) => (
              <li key={room.code} className="surface flex items-center justify-between rounded-card p-4">
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="mono-code text-lg font-bold text-flux-400">{room.code}</span>
                    <Badge tone="flux" dot>
                      {STATUS_LABELS[room.status]}
                    </Badge>
                  </div>
                  <p className="mt-1 truncate text-sm text-mist-400">
                    {truncate(room.quizTitle, 40)} · {room.participantCount} players
                  </p>
                </div>
                <Link
                  href={`/host/${room.code}`}
                  className="inline-flex h-10 items-center gap-1.5 rounded-full border border-mist-100/20 px-4 text-sm text-mist-100 transition-colors hover:border-flux-400 hover:text-flux-400"
                >
                  <DoorOpen className="h-4 w-4" />
                  Open
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>

      {/* Quizzes */}
      <section>
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-semibold text-mist-100">Quizzes</h2>
          <span className="text-xs text-mist-400">{quizzes.length} total</span>
        </div>
        {quizzes.length === 0 ? (
          <div className="surface mt-3 rounded-card p-8 text-center">
            <p className="text-sm text-mist-400">No quizzes yet. Build your first one.</p>
            <Link
              href="/create"
              className="btn-sheen mt-4 inline-flex h-11 items-center rounded-full bg-gradient-flux px-5 text-sm font-semibold text-white shadow-glow-flux"
            >
              <Plus className="h-4 w-4" />
              New quiz
            </Link>
          </div>
        ) : (
          <ul className="mt-3 space-y-3">
            {quizzes.map((quiz) => (
              <li key={quiz.id} className="surface rounded-card p-4">
                <div className="flex flex-wrap items-start justify-between gap-4">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="font-display text-lg font-semibold">{quiz.title}</h3>
                      <Badge tone={VISIBILITY_TONE[quiz.visibility]}>{quiz.visibility}</Badge>
                    </div>
                    <p className="mt-1 text-xs text-mist-400">
                      {CATEGORY_LABELS[quiz.category]} · {quiz.questionCount} questions ·{" "}
                      {quiz.autoAdvance ? "Auto-advance" : "Manual pacing"}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    {quiz.visibility === "public" ? (
                      <Link
                        href={`/quizzes/${quiz.slug}`}
                        className="inline-flex h-9 items-center gap-1.5 rounded-full border border-mist-100/20 px-3 text-xs text-mist-400 transition-colors hover:text-mist-100"
                      >
                        <ExternalLink className="h-3.5 w-3.5" />
                        View
                      </Link>
                    ) : null}
                    <Button
                      size="sm"
                      variant="secondary"
                      loading={busyId === quiz.id}
                      disabled={quiz.questionCount === 0 && quiz.visibility !== "public"}
                      onClick={() =>
                        void run(quiz.id, () =>
                          setQuizVisibility(quiz.id, quiz.visibility === "public" ? "unlisted" : "public"),
                        ).then((ok) => ok && router.refresh())
                      }
                    >
                      {quiz.visibility === "public" ? "Unpublish" : "Publish"}
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      loading={busyId === quiz.id}
                      onClick={() =>
                        void run(quiz.id, () => duplicateQuiz(quiz.id)).then((ok) => {
                          if (ok) {
                            toast({ tone: "success", title: "Duplicated" });
                            router.refresh();
                          }
                        })
                      }
                    >
                      <CopyPlus className="h-3.5 w-3.5" />
                      Duplicate
                    </Button>
                    <Button variant="ghost" size="sm" onClick={() => setConfirmDelete(quiz)} aria-label={`Delete ${quiz.title}`}>
                      <Trash2 className="h-3.5 w-3.5 text-coral-500" />
                    </Button>
                  </div>
                </div>

                <div className="mt-4 flex flex-wrap items-center gap-3 border-t border-mist-100/10 pt-4">
                  <Button
                    size="sm"
                    onClick={() => openRoomDialog(quiz)}
                    disabled={quiz.questionCount === 0}
                  >
                    <Rocket className="h-3.5 w-3.5" />
                    Create room
                  </Button>
                  <Link
                    href={`/edit/${quiz.id}`}
                    className="inline-flex h-9 items-center rounded-full border border-mist-100/20 px-4 text-xs text-mist-100 transition-colors hover:border-flux-400 hover:text-flux-400"
                  >
                    Edit
                  </Link>
                  {quiz.questionCount === 0 ? (
                    <span className="text-xs text-mist-400">Add questions before publishing or playing.</span>
                  ) : null}
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>

      <Dialog
        open={confirmDelete !== null}
        onClose={() => setConfirmDelete(null)}
        title="Delete this quiz?"
        description={confirmDelete ? `"${confirmDelete.title}" and all its questions will be removed.` : undefined}
        footer={
          <>
            <Button variant="ghost" onClick={() => setConfirmDelete(null)}>
              Cancel
            </Button>
            <Button variant="danger" onClick={() => void onConfirmDelete()}>
              <Trash2 className="h-4 w-4" />
              Delete quiz
            </Button>
          </>
        }
      />

      <Dialog
        open={roomQuiz !== null && roomSettings !== null}
        onClose={closeRoomDialog}
        title="Open a room"
        description={
          roomQuiz
            ? `Pacing for "${truncate(roomQuiz.title, 48)}". The quiz default is ${roomQuiz.autoAdvance ? "auto-advance" : "manual"}; this room can differ.`
            : undefined
        }
        footer={
          <>
            <Button variant="ghost" onClick={closeRoomDialog} disabled={creatingRoom}>
              Cancel
            </Button>
            <Button onClick={() => void confirmCreateRoom()} loading={creatingRoom}>
              <Rocket className="h-4 w-4" />
              Create room
            </Button>
          </>
        }
      >
        {roomSettings ? (
          <RoomSettingsFields
            value={roomSettings}
            onChange={setRoomSettings}
            disabled={creatingRoom}
            idPrefix="new-room"
            className="pb-2"
          />
        ) : null}
      </Dialog>
    </div>
  );
}