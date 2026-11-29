"use client";

import { useMemo, useRef, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { ArrowRight, Check, RotateCcw, Sparkles, X } from "lucide-react";
import Link from "next/link";
import { cn, formatScore, ordinal } from "@/lib/utils";

interface SampleQuestion {
  id: string;
  prompt: string;
  options: string[];
  correctIndex: number;
  explanation: string;
  points: number;
}

/** Two demo rounds so visitors can feel the real loop without signing in. */
const SAMPLE_QUESTIONS: SampleQuestion[] = [
  {
    id: "sample-1",
    prompt: "How many players from each team are on the mat during a standard kabaddi match?",
    options: ["5", "6", "7", "8"],
    correctIndex: 2,
    explanation: "Seven per side, with up to five substitutes.",
    points: 1000,
  },
  {
    id: "sample-2",
    prompt: "What is the maximum duration of a single raid?",
    options: ["20 seconds", "25 seconds", "30 seconds", "45 seconds"],
    correctIndex: 2,
    explanation: "The raider gets 30 seconds to cross the baulk line and get back.",
    points: 1250,
  },
];

const RIVALS = [
  { name: "Meera", score: 1450 },
  { name: "Arjun", score: 1180 },
  { name: "Zoya", score: 820 },
];

export function SampleQuizPreview() {
  const reduced = useReducedMotion();
  const [index, setIndex] = useState(0);
  const [chosen, setChosen] = useState<number | null>(null);
  const [score, setScore] = useState(0);
  const [roundsPlayed, setRoundsPlayed] = useState(0);
  const [popup, setPopup] = useState<{ id: number; points: number } | null>(null);
  const popupId = useRef(0);

  const question = SAMPLE_QUESTIONS[index];
  const finished = roundsPlayed >= SAMPLE_QUESTIONS.length;
  const answered = chosen !== null;

  const board = useMemo(() => {
    const rows = [...RIVALS, { name: "You", score }];
    return rows.sort((a, b) => b.score - a.score);
  }, [score]);

  const topScore = Math.max(1, ...board.map((row) => row.score));

  function choose(optionIndex: number) {
    if (answered || finished) return;
    setChosen(optionIndex);
    if (optionIndex === question.correctIndex) {
      setScore((value) => value + question.points);
      popupId.current += 1;
      setPopup({ id: popupId.current, points: question.points });
    }
    setRoundsPlayed((value) => value + 1);
  }

  function next() {
    if (!answered) return;
    setChosen(null);
    setPopup(null);
    setIndex((value) => (value + 1) % SAMPLE_QUESTIONS.length);
  }

  function reset() {
    setChosen(null);
    setPopup(null);
    setScore(0);
    setRoundsPlayed(0);
    setIndex(0);
  }

  return (
    <div className="surface-raised relative w-full overflow-hidden rounded-card p-5 text-left sm:p-6">
      <div className="flex items-center justify-between gap-3">
        <span className="mono-code text-xs tracking-[0.28em] text-flux-400/80">
          {finished ? "FINAL SCORE" : `QUESTION ${index + 1}/${SAMPLE_QUESTIONS.length}`}
        </span>
        <span className="inline-flex items-center gap-1.5 rounded-full border border-mist-100/15 px-2.5 py-1 text-xs text-mist-400">
          <Sparkles className="h-3.5 w-3.5 text-saffron-500" />
          Sample round
        </span>
      </div>

      <div className="relative mt-4 min-h-[13.5rem]">
        <AnimatePresence mode="wait" initial={false}>
          {finished ? (
            <motion.div
              key="finished"
              initial={reduced ? { opacity: 0 } : { opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              exit={reduced ? { opacity: 0 } : { opacity: 0, y: -12 }}
              transition={{ duration: reduced ? 0 : 0.25, ease: [0.16, 1, 0.3, 1] }}
              className="text-center"
            >
              <p className="mono-code text-xs tracking-[0.3em] text-flux-400/80">FINAL PODIUM</p>
              <p className="font-display mt-2 text-3xl">{formatScore(score)} points</p>
              <p className="mt-2 text-sm text-mist-400">
                You placed <span className="font-semibold text-mist-100">{ordinal(board.findIndex((row) => row.name === "You") + 1)}</span>{" "}
                of {board.length} in this sample lobby.
              </p>
              <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
                <button
                  type="button"
                  onClick={reset}
                  className="inline-flex h-11 items-center gap-2 rounded-full border border-mist-100/25 px-5 text-sm text-mist-100 transition-colors hover:border-flux-400 hover:text-flux-400"
                >
                  <RotateCcw className="h-4 w-4" />
                  Play again
                </button>
                <Link
                  href="/play"
                  className="btn-sheen inline-flex h-11 items-center gap-2 rounded-full bg-gradient-flux px-5 text-sm font-semibold text-white shadow-glow-flux"
                >
                  Join a real room
                  <ArrowRight className="h-4 w-4" />
                </Link>
              </div>
            </motion.div>
          ) : (
            <motion.div
              key={question.id}
              initial={reduced ? { opacity: 0 } : { opacity: 0, x: 26 }}
              animate={{ opacity: 1, x: 0 }}
              exit={reduced ? { opacity: 0 } : { opacity: 0, x: -26 }}
              transition={{ duration: reduced ? 0 : 0.22, ease: [0.16, 1, 0.3, 1] }}
            >
              <h3 className="font-display text-lg leading-snug font-semibold text-balance">
                {question.prompt}
              </h3>

              <div role="radiogroup" aria-label="Sample answer options" className="mt-4 grid gap-2.5 sm:grid-cols-2">
                {question.options.map((option, optionIndex) => {
                  const isCorrect = optionIndex === question.correctIndex;
                  const isChosen = optionIndex === chosen;
                  const state = !answered
                    ? "idle"
                    : isCorrect
                      ? "correct"
                      : isChosen
                        ? "wrong"
                        : "dim";
                  return (
                    <motion.button
                      key={option}
                      type="button"
                      role="radio"
                      aria-checked={isChosen}
                      disabled={answered}
                      onClick={() => choose(optionIndex)}
                      whileTap={reduced || answered ? undefined : { scale: 0.965 }}
                      whileHover={reduced || answered ? undefined : { scale: 1.015 }}
                      transition={{ type: "spring", stiffness: 480, damping: 24, mass: 0.5 }}
                      className={cn(
                        "flex min-h-12 items-center gap-3 rounded-2xl border px-3.5 py-2.5 text-left text-sm transition-colors duration-150",
                        state === "idle" && "border-mist-100/15 bg-arena-900/70 text-mist-100 hover:border-flux-400/60 hover:bg-arena-800/70",
                        state === "correct" && "border-flux-400 bg-flux-400/20 text-mist-100",
                        state === "wrong" && "border-coral-500 bg-coral-500/20 text-mist-100",
                        state === "dim" && "border-mist-100/10 bg-arena-900/40 text-mist-400/60",
                        answered && "cursor-not-allowed",
                      )}
                    >
                      <span
                        className={cn(
                          "mono-code flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border text-xs font-semibold",
                          state === "correct"
                            ? "border-flux-400 text-flux-400"
                            : state === "wrong"
                              ? "border-coral-500 text-coral-500"
                              : "border-mist-100/20 text-mist-400",
                        )}
                      >
                        {state === "correct" ? <Check className="h-3.5 w-3.5" /> : state === "wrong" ? <X className="h-3.5 w-3.5" /> : "ABCD"[optionIndex]}
                      </span>
                      {option}
                    </motion.button>
                  );
                })}
              </div>

              <AnimatePresence>
                {answered ? (
                  <motion.div
                    initial={reduced ? { opacity: 0 } : { opacity: 0, y: 8 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ duration: reduced ? 0 : 0.25 }}
                    className="mt-4 flex flex-wrap items-center justify-between gap-3"
                  >
                    <p className="text-sm text-mist-400">
                      <span className={cn("font-semibold", chosen === question.correctIndex ? "text-flux-400" : "text-coral-500")}>
                        {chosen === question.correctIndex ? "Correct!" : "Not this time."}
                      </span>{" "}
                      {question.explanation}
                    </p>
                    <button
                      type="button"
                      onClick={next}
                      className="inline-flex h-10 items-center gap-2 rounded-full bg-gradient-flux px-4 text-sm font-semibold text-white shadow-glow-flux"
                    >
                      {index + 1 < SAMPLE_QUESTIONS.length ? "Next question" : "See the podium"}
                      <ArrowRight className="h-4 w-4" />
                    </button>
                  </motion.div>
                ) : null}
              </AnimatePresence>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Floating "+points" popup */}
        <div className="pointer-events-none absolute -top-1 right-4 h-0 w-0">
          <AnimatePresence>
            {popup ? (
              <motion.span
                key={popup.id}
                initial={reduced ? { opacity: 0 } : { opacity: 0, y: 6, scale: 0.85 }}
                animate={reduced ? { opacity: 1 } : { opacity: 1, y: -30, scale: 1 }}
                exit={reduced ? { opacity: 0 } : { opacity: 0, y: -52 }}
                transition={{ duration: reduced ? 0.15 : 0.95, ease: [0.16, 1, 0.3, 1] }}
                onAnimationComplete={() => setPopup(null)}
                className="mono-code absolute right-0 whitespace-nowrap text-lg font-bold text-flux-400"
              >
                +{formatScore(popup.points)}
              </motion.span>
            ) : null}
          </AnimatePresence>
        </div>
      </div>

      {/* Mini live leaderboard — rows reorder by layout as you score. */}
      <div className="mt-5 border-t border-mist-100/10 pt-4">
        <p className="text-xs tracking-[0.18em] text-mist-400 uppercase">Sample lobby</p>
        <ol className="mt-2.5 space-y-1.5">
          {board.map((row) => {
            const isYou = row.name === "You";
            return (
              <motion.li
                key={row.name}
                layout={!reduced}
                transition={reduced ? { duration: 0.001 } : { type: "spring", stiffness: 340, damping: 28 }}
                className={cn(
                  "relative flex items-center justify-between overflow-hidden rounded-xl px-3 py-1.5 text-sm",
                  isYou ? "bg-flux-400/10 text-flux-400" : "text-mist-400",
                )}
              >
                <motion.span
                  aria-hidden
                  className={cn("absolute inset-y-0 left-0 rounded-xl", isYou ? "bg-flux-400/15" : "bg-mist-100/5")}
                  initial={false}
                  animate={{ width: `${(row.score / topScore) * 100}%` }}
                  transition={reduced ? { duration: 0.001 } : { duration: 0.45, ease: [0.16, 1, 0.3, 1] }}
                />
                <span className="relative text-mist-100">{row.name}</span>
                <span className="relative mono-code text-xs">{formatScore(row.score)}</span>
              </motion.li>
            );
          })}
        </ol>
      </div>
    </div>
  );
}