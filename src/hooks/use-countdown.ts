"use client";

import { useEffect, useMemo, useState } from "react";

export interface CountdownState {
  remainingMs: number;
  remainingSeconds: number;
  expired: boolean;
}

/**
 * Countdown derived from the server `endsAt`, corrected once by the measured
 * clock offset (SPEC §6.7). Recomputes every animation frame-ish tick.
 *
 * remainingMs = endsAt (server clock) − local now − offset
 * where offset = serverTime − localTime, so this stays relative to the server.
 */
export function useCountdown(endsAt: string | null, serverOffsetMs = 0): CountdownState {
  const end = useMemo(() => {
    if (!endsAt) return null;
    const parsed = new Date(endsAt).getTime();
    return Number.isFinite(parsed) ? parsed : null;
  }, [endsAt]);

  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    if (end === null) return;
    const id = window.setInterval(() => setNow(Date.now()), 100);
    return () => window.clearInterval(id);
  }, [end]);

  const remainingMs = end === null ? 0 : Math.max(0, end - now - serverOffsetMs);
  return {
    remainingMs,
    remainingSeconds: Math.ceil(remainingMs / 1000),
    expired: end !== null && remainingMs <= 0,
  };
}