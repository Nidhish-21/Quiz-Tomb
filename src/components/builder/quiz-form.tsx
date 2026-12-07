"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { Plus, Rocket } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input, Select, Switch } from "@/components/ui/input";
import { CoverPicker } from "./cover-picker";
import { VisibilityPicker } from "./visibility-picker";
import { QuestionRow } from "./question-row";
import { QuestionEditor } from "./question-editor";
import { JsonImporter } from "./json-importer";
import { useToast } from "@/components/ui/toast";
import {
  createQuiz,
  deleteQuestion,
  importQuestions,
  reorderQuestions,
  updateQuiz,
  upsertQuestion,
} from "@/actions/quizzes";
import { createRoom } from "@/actions/rooms";
import { CATEGORIES, LIMITS } from "@/lib/constants";
import { cn } from "@/lib/utils";
import type { Question, QuestionInput, Quiz, SportCategory, CoverTheme, QuizVisibility } from "@/lib/types";

export interface QuizFormProps {
  mode: "create" | "edit";
  quiz?: Quiz;
  initialQuestions?: Question[];
}

interface EditorState {
  open: boolean;
  editingId: string | null;
  initial: QuestionInput | null;
}

const EMPTY_EDITOR: EditorState = { open: false, editingId: null, initial: null };

function toInput(question: Question): QuestionInput {
  return {
    prompt: question.prompt,
    imageUrl: question.imageUrl,
    options: question.options,
    correctIndex: question.correctIndex,
    explanation: question.explanation,
    timerSeconds: question.timerSeconds,
    pointsMultiplier: question.pointsMultiplier,
  };
}

