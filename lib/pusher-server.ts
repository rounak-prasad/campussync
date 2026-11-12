import Pusher from "pusher";

const appId = process.env.PUSHER_APP_ID;
const key = process.env.PUSHER_KEY;
const secret = process.env.PUSHER_SECRET;
const cluster = process.env.PUSHER_CLUSTER || "ap2";

const isConfigured = Boolean(appId && key && secret);

export const pusherServer = isConfigured
  ? new Pusher({
      appId: appId!,
      key: key!,
      secret: secret!,
      cluster,
      useTLS: true,
    })
  : null;

/**
 * Fire a Pusher event without ever throwing into the request path.
 * If Pusher is not configured (no env vars), this is a no-op so the app
 * still works end-to-end in local dev without a Pusher account.
 */
export async function triggerPusher(
  channel: string | string[],
  event: string,
  data: unknown
): Promise<void> {
  if (!pusherServer) {
    console.warn(`[pusher] not configured — skipping "${event}"`);
    return;
  }
  try {
    await pusherServer.trigger(channel, event, data);
  } catch (err) {
    console.error(`[pusher] failed to trigger "${event}":`, err);
  }
}
