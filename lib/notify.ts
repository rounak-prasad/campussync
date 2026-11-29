import { prisma } from "@/lib/prisma";
import { CHANNELS, type Channel, type Message } from "@/lib/channels";

/**
 * Phase 7 §4c — route notifications by importance, proportionally (don't spam).
 * High-stakes events (a new EFFECTIVE rule that binds you, an SLA breach, a
 * grievance status change, a notice targeting your cohort) reach the loud
 * channels (PUSH/SMS/WHATSAPP); routine items stay in-app/email. Preferences
 * and quiet hours are respected. Every channel no-ops gracefully when unset.
 */

export type Importance = "HIGH" | "ROUTINE";

const ROUTINE_CHANNELS: Channel[] = ["IN_APP", "EMAIL"];
const LOUD_CHANNELS: Channel[] = ["PUSH", "SMS", "WHATSAPP"];

function inQuietHours(now: Date, start: number | null, end: number | null): boolean {
  if (start == null || end == null) return false;
  const h = now.getHours();
  return start <= end ? h >= start && h < end : h >= start || h < end; // wrap past midnight
}

/**
 * Notify one user. `importance` decides the channel set; the user's
 * NotificationPreference narrows it and quiet hours mute the loud channels.
 * IN_APP is always delivered (it's the pull feed — you can't opt out of it).
 */
export async function notify(
  userId: string,
  msg: Message,
  importance: Importance = "ROUTINE"
): Promise<{ delivered: Channel[] }> {
  const [user, pref] = await Promise.all([
    prisma.user.findUnique({
      where: { id: userId },
      select: { email: true, phone: true, phoneVerified: true },
    }),
    prisma.notificationPreference.findUnique({ where: { userId } }),
  ]);
  if (!user) return { delivered: [] };

  // Candidate channels by importance.
  let candidates: Channel[] =
    importance === "HIGH" ? [...ROUTINE_CHANNELS, ...LOUD_CHANNELS] : [...ROUTINE_CHANNELS];

  // Preferences narrow the set (but IN_APP is always kept).
  if (pref && pref.channels.length > 0) {
    const opted = new Set(pref.channels as Channel[]);
    candidates = candidates.filter((c) => c === "IN_APP" || opted.has(c));
  }

  // Quiet hours mute the loud channels; quiet items still land in-app/email.
  if (inQuietHours(new Date(), pref?.quietStart ?? null, pref?.quietEnd ?? null)) {
    candidates = candidates.filter((c) => !LOUD_CHANNELS.includes(c));
  }

  const recipient = {
    userId,
    email: user.email,
    phone: user.phone,
    phoneVerified: user.phoneVerified,
    optedChannels: pref?.channels ?? [],
  };
  const delivered: Channel[] = [];
  for (const c of candidates) {
    const adapter = CHANNELS[c];
    if (!adapter.configured()) continue; // graceful no-op when keys are absent
    try {
      await adapter.send(recipient, msg);
      delivered.push(c);
    } catch (err) {
      console.error(`[notify] ${c} failed for ${userId}:`, err);
    }
  }
  return { delivered };
}

/** Fan out the same message to many users (best-effort, parallel). */
export async function notifyMany(
  userIds: string[],
  msg: Message,
  importance: Importance = "ROUTINE"
): Promise<void> {
  await Promise.all(userIds.map((id) => notify(id, msg, importance).catch(() => undefined)));
}
