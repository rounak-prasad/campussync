import { prisma } from "@/lib/prisma";
import { sendGenericEmail } from "@/lib/mailer";
import { triggerPusher } from "@/lib/pusher-server";
import { channels, events } from "@/lib/realtime";

/**
 * Phase 7 §4c + Phase 12 — the channel registry. lib/mailer.ts generalised:
 * IN_APP now persists to `InAppNotification` and pushes live over Pusher so
 * employees see instant notifications across every module without polling.
 */

export type Channel = "IN_APP" | "EMAIL" | "PUSH" | "SMS" | "WHATSAPP";
export const ALL_CHANNELS: Channel[] = ["IN_APP", "EMAIL", "PUSH", "SMS", "WHATSAPP"];

export interface Recipient {
  userId: string;
  email?: string | null;
  phone?: string | null;
  phoneVerified?: boolean;
  optedChannels?: string[];
}

export interface Message {
  title: string;
  body: string;
  url?: string;
  kind?: string;
  actorName?: string | null;
  unitCode?: string | null;
}

export interface ChannelAdapter {
  channel: Channel;
  /** True when the channel has the config it needs to actually deliver. */
  configured(): boolean;
  send(to: Recipient, msg: Message): Promise<void>;
}

// --- IN_APP: persisted in InAppNotification + broadcast via Pusher ------------
const inApp: ChannelAdapter = {
  channel: "IN_APP",
  configured: () => true,
  async send(to, msg) {
    const href = msg.url || "/dashboard/my-work";
    const kind = msg.kind || "SYSTEM";
    try {
      const created = await prisma.inAppNotification.create({
        data: {
          userId: to.userId,
          kind,
          title: msg.title.slice(0, 200),
          body: msg.body.slice(0, 600),
          href,
          actorName: msg.actorName ?? null,
          unitCode: msg.unitCode ?? null,
        },
      });
      await triggerPusher(channels.user(to.userId), events.userNotification, {
        id: created.id,
        kind: created.kind,
        title: created.title,
        message: created.body,
        href: created.href,
        unitCode: created.unitCode,
        isRead: false,
        createdAt: created.createdAt.toISOString(),
      }).catch(() => {});
    } catch (err) {
      console.warn(`[channel:IN_APP] fallback log (${to.userId}): ${msg.title}`, err);
    }
  },
};

// --- EMAIL: reuse the SMTP transporter via the generic sender. ---------------
const email: ChannelAdapter = {
  channel: "EMAIL",
  configured: () => Boolean(process.env.SMTP_HOST && process.env.SMTP_USER),
  async send(to, msg) {
    if (!to.email) return;
    const link = msg.url ? `\n\n${msg.url}` : "";
    await sendGenericEmail(to.email, `[CampusSync] ${msg.title}`, `${msg.body}${link}`);
  },
};

// --- PUSH: Web Push (VAPID). Uses the optional `web-push` package if present;
// no-ops if it (or VAPID keys) is missing, so install is opt-in. --------------
const push: ChannelAdapter = {
  channel: "PUSH",
  configured: () => Boolean(process.env.VAPID_PUBLIC_KEY && process.env.VAPID_PRIVATE_KEY),
  async send(to, msg) {
    if (!this.configured()) return;
    // Non-literal specifier + webpackIgnore: optional dep, no build/type error
    // when `web-push` isn't installed (the channel simply no-ops).
    const pkg = "web-push";
    const mod: Record<string, unknown> | null = await import(/* webpackIgnore: true */ pkg).catch(() => null);
    const webpush = mod && ((mod.default ?? mod) as Record<string, (...args: unknown[]) => unknown>);
    if (!webpush) {
      console.warn("[channel:PUSH] web-push not installed — skipping");
      return;
    }
    webpush.setVapidDetails(
      process.env.VAPID_SUBJECT || "mailto:admin@campussync.local",
      process.env.VAPID_PUBLIC_KEY,
      process.env.VAPID_PRIVATE_KEY
    );
    const subs = await prisma.pushSubscription.findMany({ where: { userId: to.userId } });
    const payload = JSON.stringify({ title: msg.title, body: msg.body, url: msg.url });
    await Promise.all(
      subs.map(async (s) => {
        try {
          await webpush.sendNotification({ endpoint: s.endpoint, keys: s.keys }, payload);
        } catch {
          // Stale subscription → prune it.
          await prisma.pushSubscription.delete({ where: { id: s.id } }).catch(() => {});
        }
      })
    );
  },
};

