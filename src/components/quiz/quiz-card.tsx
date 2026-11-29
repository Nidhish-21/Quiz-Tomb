"use client";

import Link from "next/link";
import { ArrowUpRight, HelpCircle, Timer, Users } from "lucide-react";
import { motion, useReducedMotion } from "framer-motion";
import { CATEGORY_LABELS, LIMITS } from "@/lib/constants";
import { cn, formatScore } from "@/lib/utils";
import type { Quiz } from "@/lib/types";
import { Badge } from "@/components/ui/badge";
import { ArtworkParallax } from "./category-artwork";

/**
 * Game-select lobby card.
 *
 * Cosmic indigo base + glass layers, a bespoke per-category cover header, a
 * 3D-feel lift on hover and a neon magenta/blue edge-highlight sheen.
 * Everything decorative is aria-hidden; the card itself stays one link with a
 * real focus ring.
 */
export function QuizCard({ quiz, index = 0 }: { quiz: Quiz; index?: number }) {
  const reduced = useReducedMotion();
  const category = CATEGORY_LABELS[quiz.category];

  return (
    <motion.div
      className="h-full"
      initial="hidden"
      whileInView="rise"
      whileHover={reduced ? undefined : "hover"}
      viewport={{ once: true, amount: 0.2 }}
      variants={{
        /* Reduced motion keeps the same variant shape but zeroes the transform:
           `useReducedMotion()` is null on the first paint, and a variant swap
           must never leave a stale y offset behind. */
        hidden: { opacity: reduced ? 1 : 0, y: reduced ? 0 : 22 },
        rise: {
          opacity: 1,
          y: 0,
          transition: reduced
            ? { duration: 0.001 }
            : { duration: 0.45, delay: index * 0.06, ease: [0.16, 1, 0.3, 1] },
        },
        ...(reduced
          ? {}
          : {
              hover: {
                y: -6,
                transition: { type: "spring", stiffness: 320, damping: 26, mass: 0.6 },
              },
            }),
      }}
    >
      <Link
        href={`/quizzes/${quiz.slug}`}
        className={cn(
          "group relative flex h-full flex-col overflow-hidden rounded-card",
          "border border-mist-100/10 bg-arena-900/90",
          "transition-colors duration-300 hover:border-flux-400/50",
          "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-flux-400",
        )}
      >
        {/* ---- cover header: bespoke artwork + cosmic volumetric wash ---- */}
        <div className="relative h-36 overflow-hidden border-b border-mist-100/5">
          <ArtworkParallax category={quiz.category} />
          <div
            aria-hidden
            className="absolute inset-0 bg-gradient-to-t from-arena-900 via-arena-900/45 to-transparent"
          />

          <div className="absolute top-3 left-3">
            <Badge tone="flux" className="border-flux-400/40 bg-arena-950/75 text-flux-400 backdrop-blur">
              {category}
            </Badge>
          </div>
          <p className="mono-code absolute right-3 bottom-3 text-xs text-mist-100/85">
            {formatScore(quiz.questionCount)} Q
          </p>
        </div>

        {/* ---- body ---- */}
        <div className="flex flex-1 flex-col p-5">
          <h3 className="font-display text-lg leading-snug font-semibold text-mist-100 transition-colors group-hover:text-flux-400">
            {quiz.title}
          </h3>
          <p className="mt-2 line-clamp-2 text-sm leading-relaxed text-mist-400">
            {quiz.description || "A fast live quiz with a final podium."}
          </p>

          <div className="mt-5 flex flex-wrap items-center gap-x-4 gap-y-2 border-t border-mist-100/10 pt-4 text-xs text-mist-400">
            <span className="inline-flex items-center gap-1.5">
              <Timer className="h-3.5 w-3.5" />
              {estimateMinutes(quiz.questionCount)} min
            </span>
            <span className="inline-flex items-center gap-1.5">
              <HelpCircle className="h-3.5 w-3.5" />
              {quiz.questionCount} questions
            </span>
            <span className="inline-flex items-center gap-1.5">
              <Users className="h-3.5 w-3.5" />
              {formatScore(LIMITS.maxParticipants)} seats
            </span>
            <span className="ml-auto inline-flex items-center gap-1 font-semibold text-flux-400">
              Launch Match
              <ArrowUpRight className="h-4 w-4 transition-transform duration-300 group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
            </span>
          </div>
        </div>

        {/* ---- animated edge highlight ---- */}
        <span
          aria-hidden
          className={cn(
            "pointer-events-none absolute inset-0 rounded-card opacity-0 transition-opacity duration-300",
            "group-hover:opacity-100",
          )}
          style={{
            background:
              "linear-gradient(140deg, rgba(129,140,248,0.2), transparent 38%, transparent 62%, rgba(232,121,249,0.18))",
            boxShadow: "inset 0 0 0 1px rgba(167,139,250,0.4), inset 0 0 28px -10px rgba(217,70,239,0.5)",
          }}
        />
      </Link>
    </motion.div>
  );
}

export function estimateMinutes(questionCount: number): number {
  return Math.max(2, Math.ceil(questionCount * 0.9));
}

export function QuizCardSkeleton() {
  return (
    <div className="surface overflow-hidden rounded-card">
      <div className="h-36 w-full animate-pulse bg-arena-800/70" />
      <div className="space-y-3 p-5">
        <div className="h-5 w-3/4 animate-pulse rounded bg-arena-800/70" />
        <div className="h-4 w-full animate-pulse rounded bg-arena-800/70" />
        <div className="h-4 w-2/3 animate-pulse rounded bg-arena-800/70" />
      </div>
    </div>
  );
}