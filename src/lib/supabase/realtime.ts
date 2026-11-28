import "server-only";
import { createAdminClient } from "./admin";
import { roomTopic } from "./realtime-shared";

/**
 * Server-side broadcast to a private room channel.
 *
 * The secret key is used, so RLS on `realtime.messages` is bypassed and the
 * message is delivered to the private channel without opening a WebSocket
 * (SPEC §6.5).
 */
export async function broadcastRoomEvent(
  code: string,
  event: string,
  payload: unknown,
): Promise<void> {
  const admin = createAdminClient();
  const channel = admin.channel(roomTopic(code), { config: { private: true } });
  try {
    const result = await channel.httpSend(event, payload);
    if (!result.success) {
      console.warn(`[realtime] broadcast ${event} failed:`, result.error);
    }
  } catch (err) {
    console.warn("[realtime] broadcast threw:", err);
  } finally {
    await admin.removeChannel(channel);
  }
}