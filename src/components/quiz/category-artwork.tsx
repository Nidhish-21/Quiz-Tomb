"use client";

import type { ReactNode } from "react";
import { motion, useReducedMotion } from "framer-motion";
import type { SportCategory } from "@/lib/types";
import { cn } from "@/lib/utils";

/* ==================================================================
   Bespoke category artwork.
   Five hand-built inline SVG scenes, one per sport, all drawn in the
   Quiz Tomb cosmos (deep-space indigo environment, electric blue →
   violet → magenta neon spotlights, arena beams and particle washes).
   They are plain vector marks — no raster assets, no chart libraries —
   so the landing page stays light and every section gets its identity.
   ================================================================== */

const INK = "#070314";
const CARD = "#0e0a24";
const VIOLET = "#3a2a72";
const FLUX = "#818cf8";
const NEON = "#e879f9";
const MIST = "#f8fafc";

interface SceneProps {
  id: string;
  children: ReactNode;
}

/** Shared <defs>: two cosmic volumetric washes every scene sits on. */
function Scene({ id, children }: SceneProps) {
  const fade = `${id}-fade`;
  const halo = `${id}-halo`;
  return (
    <svg
      viewBox="0 0 320 180"
      preserveAspectRatio="xMidYMid slice"
      className="h-full w-full"
      aria-hidden="true"
      focusable="false"
    >
      <defs>
        <linearGradient id={fade} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor={VIOLET} stopOpacity="0.55" />
          <stop offset="0.55" stopColor={CARD} stopOpacity="0.2" />
          <stop offset="1" stopColor={INK} stopOpacity="0" />
        </linearGradient>
        <radialGradient id={halo} cx="0.5" cy="0.12" r="0.85">
          <stop offset="0" stopColor={FLUX} stopOpacity="0.26" />
          <stop offset="0.5" stopColor={NEON} stopOpacity="0.1" />
          <stop offset="1" stopColor={NEON} stopOpacity="0" />
        </radialGradient>
      </defs>
      <rect width="320" height="180" fill={`url(#${fade})`} />
      <rect width="320" height="180" fill={`url(#${halo})`} />
      {children}
    </svg>
  );
}

/* ---------------- Kabaddi: arena floodlights + court geometry ---------------- */
function KabaddiArena() {
  return (
    <Scene id="kb">
      {/* floodlight cones from the roof line — one blue, one magenta */}
      <g opacity="0.6">
        <path d="M96 0 L44 118 L152 118 Z" fill={FLUX} opacity="0.08" />
        <path d="M232 0 L176 118 L288 118 Z" fill={NEON} opacity="0.08" />
        <path d="M96 0 L86 118 L106 118 Z" fill={FLUX} opacity="0.14" />
        <path d="M232 0 L222 118 L242 118 Z" fill={NEON} opacity="0.14" />
      </g>
      {/* the mat: baulk / bonus lines and the midline */}
      <g stroke={VIOLET} strokeWidth="1.2" opacity="0.95">
        <path d="M70 132 L250 132" />
        <path d="M70 108 L250 108" strokeDasharray="6 7" />
        <path d="M70 84 L250 84" strokeDasharray="6 7" />
        <path d="M70 60 L250 60" />
      </g>
      {/* centre live zone + electric violet rim */}
      <rect x="96" y="60" width="128" height="72" rx="4" fill={FLUX} opacity="0.06" />
      <rect
        x="98"
        y="62"
        width="124"
        height="68"
        rx="4"
        fill="none"
        stroke={FLUX}
        strokeWidth="1.4"
        opacity="0.6"
      />
      {/* raider lanes */}
      <g stroke={MIST} strokeWidth="0.8" opacity="0.18">
        <path d="M132 62 L132 130" />
        <path d="M188 62 L188 130" />
      </g>
      <circle cx="160" cy="96" r="4.5" fill={NEON} opacity="0.85" />
    </Scene>
  );
}

