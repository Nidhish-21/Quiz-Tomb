"use client";

import Link from "next/link";
import { ArrowRight, Layers } from "lucide-react";
import { motion, useReducedMotion } from "framer-motion";
import type { SportCategory } from "@/lib/types";
import { cn } from "@/lib/utils";
import { ArtworkParallax } from "./category-artwork";

/* ------------------------------------------------------------------ */
/* Distinct identities per category — the artwork, not a tint, is what  */
/* tells them apart, so every tile carries its own lighting angle and   */
/* hover motion.                                                       */
/* ------------------------------------------------------------------ */

const TILE_META: Record<
  SportCategory,
  {
    /** hover parallax distance + how far the artwork scales */
    drift: number;
    /** which corner the rim light catches */
    rim: string;
    /** accent used for the luminous border + count chip */
    accent: string;
    kicker: string;
  }
> = {
  kabaddi: {
    drift: 1.15,
    rim: "top",
    accent: "#60a5fa",
    kicker: "Raid · tackle · all-in",
  },
  cricket: {
    drift: 0.85,
    rim: "top-right",
    accent: "#a78bfa",
    kicker: "Formats · records · rivalries",
  },
  football: {
    drift: 0.95,
    rim: "bottom-left",
    accent: "#38bdf8",
    kicker: "Leagues · legends · goals",
  },
  athletics: {
    drift: 1.35,
    rim: "right",
    accent: "#f0abfc",
    kicker: "Track · field · records",
  },
  fun_trivia: {
    drift: 0.7,
    rim: "top",
    accent: "#e879f9",
    kicker: "Warm-ups · breakouts",
  },
};

const RIM_GRADIENT: Record<string, string> = {
  top: "linear-gradient(to bottom, rgba(129,140,248,0.26), transparent 46%)",
  "top-right": "linear-gradient(215deg, rgba(217,70,239,0.26), transparent 52%)",
  "bottom-left": "linear-gradient(45deg, rgba(59,130,246,0.24), transparent 52%)",
  right: "linear-gradient(to left, rgba(224,121,249,0.24), transparent 48%)",
};

export interface CategoryTileProps {
  value: SportCategory;
  label: string;
  blurb: string;
  count: number;
}

/**
 * One game-select tile: bespoke backdrop, luminous border on hover, clear
 * hierarchy of title → blurb → count. Renders as a link so keyboard and
 * screen-reader users get the normal affordances.
 */
export function CategoryTile({ value, label, blurb, count }: CategoryTileProps) {
  const reduced = useReducedMotion();
  const meta = TILE_META[value];

  return (
    <motion.div
      className="h-full"
      initial="hidden"
      whileInView="rise"
      whileHover={reduced ? undefined : "hover"}
      viewport={{ once: true, amount: 0.25 }}
      variants={{
        /* same variant shape in both modes — see QuizCard for why */
        hidden: { opacity: reduced ? 1 : 0, y: reduced ? 0 : 22 },
        rise: {
          opacity: 1,
          y: 0,
          transition: reduced ? { duration: 0.001 } : { duration: 0.45, ease: [0.16, 1, 0.3, 1] },
        },
        ...(reduced
          ? {}
          : { hover: { y: -6, transition: { type: "spring", stiffness: 320, damping: 26 } } }),
      }}
    >
      <Link
        href={`/quizzes?category=${value}`}
        className={cn(
          "group relative flex h-full flex-col overflow-hidden rounded-card",
          "border border-mist-100/10 bg-arena-900/85",
          "transition-colors duration-300 hover:border-flux-400/45",
          "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-flux-400",
        )}
      >
        {/* bespoke backdrop + this category's lighting angle */}
        <ArtworkParallax category={value} distance={meta.drift} />
        <div
          aria-hidden
          className="absolute inset-0"
          style={{ background: RIM_GRADIENT[meta.rim] }}
        />
        <div
          aria-hidden
          className="absolute inset-0 bg-gradient-to-t from-arena-950/92 via-arena-950/45 to-transparent"
        />

        {/* luminous border activation */}
        <span
          aria-hidden
          className="pointer-events-none absolute inset-0 rounded-card opacity-0 transition-opacity duration-300 group-hover:opacity-100"
          style={{
            boxShadow: `inset 0 0 0 1px ${meta.accent}55, inset 0 0 30px -12px ${meta.accent}88`,
          }}
        />

        <div className="relative flex flex-1 flex-col p-5">
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="mono-code text-[0.62rem] tracking-[0.22em] text-mist-400/90 uppercase">
                {meta.kicker}
              </p>
              <h3 className="font-display mt-2 text-xl font-semibold text-mist-100 transition-colors group-hover:text-flux-400">
                {label}
              </h3>
            </div>
            <span className="inline-flex shrink-0 items-center gap-1.5 rounded-full border border-flux-400/25 bg-arena-950/70 px-3 py-1 text-xs font-semibold text-flux-400 backdrop-blur">
              <Layers className="h-3.5 w-3.5" />
              {count}
            </span>
          </div>

          <p className="mt-3 text-sm leading-relaxed text-mist-400">{blurb}</p>

          <span className="mt-5 inline-flex items-center gap-1.5 text-sm font-medium text-flux-400">
            Browse category
            <ArrowRight className="h-4 w-4 transition-transform duration-300 group-hover:translate-x-1" />
          </span>
        </div>
      </Link>
    </motion.div>
  );
}