// --- SMS / WHATSAPP: Twilio REST (no SDK). No-op if keys absent. -------------
async function twilioPost(params: URLSearchParams): Promise<void> {
  const sid = process.env.TWILIO_ACCOUNT_SID;
  const token = process.env.TWILIO_AUTH_TOKEN;
  if (!sid || !token) return;
  const auth = Buffer.from(`${sid}:${token}`).toString("base64");
  try {
    await fetch(`https://api.twilio.com/2010-04-01/Accounts/${sid}/Messages.json`, {
      method: "POST",
      headers: { Authorization: `Basic ${auth}`, "Content-Type": "application/x-www-form-urlencoded" },
      body: params,
      signal: AbortSignal.timeout(15000),
    });
  } catch (err) {
    console.error("[channel:twilio] send failed:", err);
  }
}

/**
 * Direct SMS to a raw number — used ONLY by the phone-OTP flow, which by
 * definition must reach an as-yet-unverified number. All other SMS goes through
 * the gated `sms` adapter below. No-ops when Twilio keys are absent.
 */
export async function sendOtpSms(phone: string, body: string): Promise<boolean> {
  if (!process.env.TWILIO_ACCOUNT_SID || !process.env.TWILIO_FROM) return false;
  const p = new URLSearchParams();
  p.set("From", process.env.TWILIO_FROM);
  p.set("To", phone);
  p.set("Body", body.slice(0, 1500));
  await twilioPost(p);
  return true;
}

/** Resolve a user's deliverable phone using preloaded Recipient fields when available. */
async function deliverablePhone(to: Recipient, channel: Channel): Promise<string | null> {
  if (to.phone !== undefined && to.phoneVerified !== undefined && to.optedChannels) {
    if (!to.phone || !to.phoneVerified) return null;
    if (!to.optedChannels.includes(channel)) return null;
    return to.phone;
  }
  const u = await prisma.user.findUnique({
    where: { id: to.userId },
    select: { phone: true, phoneVerified: true, notificationPreference: { select: { channels: true } } },
  });
  if (!u?.phone || !u.phoneVerified) return null;
  if (!u.notificationPreference?.channels.includes(channel)) return null;
  return u.phone;
}

const sms: ChannelAdapter = {
  channel: "SMS",
  configured: () => Boolean(process.env.TWILIO_ACCOUNT_SID && process.env.TWILIO_FROM),
  async send(to, msg) {
    if (!this.configured()) return;
    const phone = await deliverablePhone(to, "SMS");
    if (!phone) return; // unverified, no phone, or not opted in → no-op
    const p = new URLSearchParams();
    p.set("From", process.env.TWILIO_FROM!);
    p.set("To", phone);
    p.set("Body", `${msg.title}\n${msg.body}${msg.url ? `\n${msg.url}` : ""}`.slice(0, 1500));
    await twilioPost(p);
  },
};

const whatsapp: ChannelAdapter = {
  channel: "WHATSAPP",
  // Business-initiated WhatsApp needs a pre-approved template (ContentSid). With
  // no template configured we stay un-configured and no-op — never free-form.
  configured: () =>
    Boolean(
      process.env.TWILIO_ACCOUNT_SID &&
        process.env.TWILIO_WHATSAPP_FROM &&
        process.env.TWILIO_WHATSAPP_TEMPLATE_SID
    ),
  async send(to, msg) {
    if (!this.configured()) return;
    const phone = await deliverablePhone(to, "WHATSAPP");
    if (!phone) return;
    const p = new URLSearchParams();
    p.set("From", `whatsapp:${process.env.TWILIO_WHATSAPP_FROM!}`);
    p.set("To", `whatsapp:${phone}`);
    // Template send only (ContentSid + variables) — no free-form Body.
    p.set("ContentSid", process.env.TWILIO_WHATSAPP_TEMPLATE_SID!);
    p.set("ContentVariables", JSON.stringify({ "1": msg.title, "2": msg.body }));
    await twilioPost(p);
  },
};

export const CHANNELS: Record<Channel, ChannelAdapter> = {
  IN_APP: inApp,
  EMAIL: email,
  PUSH: push,
  SMS: sms,
  WHATSAPP: whatsapp,
};
