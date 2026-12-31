import { createSignalRateLimiter } from "../tools/vendor/consoler/src/server/rate-limit.js";

// An outer message-rate guard, independent of the room's simulation token
// budget. Each connection owns its limiter and server-assigned identifier.
export const ROOM_MESSAGE_LIMIT = 180;
export const ROOM_MESSAGE_WINDOW_MS = 1000;

export function createRoomMessageGuard(connectionId, now = Date.now) {
  const limiter = createSignalRateLimiter({
    limit: ROOM_MESSAGE_LIMIT,
    windowMs: ROOM_MESSAGE_WINDOW_MS,
    maxPrincipals: 1,
    now,
  });
  const principal = String(connectionId);
  return () => limiter.consume(principal).allowed;
}
