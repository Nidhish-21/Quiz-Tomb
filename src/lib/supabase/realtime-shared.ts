/** Client-safe realtime helpers (SPEC §6.1). */
import type { RealtimeChannel } from "@supabase/supabase-js";
import { getBrowserSupabaseClient } from "./browser";

export const roomTopic = (code: string) => `room:${code.trim()}`;

export function createRoomChannel(code: string): RealtimeChannel {
  const supabase = getBrowserSupabaseClient();
  return supabase.channel(roomTopic(code), {
    config: {
      private: true,
      // supabase-js generates a fresh presence key per client.
      presence: { key: undefined },
      // The host must not re-render from its own broadcast: it already has the
      // authoritative result from the Server Action.
      broadcast: { self: false, ack: false },
    },
  });
}

export function isRoomTopic(topic: string): boolean {
  return topic.startsWith("room:") && topic.length > 5;
}