import { NextResponse } from "next/server";
import { ReadinessStatus } from "@prisma/client";

import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { triggerPusher } from "@/lib/pusher-server";
import { channels, events } from "@/lib/realtime";
import { logActivity } from "@/lib/activity";
import { resolveActingUnit } from "@/lib/units";

export const dynamic = "force-dynamic";

const READINESS = ["NOT_READY", "PREPARING", "READY"];

type StaffSession = {
  userId: string;
  userName: string | null;
};

/** Ensure the caller is unit staff; membership decides which unit they act for. */
async function requireStaff(): Promise<
  { ok: true; data: StaffSession } | { ok: false; res: NextResponse }
> {
  const session = await auth();
  if (!session?.user) {
    return {
      ok: false,
      res: NextResponse.json({ error: "Unauthorized" }, { status: 401 }),
    };
  }
  const { role, id } = session.user;
  if (role !== "STAFF") {
    return {
      ok: false,
      res: NextResponse.json(
        { error: "Only unit staff can do this" },
        { status: 403 }
      ),
    };
  }
  return {
    ok: true,
    data: { userId: id, userName: session.user.name ?? null },
  };
}

async function broadcast(noticeId: string, unitId: string) {
  const ack = await prisma.noticeAcknowledgment.findUnique({
    where: { noticeId_unitId: { noticeId, unitId } },
    include: { unit: true, notice: { select: { title: true } } },
  });
  if (!ack) return null;
  const payload = {
    noticeId,
    noticeTitle: ack.notice.title,
    unitId: ack.unitId,
    unitName: ack.unit.name,
    readinessStatus: ack.readinessStatus,
    readinessNote: ack.readinessNote,
  };
  await Promise.all([
    triggerPusher(channels.adminNotices, events.readinessUpdated, payload),
    triggerPusher(channels.publicReadiness, events.readinessUpdated, payload),
  ]);
  return ack;
}

// POST /api/acknowledgments — acknowledge a notice (creates row at NOT_READY).
// Body: { noticeId, unitId? } — unitId disambiguates multi-membership users.
export async function POST(req: Request) {
  const guard = await requireStaff();
  if (!guard.ok) return guard.res;
  const { userId, userName } = guard.data;

  const { noticeId, unitId } = await req.json();
  if (!noticeId || typeof noticeId !== "string") {
    return NextResponse.json({ error: "noticeId is required" }, { status: 400 });
  }

  const acting = await resolveActingUnit(userId, noticeId, unitId ?? null);
  if (!acting) {
    return NextResponse.json(
      { error: "This notice does not target any unit you belong to" },
      { status: 403 }
    );
  }

  await prisma.noticeAcknowledgment.upsert({
    where: { noticeId_unitId: { noticeId, unitId: acting.unitId } },
    update: { acknowledgedById: userId },
    create: {
      noticeId,
      unitId: acting.unitId,
      acknowledgedById: userId,
      readinessStatus: "NOT_READY",
    },
  });

  const ack = await broadcast(noticeId, acting.unitId);
  if (ack) {
    await logActivity(
      noticeId,
      "ACKNOWLEDGED",
      `Acknowledged by ${userName ?? "a unit member"} (${ack.unit.name}).`,
      userName
    );
  }
  return NextResponse.json({ ok: true });
}

// PATCH /api/acknowledgments — update readiness status + note.
// Body: { noticeId, readinessStatus, readinessNote?, unitId? }
export async function PATCH(req: Request) {
  const guard = await requireStaff();
  if (!guard.ok) return guard.res;
  const { userId, userName } = guard.data;

  const { noticeId, readinessStatus, readinessNote, unitId } = await req.json();
  if (!noticeId || typeof noticeId !== "string") {
    return NextResponse.json({ error: "noticeId is required" }, { status: 400 });
  }
  if (!READINESS.includes(readinessStatus)) {
    return NextResponse.json(
      { error: "Invalid readiness status" },
      { status: 400 }
    );
  }

  const acting = await resolveActingUnit(userId, noticeId, unitId ?? null);
  if (!acting) {
    return NextResponse.json(
      { error: "This notice does not target any unit you belong to" },
      { status: 403 }
    );
  }

  const note =
    typeof readinessNote === "string" && readinessNote.trim()
      ? readinessNote.trim()
      : null;

  await prisma.noticeAcknowledgment.upsert({
    where: { noticeId_unitId: { noticeId, unitId: acting.unitId } },
    update: {
      readinessStatus: readinessStatus as ReadinessStatus,
      readinessNote: note,
      acknowledgedById: userId,
    },
    create: {
      noticeId,
      unitId: acting.unitId,
      acknowledgedById: userId,
      readinessStatus: readinessStatus as ReadinessStatus,
      readinessNote: note,
    },
  });

  const ack = await broadcast(noticeId, acting.unitId);
  if (ack) {
    const rlabel =
      readinessStatus === "READY"
        ? "Ready"
        : readinessStatus === "PREPARING"
          ? "Preparing"
          : "Not Ready";
    await logActivity(
      noticeId,
      "READINESS",
      `${ack.unit.name} set readiness to ${rlabel}${
        note ? ` — “${note}”` : ""
      }.`,
      userName
    );
  }
  return NextResponse.json({ ok: true });
}
