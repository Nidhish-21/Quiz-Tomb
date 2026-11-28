"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  closeRoom,
  finishQuiz,
  forceReveal,
  nextQuestion,
  refreshHostSnapshot,
  showLeaderboard,
  startQuiz,
} from "@/actions/rooms";
import type { ActionErrorCode, ActionResult, RoomSnapshot } from "@/lib/types";

export interface HostRoomControls {
  snapshot: RoomSnapshot;
  version: number;
  busy: boolean;
  lastError: { code: ActionErrorCode; message: string } | null;
  start: () => Promise<boolean>;
  forceReveal: () => Promise<boolean>;
  showLeaderboard: () => Promise<boolean>;
  next: () => Promise<boolean>;
  finish: () => Promise<boolean>;
  close: () => Promise<boolean>;
  refresh: () => Promise<void>;
  applySnapshot: (snapshot: RoomSnapshot) => void;
  clearError: () => void;
}

/**
 * Host dashboard state: the room snapshot, the optimistic-lock `version`, and
 * the phase transitions (SPEC §10.4). Every transition carries the version the
 * dashboard last rendered; a mismatch triggers a silent refresh (SPEC §7.3).
 */
export function useHostRoom(code: string, initial: RoomSnapshot): HostRoomControls {
  const [snapshot, setSnapshot] = useState<RoomSnapshot>(initial);
  const [busy, setBusy] = useState(false);
  const [lastError, setLastError] = useState<{ code: ActionErrorCode; message: string } | null>(null);
  const versionRef = useRef(snapshot.room.version);

  // Mirror the latest optimistic-lock version into a ref (updated after render).
  useEffect(() => {
    versionRef.current = snapshot.room.version;
  }, [snapshot.room.version]);

  const refresh = useCallback(async () => {
    const result = await refreshHostSnapshot(code);
    if (result.ok) setSnapshot(result.data);
  }, [code]);

  const run = useCallback(
    async (fn: (version: number) => Promise<ActionResult<RoomSnapshot>>): Promise<boolean> => {
      setBusy(true);
      setLastError(null);
      const result = await fn(versionRef.current);
      setBusy(false);
      if (result.ok) {
        setSnapshot(result.data);
        return true;
      }
      if (
        result.code === "STALE_VERSION" ||
        result.code === "ROOM_EXPIRED" ||
        result.code === "ROOM_NOT_FOUND"
      ) {
        setSnapshot((current) => current); // keep last good state
        await refresh();
        setLastError({ code: result.code, message: result.error });
        return false;
      }
      setSnapshot((current) => current);
      setLastError({ code: result.code, message: result.error });
      return false;
    },
    [refresh],
  );

  const close = useCallback(async (): Promise<boolean> => {
    setBusy(true);
    setLastError(null);
    const result = await closeRoom(code);
    setBusy(false);
    if (result.ok) return true;
    setLastError({ code: result.code, message: result.error });
    return false;
  }, [code]);

  return {
    snapshot,
    version: snapshot.room.version,
    busy,
    lastError,
    start: useCallback(() => run((v) => startQuiz(code, v)), [run, code]),
    forceReveal: useCallback(() => run((v) => forceReveal(code, v)), [run, code]),
    showLeaderboard: useCallback(() => run((v) => showLeaderboard(code, v)), [run, code]),
    next: useCallback(() => run((v) => nextQuestion(code, v)), [run, code]),
    finish: useCallback(() => run((v) => finishQuiz(code, v)), [run, code]),
    close,
    refresh,
    applySnapshot: setSnapshot,
    clearError: useCallback(() => setLastError(null), []),
  };
}