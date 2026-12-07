"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { getBrowserSupabaseClient } from "@/lib/supabase/browser";
import { createRoomChannel } from "@/lib/supabase/realtime-shared";
import type { PresenceMeta, RealtimeEvent } from "@/lib/types";

export interface UseRoomChannelOptions {
  code: string;
  role: "host" | "player";
  presence?: PresenceMeta | null;
  onEvent?: (event: RealtimeEvent) => void;
  onPresence?: (players: PresenceMeta[]) => void;
}

/** Game-state events the room channel relays (SPEC §6.4). */
const GAME_EVENTS = [
  "QUESTION_STARTED",
  "REVEAL",
  "LEADERBOARD",
  "FINISHED",
  "ROOM_CLOSED",
  "PARTICIPANT_KICKED",
] as const;

type GameEvent = (typeof GAME_EVENTS)[number];

function flattenPresence(state: Record<string, PresenceMeta[]>): PresenceMeta[] {
  const byId = new Map<string, PresenceMeta>();
  for (const entries of Object.values(state)) {
    for (const meta of entries) {
      const key = meta.participantId ?? meta.name ?? meta.joinedAt;
      if (!byId.has(key)) byId.set(key, meta);
    }
  }
  return [...byId.values()].sort((a, b) => {
    if (a.joinedAt === b.joinedAt) return (a.name ?? "").localeCompare(b.name ?? "");
    return a.joinedAt < b.joinedAt ? -1 : 1;
  });
}

/**
 * Subscribes to the private room channel: Presence for the roster, plus the
 * server-side game-state broadcasts (SPEC §6.6). Players track presence; the
 * host only observes. On SUBSCRIBED the caller re-syncs from `get_room_snapshot`.
 */
export function useRoomChannel({ code, role, presence, onEvent, onPresence }: UseRoomChannelOptions): {
  connected: boolean;
  resubscribed: number;
} {
  const [connected, setConnected] = useState(false);
  const [resubscribed, setResubscribed] = useState(0);
  const channelRef = useRef<ReturnType<typeof createRoomChannel> | null>(null);
  const handlers = useRef({ onEvent, onPresence });

  // Keep the latest callbacks without re-subscribing (assigned after render).
  useEffect(() => {
    handlers.current = { onEvent, onPresence };
  }, [onEvent, onPresence]);

  const emitPresence = useCallback(() => {
    const channel = channelRef.current;
    if (!channel) return;
    handlers.current.onPresence?.(flattenPresence(channel.presenceState() as Record<string, PresenceMeta[]>));
  }, []);

  useEffect(() => {
    if (!code) return;
    const channel = createRoomChannel(code);
    channelRef.current = channel;

    // One presence listener for sync/join/leave (the `'*'` wildcard overload).
    channel.on("presence", { event: "*" }, emitPresence);

    for (const event of GAME_EVENTS) {
      channel.on("broadcast", { event }, (message: { payload?: unknown }) => {
        handlers.current.onEvent?.({ event: event as GameEvent, payload: message.payload } as RealtimeEvent);
      });
    }

    channel.subscribe((status) => {
      if (status === "SUBSCRIBED") {
        setConnected(true);
        setResubscribed((n) => n + 1);
      } else {
        setConnected(false);
      }
    });

    return () => {
      const supabase = getBrowserSupabaseClient();
      void supabase.removeChannel(channel);
      channelRef.current = null;
      setConnected(false);
    };
  }, [code, role, emitPresence]);

  // Re-track whenever a player's presence payload changes (name/join).
  useEffect(() => {
    const channel = channelRef.current;
    if (role !== "player" || !presence || !channel || !connected) return;
    void channel.track(presence).catch(() => undefined);
  }, [role, presence, connected]);

  return { connected, resubscribed };
}