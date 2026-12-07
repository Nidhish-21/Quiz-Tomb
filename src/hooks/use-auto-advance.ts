"use client";

import { useEffect, useRef } from "react";
import { POLLING } from "@/lib/constants";
import type { PacingTarget } from "@/lib/pacing";

/** Never sleep longer than the base cadence, so drift self-heals. */
const MAX_WAIT_MS = POLLING.tickMs;
/** Inside this window, sleep exactly until the transition instead of polling. */
const PRECISE_WINDOW_MS = 4000;
/** Fire just after the server's due time (the RPC uses its own clock). */
const DUE_BUFFER_MS = 150;
/** Already past due → retry at this cadence (the RPC is rate-limited to 1/s). */
const LATE_RETRY_MS = 500;

/**
 * Drive the room clock precisely.
 *
 * Instead of blindly ticking every 3 s, sleep until `target.at` (the exact
 * moment `tick_room` will apply the transition), fire once, then let the new
 * snapshot re-arm the timer. A 3 s ceiling keeps a missed tick from stalling a
 * room, and a visibility listener catches up when a backgrounded tab returns.
 *
 * `tick` is kept in a ref so a changing closure never re-arms the timer.
 */
export function useAutoAdvance(
  active: boolean,
  target: PacingTarget | null,
  tick: () => Promise<void> | void,
) {
  const tickRef = useRef(tick);
  useEffect(() => {
    tickRef.current = tick;
  });

  const at = target?.at ?? null;

  useEffect(() => {
    if (!active || !at) return;

    let cancelled = false;
    let timer: number | undefined;

    const fire = async () => {
      if (cancelled || document.visibilityState === "hidden") return;
      await tickRef.current();
    };

    const schedule = () => {
      if (cancelled) return;
      const due = Date.parse(at);
      const wait = Number.isFinite(due)
        ? due - Date.now() + DUE_BUFFER_MS
        : MAX_WAIT_MS;
      const delay =
        wait <= 0
          ? LATE_RETRY_MS
          : wait <= PRECISE_WINDOW_MS
            ? wait
            : MAX_WAIT_MS;
      timer = window.setTimeout(async () => {
        await fire();
        schedule();
      }, delay);
    };

    const onVisible = () => {
      if (document.visibilityState === "visible") void fire();
    };

    // Catch up immediately (mount, or a transition that came due while hidden).
    void fire();
    schedule();
    document.addEventListener("visibilitychange", onVisible);

    return () => {
      cancelled = true;
      if (timer !== undefined) window.clearTimeout(timer);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [active, at]);
}
