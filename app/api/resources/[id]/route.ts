import { NextResponse } from "next/server";
import { Prisma } from "@prisma/client";

import { prisma } from "@/lib/prisma";
import { can, getPermissionUser } from "@/lib/permissions";
import {
  bookingInclude,
  nextBookingRef,
  overlapWhere,
  parseResourceFields,
  parseSlot,
  resourceInclude,
  serializeBooking,
  serializeResource,
} from "@/lib/resources";
import { unitLeadIds } from "@/lib/decisions";
import { notifyMany } from "@/lib/notify";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const bad = (error: string, status = 400) => NextResponse.json({ error }, { status });

// PATCH /api/resources/[id] — edit a resource, or retire / restore it ({ isActive }).
export async function PATCH(req: Request, { params }: { params: { id: string } }) {
  const user = await getPermissionUser();
  if (!user) return bad("Unauthorized", 401);

  const resource = await prisma.sharedResource.findUnique({ where: { id: params.id } });
  if (!resource) return bad("Resource not found", 404);
  if (!can(user, "resource.manage", { unit: { id: resource.ownerUnitId } })) {
    return bad("Only the Head or a Deputy of the owning unit can change this resource.", 403);
  }

  const body = await req.json().catch(() => ({}));
  let data: Prisma.SharedResourceUpdateInput;
  if (typeof body.isActive === "boolean" && body.name === undefined) {
    data = { isActive: body.isActive };
  } else {
    const fields = parseResourceFields(body);
    if (typeof fields === "string") return bad(fields);
    data = fields;
  }

  const updated = await prisma.sharedResource.update({
    where: { id: resource.id },
    data,
    include: resourceInclude,
  });
  return NextResponse.json({ resource: serializeResource(updated, user) });
}

/**
 * POST /api/resources/[id] — request a time slot.
 * { requestingUnitId, purpose, startAt, endAt }
 *
 * A slot that overlaps an APPROVED booking is refused outright. Otherwise the
 * request is PENDING for the owning unit — or confirmed at once when the
 * resource needs no approval, or the requester's unit owns it.
 */
export async function POST(req: Request, { params }: { params: { id: string } }) {
  const user = await getPermissionUser();
  if (!user) return bad("Unauthorized", 401);
  if (user.role === "STUDENT") return bad("Forbidden", 403);

  const resource = await prisma.sharedResource.findUnique({
    where: { id: params.id },
    include: resourceInclude,
  });
  if (!resource || !resource.isActive) return bad("Resource not found", 404);

  const body = await req.json().catch(() => ({}));
  const requestingUnitId = typeof body.requestingUnitId === "string" ? body.requestingUnitId : "";
  const purpose = typeof body.purpose === "string" ? body.purpose.trim() : "";
  if (!requestingUnitId) return bad("Choose the unit you are booking for.");
  if (!can(user, "resource.book", { unit: { id: requestingUnitId } })) {
    return bad("You can only book on behalf of a unit you belong to.", 403);
  }
  if (purpose.length < 5 || purpose.length > 500) {
    return bad("Say what the booking is for (5 to 500 characters).");
  }
  const slot = parseSlot(body.startAt, body.endAt);
  if (typeof slot === "string") return bad(slot);

  const requestingUnit = await prisma.unit.findFirst({
    where: { id: requestingUnitId, isActive: true },
    select: { id: true, code: true },
  });
  if (!requestingUnit) return bad("That unit no longer exists.");

  const confirmNow = !resource.requiresApproval || requestingUnitId === resource.ownerUnitId;

  let created;
  try {
    // Serializable: two requests for the same free slot cannot both be confirmed.
    created = await prisma.$transaction(
      async (tx) => {
        const clash = await tx.resourceBooking.findFirst({
          where: { resourceId: resource.id, status: "APPROVED", ...overlapWhere(slot.startAt, slot.endAt) },
          include: { requestingUnit: { select: { code: true } } },
        });
        if (clash) return { clash };
        const booking = await tx.resourceBooking.create({
          data: {
            refNo: await nextBookingRef(tx),
            resourceId: resource.id,
            requestingUnitId,
            requestedById: user.id,
            purpose,
            startAt: slot.startAt,
            endAt: slot.endAt,
            status: confirmNow ? "APPROVED" : "PENDING",
            decidedByName: confirmNow ? "Confirmed automatically" : null,
            decidedAt: confirmNow ? new Date() : null,
          },
          include: bookingInclude,
        });
        return { booking };
      },
      { isolationLevel: Prisma.TransactionIsolationLevel.Serializable }
    );
  } catch (err) {
    if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === "P2034") {
      return bad("Someone else booked this at the same moment. Please try again.", 409);
    }
    throw err;
  }

  if ("clash" in created && created.clash) {
    return bad(
      `${resource.name} is already booked by ${created.clash.requestingUnit.code} during that time (${created.clash.refNo}).`,
      409
    );
  }
  const booking = created.booking!;

  if (!confirmNow) {
    await notifyMany(
      (await unitLeadIds([resource.ownerUnitId])).filter((id) => id !== user.id),
      {
        title: `${booking.refNo}: ${requestingUnit.code} asks to use ${resource.name}`,
        body: purpose,
        url: "/dashboard/resources?tab=approve",
      },
      "ROUTINE"
    ).catch(() => {});
  }

  return NextResponse.json({ booking: serializeBooking(booking, user) }, { status: 201 });
}
