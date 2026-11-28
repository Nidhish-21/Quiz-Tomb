"use client";

import { useCallback, useRef, useState } from "react";

export interface ServerClock {
  /** serverTime − localTime, in ms. Positive when the server clock is ahead. */
  offsetMs: number;
  /** Sample the offset from any server-issued ISO timestamp (startedAt, Date header). */
  syncFrom: (iso: string | null | undefined) => void;
}

/**
 * Estimates the offset between the server clock and the device clock so
 * countdowns survive device clock skew (SPEC §6.7 / §14.4). This project has no
 * server-side auto-advance: only the host moves the room forward, so a single
 * correction per question is enough.
 */
export function useServerClock(): ServerClock {
  const [offsetMs, setOffsetMs] = useState(0);
  const offsetRef = useRef(0);

  const syncFrom = useCallback((iso: string | null | undefined) => {
    if (!iso) return;
    const serverTime = new Date(iso).getTime();
    if (!Number.isFinite(serverTime)) return;
    const next = serverTime - Date.now();
    offsetRef.current = next;
    setOffsetMs(next);
  }, []);

  return { offsetMs, syncFrom };
}