/* ---------------- Cricket: stadium arc, pitch, spotlights ---------------- */
function CricketStadium() {
  return (
    <Scene id="ck">
      {/* spotlight beams */}
      <g opacity="0.6">
        <path d="M40 0 L18 96 L86 76 Z" fill={FLUX} opacity="0.08" />
        <path d="M292 0 L306 100 L236 78 Z" fill={NEON} opacity="0.08" />
      </g>
      {/* stadium radial arc — concentric outfield rings */}
      <g fill="none" stroke={VIOLET} strokeWidth="1.1">
        <ellipse cx="160" cy="150" rx="112" ry="58" opacity="0.95" />
        <ellipse cx="160" cy="150" rx="86" ry="44" opacity="0.75" />
        <ellipse cx="160" cy="150" rx="60" ry="30" opacity="0.6" />
        <ellipse cx="160" cy="150" rx="34" ry="17" opacity="0.45" />
      </g>
      {/* inner ring glow */}
      <ellipse cx="160" cy="150" rx="34" ry="17" fill={FLUX} opacity="0.06" />
      {/* the pitch */}
      <path d="M150 122 L170 122 L176 62 L144 62 Z" fill={CARD} stroke={VIOLET} strokeWidth="1" />
      <path d="M157 108 L163 108 L165 76 L155 76 Z" fill={FLUX} opacity="0.1" />
      {/* stumps */}
      <g stroke={MIST} strokeWidth="1.2" opacity="0.5">
        <path d="M150 62 L150 56" />
        <path d="M157 62 L157 55" />
        <path d="M164 62 L164 55" />
      </g>
      <circle cx="160" cy="52" r="3" fill={NEON} opacity="0.9" />
    </Scene>
  );
}

/* ---------------- Football: tactical grid, penalty box, corner glow ---------------- */
function FootballPitch() {
  return (
    <Scene id="fb">
      {/* tactical grid */}
      <g stroke={VIOLET} strokeWidth="0.7" opacity="0.5">
        <path d="M0 44 L320 44" />
        <path d="M0 92 L320 92" />
        <path d="M0 140 L320 140" />
        <path d="M64 0 L64 180" />
        <path d="M128 0 L128 180" />
        <path d="M192 0 L192 180" />
        <path d="M256 0 L256 180" />
      </g>
      {/* halfway line + circle */}
      <circle cx="160" cy="92" r="26" fill="none" stroke={MIST} strokeWidth="1" opacity="0.22" />
      <path d="M160 0 L160 180" stroke={MIST} strokeWidth="1" opacity="0.16" />
      {/* penalty box + arc */}
      <g fill="none" stroke={FLUX} strokeWidth="1.3" opacity="0.65">
        <rect x="34" y="42" width="52" height="100" />
        <rect x="34" y="70" width="20" height="44" />
        <path d="M86 74 A26 26 0 0 1 86 110" />
      </g>
      {/* dramatic stadium corner glow — blue one side, magenta the other */}
      <g opacity="0.8">
        <circle cx="20" cy="20" r="52" fill={FLUX} opacity="0.07" />
        <circle cx="300" cy="160" r="60" fill={NEON} opacity="0.06" />
      </g>
      <circle cx="160" cy="92" r="3.5" fill={NEON} opacity="0.9" />
    </Scene>
  );
}

