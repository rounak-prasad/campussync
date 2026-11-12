import { can, type PermissionUser } from "@/lib/permissions";
import type { Prisma } from "@prisma/client";

/**
 * Department-to-department requests — one unit formally asks another for
 * something, and both sides can see where it stands.
 */

export const OPEN_STATUSES = ["OPEN", "IN_PROGRESS"]; // work still owed by the receiving unit
export const FINAL_STATUSES = ["CLOSED", "DECLINED", "CANCELLED"];

export async function nextUnitRequestRef(tx: Prisma.TransactionClient): Promise<string> {
  const key = `IDR-${new Date().getFullYear()}`;
  const counter = await tx.counter.upsert({
    where: { key },
    update: { value: { increment: 1 } },
    create: { key, value: 1 },
  });
  return `${key}-${String(counter.value).padStart(4, "0")}`;
}

/** Leadership and the platform admin see all; staff see their units' and their own. */
export function unitRequestVisibleWhere(user: PermissionUser): Prisma.UnitRequestWhereInput {
  if (user.role === "LEADERSHIP" || user.role === "SUPER_ADMIN") return {};
  const unitIds = user.memberships.map((m) => m.unitId);
  return {
    OR: [
      { raisedById: user.id },
      { fromUnitId: { in: unitIds } },
      { toUnitId: { in: unitIds } },
    ],
  };
}

export const unitRequestInclude = {
  fromUnit: { select: { id: true, code: true, name: true } },
  toUnit: { select: { id: true, code: true, name: true } },
  raisedBy: { select: { name: true } },
  messages: { orderBy: { createdAt: "asc" } },
} satisfies Prisma.UnitRequestInclude;

export type UnitRequestRow = Prisma.UnitRequestGetPayload<{ include: typeof unitRequestInclude }>;

/** What this user may do with this request right now. */
export function unitRequestPowers(r: UnitRequestRow, user: PermissionUser) {
  const inFrom = r.raisedById === user.id || user.memberships.some((m) => m.unitId === r.fromUnitId);
  const handles = can(user, "unitrequest.handle", { unit: { id: r.toUnitId } });
  const final = FINAL_STATUSES.includes(r.status);
  return {
    inFrom,
    inTo: handles,
    start: r.status === "OPEN" && handles,
    complete: OPEN_STATUSES.includes(r.status) && handles,
    decline: r.status === "OPEN" && can(user, "unitrequest.decline", { unit: { id: r.toUnitId } }),
    confirm: r.status === "DONE" && inFrom,
    reopen: r.status === "DONE" && inFrom,
    cancel: OPEN_STATUSES.includes(r.status) && inFrom,
    message: !final && (inFrom || handles),
  };
}

export function serializeUnitRequest(r: UnitRequestRow, user: PermissionUser) {
  const powers = unitRequestPowers(r, user);
  return {
    id: r.id,
    refNo: r.refNo,
    title: r.title,
    details: r.details,
    priority: r.priority,
    status: r.status,
    fromUnit: r.fromUnit,
    toUnit: r.toUnit,
    raisedBy: r.raisedBy.name,
    neededBy: r.neededBy?.toISOString() ?? null,
    overdue:
      OPEN_STATUSES.includes(r.status) && !!r.neededBy && r.neededBy.getTime() < Date.now(),
    handledBy: r.handledByName,
    outcomeNote: r.outcomeNote,
    createdAt: r.createdAt.toISOString(),
    closedAt: r.closedAt?.toISOString() ?? null,
    messages: r.messages.map((m) => ({
      id: m.id,
      author: m.authorName,
      unitCode: m.unitCode,
      kind: m.kind,
      body: m.body,
      createdAt: m.createdAt.toISOString(),
    })),
    // Which side of the request this user is on (both, for a member of both units).
    side: { from: powers.inFrom, to: powers.inTo },
    can: {
      start: powers.start,
      complete: powers.complete,
      decline: powers.decline,
      confirm: powers.confirm,
      reopen: powers.reopen,
      cancel: powers.cancel,
      message: powers.message,
    },
  };
}

export type UnitRequestView = ReturnType<typeof serializeUnitRequest>;
