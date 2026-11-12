import { prisma } from "@/lib/prisma";
import { getEscalationTarget } from "@/lib/units";
import { sendEscalationEmail } from "@/lib/mailer";
import { notify } from "@/lib/notify";
import { can, type PermissionUser } from "@/lib/permissions";
import type {
  EventVisibility,
  GlobalRole,
  Prisma,
  RequestEventType,
} from "@prisma/client";

/**
 * Ticketing engine (Part 2, spec §3–§5). Everything here is deterministic:
 * ticket numbering, the access model, the append-only timeline, and the SLA
 * sweep that reuses Part 1's parent-chain escalation.
 */

export const AUTO_CLOSE_DAYS = Math.max(
  1,
  Number(process.env.REQUEST_AUTO_CLOSE_DAYS || 5)
);

export async function generateTicketNo(
  tx: Prisma.TransactionClient
): Promise<string> {
  const year = new Date().getFullYear();
  const key = `REQ-${year}`;
  const counter = await tx.counter.upsert({
    where: { key },
    update: { value: { increment: 1 } },
    create: { key, value: 1 },
  });
  return `${key}-${String(counter.value).padStart(6, "0")}`;
}

export interface EventInput {
  type: RequestEventType;
  message: string;
  actorName?: string | null;
  actorRole?: GlobalRole | null;
  visibility?: EventVisibility;
}

export async function logRequestEvent(
  db: Prisma.TransactionClient | typeof prisma,
  requestId: string,
  e: EventInput
): Promise<void> {
  await db.requestEvent.create({
    data: {
      requestId,
      type: e.type,
      message: e.message,
      actorName: e.actorName ?? null,
      actorRole: e.actorRole ?? null,
      visibility: e.visibility ?? "PUBLIC",
    },
  });
}

export function requestAccessWhere(
  role: GlobalRole,
  userId: string,
  membershipUnitIds: string[]
): Prisma.RequestWhereInput {
  if (role === "STUDENT") {
    return { requesterId: userId };
  }
  if (role === "STAFF") {
    return {
      OR: [
        { ownerUnitId: { in: membershipUnitIds } },
        { assigneeId: userId, isConfidential: false },
      ],
    };
  }
  return {
    OR: [
      { isConfidential: false },
      { ownerUnitId: { in: membershipUnitIds } },
    ],
  };
}

export function canActOnRequest(
  user: PermissionUser,
  request: { ownerUnitId: string; isConfidential: boolean }
): boolean {
  return can(user, "request.process", { request });
}

export function eventVisibilityWhere(
  role: GlobalRole
): Prisma.RequestEventWhereInput {
  return role === "STUDENT" ? { visibility: "PUBLIC" } : {};
}

export function resumeFromStudentHold(req: {
  heldSince: Date | null;
  heldMs: number;
  slaDueAt: Date;
}): { heldMs: number; heldSince: null; slaDueAt: Date } {
  if (!req.heldSince) {
    return { heldMs: req.heldMs, heldSince: null, slaDueAt: req.slaDueAt };
  }
  const delta = Math.max(0, Date.now() - req.heldSince.getTime());
  return {
    heldMs: req.heldMs + delta,
    heldSince: null,
    slaDueAt: new Date(req.slaDueAt.getTime() + delta),
  };
}

export interface SlaSweepResult {
  breached: number;
  autoClosed: number;
}

export async function runSlaSweep(): Promise<SlaSweepResult> {
  const now = new Date();

  const overdue = await prisma.request.findMany({
    where: {
      status: { in: ["SUBMITTED", "IN_PROGRESS", "ON_HOLD"] },
      isEscalated: false,
      slaDueAt: { lt: now },
      heldSince: null,
    },
    include: {
      ownerUnit: { select: { id: true, name: true } },
      type: { select: { name: true } },
    },
  });

  let breached = 0;
  for (const req of overdue) {
    await prisma.request.update({
      where: { id: req.id },
      data: { isEscalated: true, escalatedAt: now },
    });
    await logRequestEvent(prisma, req.id, {
      type: "SLA_BREACH",
      message: `SLA breached — due ${req.slaDueAt.toISOString().slice(0, 16).replace("T", " ")} and still ${req.status.toLowerCase().replace("_", " ")}.`,
      actorName: "SLA sweep",
      visibility: "PUBLIC",
    });

    // Phase 7c — notify the student requester on high-stakes SLA breach
    await notify(
      req.requesterId,
      {
        title: `SLA Breach Escalated: ${req.ticketNo}`,
        body: req.isConfidential
          ? `Your confidential request (${req.ticketNo}) passed its SLA deadline and was escalated.`
          : `Your request "${req.title}" (${req.ticketNo}) passed its SLA deadline and was escalated to leadership.`,
        url: `/student/requests/${req.id}`,
      },
      "HIGH"
    ).catch(() => {});

    const target = await getEscalationTarget(req.ownerUnitId);
    if (target) {
      const label = req.isConfidential
        ? `${req.ticketNo} — a confidential ${req.type.name}`
        : `${req.ticketNo} — ${req.title} (${req.type.name})`;
      await Promise.all(
        target.recipients.map((r) =>
          sendEscalationEmail(
            r.email,
            r.name,
            req.ownerUnit.name,
            target.pathDescription,
            [label],
            "SLA-breached request(s)"
          )
        )
      );
      const names = target.recipients.map((r) => r.name).join(", ");
      await logRequestEvent(prisma, req.id, {
        type: "ESCALATED",
        message: `Escalated to ${names} via ${target.pathDescription}.`,
        actorName: "SLA sweep",
        visibility: "PUBLIC",
      });
    }
    breached += 1;
  }

  const cutoff = new Date(now.getTime() - AUTO_CLOSE_DAYS * 24 * 60 * 60 * 1000);
  const stale = await prisma.request.findMany({
    where: { status: "RESOLVED", resolvedAt: { lt: cutoff } },
    select: { id: true },
  });
  for (const req of stale) {
    await prisma.request.update({
      where: { id: req.id },
      data: { status: "CLOSED", closedAt: now },
    });
    await logRequestEvent(prisma, req.id, {
      type: "STATUS_CHANGE",
      message: `Auto-closed after ${AUTO_CLOSE_DAYS} day(s) without a student response to the resolution.`,
      actorName: "SLA sweep",
      visibility: "PUBLIC",
    });
  }

  return { breached, autoClosed: stale.length };
}
