import { NextResponse } from "next/server";

import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

/**
 * Phase 7 §3 — Web Push subscription management. The browser's PushManager
 * subscription is stored against the user; the PUSH channel (lib/channels.ts)
 * delivers to it. Ownership-based.
 *   GET    → the VAPID public key (for PushManager.subscribe on the client)
 *   POST   → { endpoint, keys } save a subscription
 *   DELETE → { endpoint } remove a subscription
 */

export async function GET() {
  return NextResponse.json({ vapidPublicKey: process.env.VAPID_PUBLIC_KEY ?? null });
}

export async function POST(req: Request) {
  const session = await auth();
  if (!session?.user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const body = await req.json().catch(() => ({}));
  const endpoint = typeof body.endpoint === "string" ? body.endpoint : "";
  const keys = body.keys && typeof body.keys === "object" ? body.keys : null;
  if (!endpoint || !keys) {
    return NextResponse.json({ error: "endpoint and keys are required" }, { status: 400 });
  }

  await prisma.pushSubscription.upsert({
    where: { endpoint },
    update: { userId: session.user.id, keys },
    create: { userId: session.user.id, endpoint, keys },
  });
  return NextResponse.json({ ok: true });
}

export async function DELETE(req: Request) {
  const session = await auth();
  if (!session?.user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const body = await req.json().catch(() => ({}));
  const endpoint = typeof body.endpoint === "string" ? body.endpoint : "";
  if (endpoint) {
    await prisma.pushSubscription
      .deleteMany({ where: { endpoint, userId: session.user.id } })
      .catch(() => {});
  }
  return NextResponse.json({ ok: true });
}
