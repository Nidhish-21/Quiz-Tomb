"use client";

import { useCallback, useState } from "react";
import type { JoinRoomResult } from "@/lib/types";

export interface StoredSession {
  participantId: string;
  sessionToken: string;
  displayName: string;
}

const keyFor = (code: string) => `sportify:session:${code}`;

function read(code: string): StoredSession | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(keyFor(code));
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<StoredSession>;
    if (!parsed || typeof parsed.sessionToken !== "string" || typeof parsed.displayName !== "string") {
      return null;
    }
    return {
      participantId: parsed.participantId ?? "",
      sessionToken: parsed.sessionToken,
      displayName: parsed.displayName,
    };
  } catch {
    return null;
  }
}

/**
 * Per-room player session persisted in localStorage so a reload or reconnect
 * restores the same participant (SPEC §6.7 / §11.6). The session token is the
 * identity; there is no auth user.
 */
export function usePlayerSession(code: string) {
  const [session, setSession] = useState<StoredSession | null>(() => read(code));
  const [prevCode, setPrevCode] = useState(code);

  // Re-read storage when the room code changes (render-time state adjustment).
  if (prevCode !== code) {
    setPrevCode(code);
    setSession(read(code));
  }

  const save = useCallback(
    (result: JoinRoomResult) => {
      const next: StoredSession = {
        participantId: result.participantId,
        sessionToken: result.sessionToken,
        displayName: result.displayName,
      };
      try {
        window.localStorage.setItem(keyFor(code), JSON.stringify(next));
      } catch {
        // Storage can be disabled in private mode; reconnect then falls back to a fresh join.
      }
      setSession(next);
    },
    [code],
  );

  const clear = useCallback(() => {
    try {
      window.localStorage.removeItem(keyFor(code));
    } catch {
      // ignore
    }
    setSession(null);
  }, [code]);

  return { session, save, clear };
}