import { NextResponse } from "next/server";

import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { ALL_CHANNELS, type Channel } from "@/lib/channels";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

/**
 * Phase 7 §4 — a user's notification preferences (opted-in channels + quiet
 * hours). Ownership-based: a user manages their own preferences.
 */

// GET /api/notifications/preferences — the caller's preferences (defaults if none).
export async function GET() {
  const session = await auth();
  if (!session?.user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const pref = await prisma.notificationPreference.findUnique({ where: { userId: session.user.id } });
  return NextResponse.json(
    pref ?? { channels: ["IN_APP", "EMAIL"], quietStart: null, quietEnd: null }
  );
}

// PUT /api/notifications/preferences — upsert. { channels[], quietStart?, quietEnd? }
export async function PUT(req: Request) {
  const session = await auth();
  if (!session?.user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const body = await req.json().catch(() => ({}));
  const channels = Array.isArray(body.channels)
    ? (body.channels as unknown[]).filter((c): c is Channel => ALL_CHANNELS.includes(c as Channel))
    : ["IN_APP", "EMAIL"];
  const hour = (v: unknown): number | null => {
    const n = Number(v);
    return Number.isInteger(n) && n >= 0 && n <= 23 ? n : null;
  };
  const quietStart = hour(body.quietStart);
  const quietEnd = hour(body.quietEnd);

  const pref = await prisma.notificationPreference.upsert({
    where: { userId: session.user.id },
    update: { channels, quietStart, quietEnd },
    create: { userId: session.user.id, channels, quietStart, quietEnd },
  });
  return NextResponse.json({ ok: true, preferences: pref });
}
