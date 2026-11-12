import { prisma } from "@/lib/prisma";
import { can, canConcludeDecision, type PermissionUser } from "@/lib/permissions";
import type { Prisma } from "@prisma/client";

/**
 * Joint decisions — one unit puts a matter to other units, each records a
 * position, the matter is concluded with a written resolution, and the
 * resolution becomes action items that units report back on.
 */

export const STANCES = ["AGREE", "OBJECT", "ABSTAIN"] as const;
export type Stance = (typeof STANCES)[number];

/** Human-quotable reference, e.g. DEC-2026-0007 (same counter table as tickets). */
export async function nextDecisionRef(tx: Prisma.TransactionClient): Promise<string> {
  const key = `DEC-${new Date().getFullYear()}`;
  const counter = await tx.counter.upsert({
    where: { key },
    update: { value: { increment: 1 } },
    create: { key, value: 1 },
  });
  return `${key}-${String(counter.value).padStart(4, "0")}`;
}

/**
 * Which decisions a user may see: Leadership and the platform admin see all;
 * everyone else sees those their units raised, are asked about, or owe an
 * action on — plus anything they raised themselves.
 */
export function decisionVisibleWhere(user: PermissionUser): Prisma.DecisionWhereInput {
  if (user.role === "LEADERSHIP" || user.role === "SUPER_ADMIN") return {};
  const unitIds = user.memberships.map((m) => m.unitId);
  return {
    OR: [
      { raisedById: user.id },
      { originUnitId: { in: unitIds } },
      { units: { some: { unitId: { in: unitIds } } } },
      { actions: { some: { ownerUnitId: { in: unitIds } } } },
    ],
  };
}

export const decisionInclude = {
  originUnit: { select: { id: true, code: true, name: true } },
  raisedBy: { select: { id: true, name: true } },
  decidedBy: { select: { name: true } },
  units: {
    include: { unit: { select: { id: true, code: true, name: true } } },
    orderBy: { unit: { name: "asc" } },
  },
  comments: { orderBy: { createdAt: "asc" } },
  actions: {
    include: { ownerUnit: { select: { id: true, code: true, name: true } } },
    orderBy: [{ status: "desc" }, { dueDate: "asc" }, { createdAt: "asc" }],
  },
} satisfies Prisma.DecisionInclude;

export type DecisionWithAll = Prisma.DecisionGetPayload<{ include: typeof decisionInclude }>;

/** The JSON shape the page works with, including what THIS user may do. */
export function serializeDecision(d: DecisionWithAll, user: PermissionUser) {
  const now = Date.now();
  const open = d.status === "OPEN";
  const settled = d.status === "DECIDED";
  const mayManageActions =
    settled &&
    (user.role === "LEADERSHIP" ||
      can(user, "decision.conclude", { unit: { id: d.originUnitId } }));

  return {
    id: d.id,
    refNo: d.refNo,
    title: d.title,
    summary: d.summary,
    status: d.status,
    resolution: d.resolution,
    originUnit: d.originUnit,
    raisedBy: d.raisedBy.name,
    decidedBy: d.decidedBy?.name ?? null,
    decidedAt: d.decidedAt?.toISOString() ?? null,
    createdAt: d.createdAt.toISOString(),
    units: d.units.map((u) => ({
      unitId: u.unitId,
      code: u.unit.code,
      name: u.unit.name,
      stance: u.stance,
      note: u.note,
      respondedBy: u.respondedByName,
      respondedAt: u.respondedAt?.toISOString() ?? null,
      // Positions can be recorded or revised while the matter is open.
      canRespond: open && can(user, "decision.respond", { unit: { id: u.unitId } }),
    })),
    comments: d.comments.map((c) => ({
      id: c.id,
      author: c.authorName,
      body: c.body,
      createdAt: c.createdAt.toISOString(),
    })),
    actions: d.actions.map((a) => ({
      id: a.id,
      title: a.title,
      ownerUnit: a.ownerUnit,
      dueDate: a.dueDate?.toISOString() ?? null,
      status: a.status,
      completionNote: a.completionNote,
      completedBy: a.completedByName,
      completedAt: a.completedAt?.toISOString() ?? null,
      overdue: a.status === "OPEN" && !!a.dueDate && a.dueDate.getTime() < now,
      canReport: settled && can(user, "decision.act", { unit: { id: a.ownerUnitId } }),
    })),
    can: {
      comment: open && user.role !== "SUPER_ADMIN",
      conclude:
        open &&
        canConcludeDecision(user, {
          originUnitId: d.originUnitId,
          stances: d.units.map((u) => u.stance),
        }),
      withdraw: open && d.raisedById === user.id,
      addAction: mayManageActions,
    },
  };
}

export type DecisionView = ReturnType<typeof serializeDecision>;

/** People who speak for a unit (its Head and Deputies) — for notifications. */
export async function unitLeadIds(unitIds: string[]): Promise<string[]> {
  if (unitIds.length === 0) return [];
  const rows = await prisma.membership.findMany({
    where: { unitId: { in: unitIds }, role: { in: ["HEAD", "DEPUTY"] } },
    select: { userId: true },
  });
  return Array.from(new Set(rows.map((r) => r.userId)));
}

/** Parse the action items sent with a conclusion or added later. */
export function parseActions(
  raw: unknown,
  validUnitIds: Set<string>
): { title: string; ownerUnitId: string; dueDate: Date | null }[] | string {
  if (!Array.isArray(raw)) return [];
  const out: { title: string; ownerUnitId: string; dueDate: Date | null }[] = [];
  for (const item of raw.slice(0, 30)) {
    const title = typeof item?.title === "string" ? item.title.trim().slice(0, 300) : "";
    const ownerUnitId = typeof item?.ownerUnitId === "string" ? item.ownerUnitId : "";
    if (!title && !ownerUnitId) continue; // an empty row in the form
    if (!title) return "Each action item needs a description.";
    if (!validUnitIds.has(ownerUnitId)) return `Choose the unit responsible for "${title}".`;
    let dueDate: Date | null = null;
    if (item.dueDate) {
      const d = new Date(item.dueDate);
      if (Number.isNaN(d.getTime())) return `The due date for "${title}" is not a valid date.`;
      dueDate = d;
    }
    out.push({ title, ownerUnitId, dueDate });
  }
  return out;
}
