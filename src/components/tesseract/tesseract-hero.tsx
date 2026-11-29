"use client";

import dynamic from "next/dynamic";
import { useReducedMotion } from "framer-motion";

/* The WebGL field is client-only and heavy: keep it out of the server-rendered
   HTML and out of the marketing route's initial JS payload. */
const HyperspaceField = dynamic(
  () => import("./hyperspace").then((mod) => mod.HyperspaceField),
  { ssr: false },
);

/**
 * Decorative deep-void tesseract behind the marketing hero.
 *
 * Sits as the first layer of the hero section: the void canvas is masked out
 * toward the bottom so it dissolves into the page's arena backdrop, the hero
 * copy paints above it, and the OS "reduce motion" setting calms the field and
 * shows an on-screen note.
 */
export function TesseractHero() {
  const reduced = useReducedMotion() ?? false;

  return (
    <>
      <div className="tesseract-hero" aria-hidden="true">
        <HyperspaceField reduced={reduced} />
      </div>
      {/* Always in the HTML (hidden by CSS) so the initial markup is identical
          on the server and the client — a JS-conditional render mismatches the
          prerendered HTML for `prefers-reduced-motion` visitors. */}
      <p className="tesseract-reduced-note">REDUCED MOTION · CALMED FIELD</p>
    </>
  );
}