export function QuizForm({ mode, quiz, initialQuestions }: QuizFormProps) {
  const router = useRouter();
  const { toast } = useToast();

  const [title, setTitle] = useState(quiz?.title ?? "");
  const [description, setDescription] = useState(quiz?.description ?? "");
  const [category, setCategory] = useState<SportCategory>(quiz?.category ?? "kabaddi");
  const [coverTheme, setCoverTheme] = useState<CoverTheme>(quiz?.coverTheme ?? "court_green");
  const [visibility, setVisibility] = useState<QuizVisibility>(quiz?.visibility ?? "draft");
  const [autoAdvance, setAutoAdvance] = useState<boolean>(quiz?.autoAdvance ?? true);

  const [questions, setQuestions] = useState<Question[]>(initialQuestions ?? []);
  const [editor, setEditor] = useState<EditorState>(EMPTY_EDITOR);
  const [busy, setBusy] = useState(false);
  const [dirty, setDirty] = useState(false);
  const [prevInitial, setPrevInitial] = useState(initialQuestions);

  // Sync from server props when the RSC payload changes (e.g. after import).
  if (prevInitial !== initialQuestions) {
    setPrevInitial(initialQuestions);
    setQuestions(initialQuestions ?? []);
  }

  // Unsaved-changes guard (SPEC §11.10).
  useEffect(() => {
    if (!dirty) return;
    const onBeforeUnload = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = "";
    };
    window.addEventListener("beforeunload", onBeforeUnload);
    return () => window.removeEventListener("beforeunload", onBeforeUnload);
  }, [dirty]);

  const detailsInput = useMemo(
    () => ({ title, description, category, coverTheme, visibility, autoAdvance }),
    [title, description, category, coverTheme, visibility, autoAdvance],
  );

  const localCount = questions.length;

  const renumber = useCallback((list: Question[]): Question[] =>
    list.map((question, index) => ({ ...question, position: index })),
  []);

  // ---------- Save details (+ create the quiz) ----------
  async function saveDetails() {
    setBusy(true);
    if (mode === "create") {
      const result = await createQuiz(detailsInput);
      if (!result.ok) {
        setBusy(false);
        toast({ tone: "error", title: "Couldn't create quiz", description: result.error });
        return;
      }
      // Persist locally-built questions in order.
      for (const question of questions) {
        const saved = await upsertQuestion(result.data.quizId, toInput(question));
        if (!saved.ok) {
          toast({ tone: "error", title: "Question not saved", description: saved.error });
          break;
        }
      }
      setBusy(false);
      router.push(`/edit/${result.data.quizId}`);
      return;
    }

    if (!quiz) {
      setBusy(false);
      return;
    }
    const result = await updateQuiz(quiz.id, detailsInput);
    setBusy(false);
    if (result.ok) {
      setDirty(false);
      toast({ tone: "success", title: "Quiz saved" });
      router.refresh();
      return;
    }
    toast({ tone: "error", title: "Couldn't save quiz", description: result.error });
  }

  // ---------- Question mutations ----------
  async function saveQuestion(input: QuestionInput) {
    if (mode === "create") {
      const id = `local-${Date.now()}`;
      setQuestions((current) =>
        renumber([
          ...current,
          { id, quizId: "", position: current.length, ...input },
        ]),
      );
      setEditor(EMPTY_EDITOR);
      setDirty(true);
      return;
    }

    if (!quiz) return;
    setBusy(true);
    if (editor.editingId) {
      const result = await upsertQuestion(quiz.id, input, editor.editingId);
      setBusy(false);
      setEditor(EMPTY_EDITOR);
      if (!result.ok) {
        toast({ tone: "error", title: "Couldn't save question", description: result.error });
        return;
      }
      setQuestions((current) =>
        current.map((question) =>
          question.id === editor.editingId ? { ...question, ...input } : question,
        ),
      );
      setDirty(false);
      return;
    }

    const result = await upsertQuestion(quiz.id, input);
    setBusy(false);
    setEditor(EMPTY_EDITOR);
    if (!result.ok) {
      toast({ tone: "error", title: "Couldn't add question", description: result.error });
      return;
    }
    setQuestions((current) =>
      renumber([...current, { id: result.data.questionId, quizId: quiz.id, position: current.length, ...input }]),
    );
    setDirty(false);
  }

  async function removeQuestion(id: string) {
    if (mode === "create") {
      setQuestions((current) => renumber(current.filter((question) => question.id !== id)));
      setDirty(true);
      return;
    }
    if (!quiz) return;
    setBusy(true);
    const result = await deleteQuestion(id);
    if (!result.ok) {
      setBusy(false);
      toast({ tone: "error", title: "Couldn't delete", description: result.error });
      return;
    }
    const next = renumber(questions.filter((question) => question.id !== id));
    if (next.length > 0) {
      await reorderQuestions(quiz.id, next.map((question) => question.id));
    }
    setBusy(false);
    setQuestions(next);
    setDirty(false);
  }

  async function move(id: string, direction: -1 | 1) {
    const index = questions.findIndex((question) => question.id === id);
    const target = index + direction;
    if (index < 0 || target < 0 || target >= questions.length) return;
    const next = renumber([...questions]);
    const [moved] = next.splice(index, 1);
    next.splice(target, 0, moved!);

    if (mode === "create") {
      setQuestions(next);
      setDirty(true);
      return;
    }
    if (!quiz) return;
    setQuestions(next);
    const result = await reorderQuestions(quiz.id, next.map((question) => question.id));
    if (!result.ok) {
      toast({ tone: "error", title: "Reorder failed", description: result.error });
      router.refresh();
      return;
    }
    setDirty(false);
  }

  async function handleImport(json: string, importMode: "append" | "replace") {
    if (mode === "create") {
      toast({ tone: "info", title: "Save the quiz first", description: "Import works once the quiz exists." });
      return { ok: false, error: "Create the quiz first." };
    }
    if (!quiz) return { ok: false };
    const result = await importQuestions(quiz.id, json, importMode);
    if (result.ok) {
      toast({ tone: "success", title: `Imported ${result.data.imported} questions` });
      setDirty(false);
      router.refresh();
      return { ok: true };
    }
    toast({ tone: "error", title: "Import failed", description: result.error });
    return { ok: false, error: result.error };
  }

  async function openRoom() {
    if (mode !== "edit" || !quiz) return;
    setBusy(true);
    const result = await createRoom(quiz.id);
    setBusy(false);
    if (result.ok) {
      router.push(`/host/${result.data.code}`);
      return;
    }
    toast({ tone: "error", title: "Couldn't open a room", description: result.error });
  }

  const detailsValid = title.trim().length >= 3;

  return (
    <div className="mx-auto grid max-w-5xl gap-6 px-4 py-8 sm:px-6">
      <header className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <p className="text-xs tracking-[0.18em] text-mist-400 uppercase">
            {mode === "create" ? "New quiz" : "Edit quiz"}
          </p>
          <h1 className="font-display mt-1 text-3xl font-semibold">
            {mode === "create" ? "Build a quiz" : (quiz?.title ?? "Edit quiz")}
          </h1>
        </div>
        <Link href="/host" className="text-sm text-mist-400 transition-colors hover:text-flux-400">
          ← Dashboard
        </Link>
      </header>

      {/* Details */}
      <section className="surface rounded-card p-5 sm:p-6">
        <h2 className="text-sm font-semibold text-mist-100">Quiz details</h2>
        <div className="mt-4 grid gap-4 sm:grid-cols-2">
          <div>
            <div className="flex items-center justify-between">
              <label htmlFor="f-title" className="text-xs tracking-[0.18em] text-mist-400 uppercase">
                Title
              </label>
              <span className="text-xs text-mist-400/70">
                {title.length}/120
              </span>
            </div>
            <Input
              id="f-title"
              value={title}
              onChange={(event) => {
                setTitle(event.target.value);
                setDirty(true);
              }}
              placeholder="Kabaddi Championship"
              maxLength={120}
              className="mt-1.5"
            />
          </div>
          <div>
            <label htmlFor="f-category" className="text-xs tracking-[0.18em] text-mist-400 uppercase">
              Category
            </label>
            <Select
              id="f-category"
              value={category}
              onChange={(event) => {
                setCategory(event.target.value as SportCategory);
                setDirty(true);
              }}
              className="mt-1.5"
            >
              {CATEGORIES.map((item) => (
                <option key={item.value} value={item.value}>
                  {item.label}
                </option>
              ))}
            </Select>
          </div>
        </div>

        <div className="mt-4">
          <div className="flex items-center justify-between">
            <label htmlFor="f-description" className="text-xs tracking-[0.18em] text-mist-400 uppercase">
              Description
            </label>
            <span className="text-xs text-mist-400/70">
              {description.length}/{LIMITS.maxDescription}
            </span>
          </div>
          <textarea
            id="f-description"
            value={description}
            onChange={(event) => {
              setDescription(event.target.value);
              setDirty(true);
            }}
            placeholder="One or two lines shown on the quiz page."
            maxLength={LIMITS.maxDescription}
            rows={3}
            className={cn(
              "mt-1.5 w-full rounded-2xl border border-mist-100/15 bg-arena-950/60 px-4 py-3 leading-relaxed text-mist-100",
              "placeholder:text-mist-400/60 focus:border-flux-400/70 focus:outline-none",
            )}
          />
        </div>

        <div className="mt-4 grid gap-5 sm:grid-cols-2">
          <div>
            <span className="text-xs tracking-[0.18em] text-mist-400 uppercase">Cover theme</span>
            <div className="mt-2">
              <CoverPicker
                value={coverTheme}
                onChange={(theme) => {
                  setCoverTheme(theme);
                  setDirty(true);
                }}
              />
            </div>
          </div>
          <div>
            <span className="text-xs tracking-[0.18em] text-mist-400 uppercase">Visibility</span>
            <div className="mt-2">
              <VisibilityPicker
                value={visibility}
                onChange={(next) => {
                  setVisibility(next);
                  setDirty(true);
                }}
              />
            </div>
          </div>
        </div>

        <div className="mt-5 flex items-start justify-between gap-4 rounded-2xl border border-mist-100/10 bg-arena-950/40 p-4">
          <div>
            <p className="text-sm font-medium text-mist-100">Auto-advance by default</p>
            <p className="mt-1 text-xs text-mist-400">
              Rooms inherit this: questions reveal and move on by themselves. The host can override it
              per room when creating one.
            </p>
          </div>
          <Switch
            checked={autoAdvance}
            label="Auto-advance by default"
            onCheckedChange={(checked) => {
              setAutoAdvance(checked);
              setDirty(true);
            }}
          />
        </div>

        <div className="mt-6 flex flex-wrap gap-3">
          <Button onClick={() => void saveDetails()} loading={busy} disabled={!detailsValid}>
            {mode === "create" ? "Create quiz" : "Save details"}
          </Button>
          {mode === "create" ? (
            <span className="text-xs text-mist-400">
              New quizzes start as a draft — add questions, then publish.
            </span>
          ) : null}
        </div>
      </section>

      {/* Questions */}
      {mode === "edit" ? (
        <section className="space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold text-mist-100">
              Questions <span className="text-mist-400">({localCount})</span>
            </h2>
            <Button
              size="sm"
              variant="secondary"
              onClick={() => setEditor({ open: true, editingId: null, initial: null })}
              disabled={busy}
            >
              <Plus className="h-3.5 w-3.5" />
              Add question
            </Button>
          </div>

          {editor.open ? (
            <QuestionEditor
              initial={editor.initial}
              index={questions.findIndex((question) => question.id === editor.editingId)}
              busy={busy}
              onCancel={() => setEditor(EMPTY_EDITOR)}
              onSave={(input) => void saveQuestion(input)}
            />
          ) : null}

          {localCount === 0 ? (
            <div className="surface rounded-card p-8 text-center text-sm text-mist-400">
              No questions yet. Add one above or import a JSON set.
            </div>
          ) : (
            <ul className="space-y-2">
              {questions.map((question, index) => (
                <QuestionRow
                  key={question.id}
                  question={question}
                  busy={busy}
                  canMoveUp={index > 0}
                  canMoveDown={index < localCount - 1}
                  onMoveUp={() => void move(question.id, -1)}
                  onMoveDown={() => void move(question.id, 1)}
                  onEdit={() =>
                    setEditor({ open: true, editingId: question.id, initial: toInput(question) })
                  }
                  onDelete={() => void removeQuestion(question.id)}
                />
              ))}
            </ul>
          )}
        </section>
      ) : null}

      {/* Create-mode question list */}
      {mode === "create" ? (
        <section className="space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold text-mist-100">
              Questions <span className="text-mist-400">({localCount})</span>
            </h2>
            <Button
              size="sm"
              variant="secondary"
              onClick={() => setEditor({ open: true, editingId: null, initial: null })}
            >
              <Plus className="h-3.5 w-3.5" />
              Add question
            </Button>
          </div>
          {editor.open ? (
            <QuestionEditor
              initial={editor.initial}
              index={questions.findIndex((question) => question.id === editor.editingId)}
              busy={busy}
              onCancel={() => setEditor(EMPTY_EDITOR)}
              onSave={(input) => void saveQuestion(input)}
            />
          ) : null}
          {localCount > 0 ? (
            <ul className="space-y-2">
              {questions.map((question, index) => (
                <QuestionRow
                  key={question.id}
                  question={question}
                  busy={false}
                  canMoveUp={index > 0}
                  canMoveDown={index < localCount - 1}
                  onMoveUp={() => void move(question.id, -1)}
                  onMoveDown={() => void move(question.id, 1)}
                  onEdit={() => setEditor({ open: true, editingId: question.id, initial: toInput(question) })}
                  onDelete={() => void removeQuestion(question.id)}
                />
              ))}
            </ul>
          ) : (
            <div className="surface rounded-card p-6 text-center text-sm text-mist-400">
              Add questions before creating the quiz.
            </div>
          )}
        </section>
      ) : null}

      {/* Import + room */}
      {mode === "edit" ? (
        <section className="space-y-4">
          <JsonImporter onImport={handleImport} busy={busy} />

          <div className="surface flex flex-wrap items-center justify-between gap-4 rounded-card p-5">
            <div>
              <h3 className="text-sm font-semibold text-mist-100">Go live</h3>
              <p className="mt-1 text-xs text-mist-400">
                {localCount > 0
                  ? "Open a room and share the invite link."
                  : "Add at least one question to open a room."}
              </p>
            </div>
            <div className="flex gap-3">
              {quiz && quiz.visibility !== "draft" ? (
                <Link
                  href={`/quizzes/${quiz.slug}`}
                  className="inline-flex h-11 items-center rounded-full border border-mist-100/20 px-5 text-sm text-mist-100 transition-colors hover:border-flux-400 hover:text-flux-400"
                >
                  Preview page
                </Link>
              ) : null}
              <Button onClick={() => void openRoom()} loading={busy} disabled={localCount === 0}>
                <Rocket className="h-4 w-4" />
                Create room
              </Button>
            </div>
          </div>
        </section>
      ) : null}
    </div>
  );
}