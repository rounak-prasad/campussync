import { can, type PermissionUser } from "@/lib/permissions";
import type { Prisma } from "@prisma/client";

/**
 * Shared resource desk — a unit lists what it can share; another unit requests
 * a time slot; the owning unit approves or declines. An approved slot can
 * never overlap another approved slot on the same resource.
 */

export const RESOURCE_KINDS = ["ROOM", "LAB", "HALL", "EQUIPMENT", "VEHICLE", "OTHER"] as const;
export type ResourceKind = (typeof RESOURCE_KINDS)[number];

/** Statuses that hold (or may come to hold) a slot. */
export const LIVE_STATUSES = ["PENDING", "APPROVED"];

const MAX_BOOKING_MS = 14 * 24 * 60 * 60 * 1000; // two weeks
const MAX_AHEAD_MS = 366 * 24 * 60 * 60 * 1000; // a year

export async function nextBookingRef(tx: Prisma.TransactionClient): Promise<string> {
  const key = `BKG-${new Date().getFullYear()}`;
  const counter = await tx.counter.upsert({
    where: { key },
    update: { value: { increment: 1 } },
    create: { key, value: 1 },
  });
  return `${key}-${String(counter.value).padStart(4, "0")}`;
}

/** Validate a requested slot. Returns the dates, or an error message. */
export function parseSlot(startRaw: unknown, endRaw: unknown): { startAt: Date; endAt: Date } | string {
  const startAt = new Date(String(startRaw ?? ""));
  const endAt = new Date(String(endRaw ?? ""));
  if (Number.isNaN(startAt.getTime()) || Number.isNaN(endAt.getTime())) {
    return "Choose a start and an end time.";
  }
  if (endAt <= startAt) return "The end time must be after the start time.";
  if (endAt.getTime() <= Date.now()) return "That time has already passed.";
  if (endAt.getTime() - startAt.getTime() > MAX_BOOKING_MS) {
    return "A single booking can be two weeks at most.";
  }
  if (startAt.getTime() - Date.now() > MAX_AHEAD_MS) {
    return "Bookings can be made up to a year ahead.";
  }
  return { startAt, endAt };
}

/** Two slots overlap when each starts before the other ends. */
export function overlapWhere(startAt: Date, endAt: Date): Prisma.ResourceBookingWhereInput {
  return { startAt: { lt: endAt }, endAt: { gt: startAt } };
}

/** Validate the editable fields of a resource. Returns them, or an error message. */
export function parseResourceFields(body: Record<string, unknown>) {
  const name = typeof body.name === "string" ? body.name.trim() : "";
  const kind = String(body.kind || "").toUpperCase() as ResourceKind;
  const location = typeof body.location === "string" ? body.location.trim().slice(0, 200) : "";
  const description = typeof body.description === "string" ? body.description.trim().slice(0, 2000) : "";
  const capacityNum = body.capacity === "" || body.capacity == null ? null : Number(body.capacity);
  if (name.length < 2 || name.length > 120) return "Give the resource a name (2 to 120 characters).";
  if (!RESOURCE_KINDS.includes(kind)) return "Choose what kind of resource this is.";
  if (capacityNum !== null && (!Number.isInteger(capacityNum) || capacityNum < 1 || capacityNum > 100000)) {
    return "Capacity must be a whole number.";
  }
  return {
    name,
    kind,
    location: location || null,
    description: description || null,
    capacity: capacityNum,
    requiresApproval: body.requiresApproval !== false,
  };
}

export const resourceInclude = {
  ownerUnit: { select: { id: true, code: true, name: true } },
} satisfies Prisma.SharedResourceInclude;

export const bookingInclude = {
  resource: { include: resourceInclude },
  requestingUnit: { select: { id: true, code: true, name: true } },
  requestedBy: { select: { name: true } },
} satisfies Prisma.ResourceBookingInclude;

type ResourceRow = Prisma.SharedResourceGetPayload<{ include: typeof resourceInclude }>;
type BookingRow = Prisma.ResourceBookingGetPayload<{ include: typeof bookingInclude }>;

export function serializeResource(r: ResourceRow, user: PermissionUser) {
  return {
    id: r.id,
    name: r.name,
    kind: r.kind,
    ownerUnit: r.ownerUnit,
    location: r.location,
    capacity: r.capacity,
    description: r.description,
    requiresApproval: r.requiresApproval,
    isActive: r.isActive,
    canManage: can(user, "resource.manage", { unit: { id: r.ownerUnitId } }),
  };
}

export function serializeBooking(b: BookingRow, user: PermissionUser) {
  const live = LIVE_STATUSES.includes(b.status);
  const notOver = b.endAt.getTime() > Date.now();
  const ownerSide = can(user, "resource.approve", { unit: { id: b.resource.ownerUnitId } });
  const requesterSide =
    b.requestedById === user.id ||
    can(user, "resource.approve", { unit: { id: b.requestingUnitId } }); // the requesting unit's Head/Deputy
  return {
    id: b.id,
    refNo: b.refNo,
    resourceId: b.resourceId,
    resourceName: b.resource.name,
    ownerUnit: b.resource.ownerUnit,
    requestingUnit: b.requestingUnit,
    requestedBy: b.requestedBy.name,
    purpose: b.purpose,
    startAt: b.startAt.toISOString(),
    endAt: b.endAt.toISOString(),
    status: b.status,
    decisionNote: b.decisionNote,
    decidedBy: b.decidedByName,
    canDecide: b.status === "PENDING" && notOver && ownerSide,
    // The requester may cancel; so may the owning unit, even after approving.
    canCancel: live && notOver && (requesterSide || (b.status === "APPROVED" && ownerSide)),
  };
}

export type ResourceView = ReturnType<typeof serializeResource>;
export type BookingView = ReturnType<typeof serializeBooking>;
