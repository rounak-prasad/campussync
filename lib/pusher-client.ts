"use client";

import PusherJS from "pusher-js";

let client: PusherJS | null = null;

/**
 * Lazily create a single shared Pusher browser client.
 * Returns null when public Pusher env vars are absent so components can
 * gracefully degrade (no real-time, but no crashes) in local dev.
 */
export function getPusherClient(): PusherJS | null {
  const key = process.env.NEXT_PUBLIC_PUSHER_KEY;
  const cluster = process.env.NEXT_PUBLIC_PUSHER_CLUSTER;

  if (!key || !cluster) {
    return null;
  }

  if (!client) {
    client = new PusherJS(key, {
      cluster,
      channelAuthorization: { endpoint: "/api/pusher/auth", transport: "ajax" },
    });
  }
  return client;
}
