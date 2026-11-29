"use client";

import { motion, useReducedMotion } from "framer-motion";

/* ------------------------------------------------------------------ */
/* How it works — a connected energy conduit with glowing numbered     */
/* nodes. Horizontal on desktop, vertical on mobile. Each step lights  */
/* up as it scrolls into view (whileInView), and everything freezes to */
/* an instant reveal under prefers-reduced-motion.                     */
/* ------------------------------------------------------------------ */

const STEPS = [
  {
    step: "01",
    title: "Pick a quiz",
    copy: "Choose from public quizzes or build your own — no install, no account for players.",
  },
  {
    step: "02",
    title: "Share the code",
    copy: "One link joins every phone in the room instantly, straight from your meeting chat.",
  },
  {
    step: "03",
    title: "Play live",
    copy: "Answer on your device and climb the live leaderboard, with a podium at the end.",
  },
] as const;

const EASE = [0.16, 1, 0.3, 1] as const;

export function HowItWorks() {
  const reduced = useReducedMotion() ?? false;

  return (
    <div className="relative">
      {/* ---------------- energy conduit ---------------- */}
      {/* desktop: the conduit runs between the three nodes */}
      <div
        aria-hidden
        className="absolute inset-x-0 top-[1.4rem] hidden h-px sm:block"
      >
        <div className="mx-auto h-px w-[72%] bg-gradient-to-r from-transparent via-[#2e2a6e] to-transparent" />
        <motion.div
          className="absolute inset-y-0 left-[14%] h-px origin-left bg-gradient-to-r from-transparent via-[#c084fc] to-transparent shadow-[0_0_12px_rgba(217,70,239,0.65)]"
          initial={reduced ? { scaleX: 1 } : { scaleX: 0 }}
          whileInView={{ scaleX: 1 }}
          viewport={{ once: true, amount: 0.4 }}
          transition={{ duration: reduced ? 0 : 1.4, ease: "easeInOut" }}
        />
      </div>
      {/* mobile: a vertical conduit down the spine */}
      <div
        aria-hidden
        className="absolute top-6 bottom-6 left-[1.4rem] w-px bg-gradient-to-b from-transparent via-[#2e2a6e] to-transparent sm:hidden"
      />

      {/* ---------------- nodes ---------------- */}
      <ol className="relative grid gap-12 sm:grid-cols-3 sm:gap-8">
        {STEPS.map((item, index) => (
          <motion.li
            key={item.step}
            className="relative pl-14 sm:pl-0"
            initial="hidden"
            whileInView="shown"
            viewport={{ once: true, amount: 0.4 }}
            variants={{
              /* same variant shape in both modes — see QuizCard for why */
              hidden: { opacity: reduced ? 1 : 0, y: reduced ? 0 : 18 },
              shown: {
                opacity: 1,
                y: 0,
                transition: {
                  duration: reduced ? 0.001 : 0.5,
                  delay: reduced ? 0 : index * 0.14,
                  ease: EASE,
                },
              },
            }}
          >
            {/* glowing numbered node */}
            <motion.div
              className="node-ring node-core absolute top-0 left-0 grid h-11 w-11 place-items-center rounded-full sm:relative"
              initial={reduced ? { scale: 1, opacity: 1 } : { scale: 0.55, opacity: 0 }}
              whileInView={{ scale: 1, opacity: 1 }}
              viewport={{ once: true, amount: 0.5 }}
              transition={
                reduced
                  ? { duration: 0.001 }
                  : { type: "spring", stiffness: 320, damping: 20, delay: index * 0.14 }
              }
            >
              <span className="mono-code text-sm font-semibold text-flux-300">{item.step}</span>
              <motion.span
                aria-hidden
                className="absolute inset-0 rounded-full border border-neon-400/70"
                initial={reduced ? { opacity: 0.45, scale: 1 } : { opacity: 0, scale: 1.5 }}
                whileInView={{ opacity: 0.45, scale: 1 }}
                viewport={{ once: true, amount: 0.5 }}
                transition={
                  reduced
                    ? { duration: 0.001 }
                    : { duration: 0.8, delay: 0.2 + index * 0.14, ease: "easeOut" }
                }
              />
            </motion.div>

            <h3 className="font-display mt-0 text-lg font-semibold text-mist-100 sm:mt-6">
              {item.title}
            </h3>
            <p className="mt-2 max-w-sm text-sm leading-relaxed text-mist-400">{item.copy}</p>
          </motion.li>
        ))}
      </ol>
    </div>
  );
}