/* ---------------- Athletics: curved lanes + speed lines ---------------- */
function AthleticsTrack() {
  return (
    <Scene id="at">
      {/* curved running-track lanes in perspective */}
      <g fill="none" stroke={VIOLET} strokeWidth="1.1">
        <ellipse cx="160" cy="176" rx="150" ry="70" opacity="0.3" />
        <ellipse cx="160" cy="176" rx="150" ry="64" opacity="0.75" />
        <ellipse cx="160" cy="176" rx="150" ry="56" opacity="0.75" />
        <ellipse cx="160" cy="176" rx="150" ry="48" opacity="0.65" />
        <ellipse cx="160" cy="176" rx="150" ry="40" opacity="0.65" />
        <ellipse cx="160" cy="176" rx="150" ry="32" opacity="0.5" />
      </g>
      {/* start blocks */}
      <g fill={NEON} opacity="0.55">
        <rect x="146" y="140" width="8" height="3" rx="1" />
        <rect x="166" y="140" width="8" height="3" rx="1" />
      </g>
      {/* kinetic speed lines */}
      <g stroke={FLUX} strokeWidth="1" strokeLinecap="round">
        <path d="M18 44 L80 44" opacity="0.4" />
        <path d="M8 60 L58 60" opacity="0.24" />
        <path d="M232 92 L306 92" opacity="0.4" />
        <path d="M252 108 L312 108" opacity="0.24" />
        <path d="M244 60 L300 60" opacity="0.16" />
      </g>
      {/* runner streak */}
      <path
        d="M112 96 L138 96 M126 88 L142 88"
        stroke={MIST}
        strokeWidth="1.4"
        strokeLinecap="round"
        opacity="0.45"
      />
    </Scene>
  );
}

/* ---------------- Fun Trivia: nodes, question marks, prism ---------------- */
function TriviaPrism() {
  return (
    <Scene id="ft">
      {/* abstract node web */}
      <g stroke={VIOLET} strokeWidth="0.9" opacity="0.8">
        <path d="M48 120 L96 70 L164 96 L216 46 L272 84" fill="none" />
        <path d="M96 70 L64 34 M164 96 L146 140 M216 46 L268 132 M96 70 L164 96" fill="none" />
      </g>
      <g fill={MIST} opacity="0.4">
        <circle cx="48" cy="120" r="2.6" />
        <circle cx="64" cy="34" r="2.2" />
        <circle cx="146" cy="140" r="2.6" />
        <circle cx="268" cy="132" r="2.4" />
      </g>
      {/* neon prism */}
      <g opacity="0.9">
        <path d="M196 96 L232 132 L160 132 Z" fill="none" stroke={FLUX} strokeWidth="1.3" />
        <path d="M196 96 L196 132 L160 132 Z" fill={NEON} opacity="0.08" />
      </g>
      {/* floating question marks */}
      <g fill={FLUX} fontFamily="var(--font-display), sans-serif" fontSize="26" opacity="0.55">
        <text x="86" y="120">?</text>
        <text x="150" y="60" opacity="0.7">?</text>
        <text x="242" y="118" opacity="0.35">?</text>
      </g>
      <g fill={MIST} fontSize="14" opacity="0.3" fontFamily="var(--font-display), sans-serif">
        <text x="34" y="86">?</text>
        <text x="286" y="60">?</text>
      </g>
    </Scene>
  );
}

const SCENES: Record<SportCategory, () => ReactNode> = {
  kabaddi: KabaddiArena,
  cricket: CricketStadium,
  football: FootballPitch,
  athletics: AthleticsTrack,
  fun_trivia: TriviaPrism,
};

/** The raw scene for a category — no motion, safe for server rendering. */
export function CategoryArtwork({ category }: { category: SportCategory }) {
  const Scene = SCENES[category] ?? KabaddiArena;
  return <Scene />;
}

/**
 * The scene plus its hover parallax. The parent hover state is inherited from
 * the card around it via the "hover" variant label, so nothing here needs its
 * own listeners and reduced motion simply freezes the artwork.
 */
export function ArtworkParallax({
  category,
  className,
  distance = 1,
}: {
  category: SportCategory;
  className?: string;
  /** How far the artwork drifts on hover (0 = still). */
  distance?: number;
}) {
  const reduced = useReducedMotion();
  return (
    <motion.div
      aria-hidden
      className={cn("pointer-events-none absolute inset-0 overflow-hidden", className)}
      variants={
        reduced || distance === 0
          ? undefined
          : {
              hover: {
                scale: 1 + 0.06 * distance,
                x: 8 * distance,
                y: -4 * distance,
              },
            }
      }
      transition={{ type: "spring", stiffness: 170, damping: 24 }}
    >
      <CategoryArtwork category={category} />
    </motion.div>
  );
}