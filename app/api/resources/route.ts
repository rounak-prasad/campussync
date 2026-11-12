import { NextResponse } from "next/server";

import { prisma } from "@/lib/prisma";
import { can, getPermissionUser } from "@/lib/permissions";
import {
  LIVE_STATUSES,
  bookingInclude,
  parseResourceFields,
  resourceInclude,
  serializeBooking,
  serializeResource,
} from "@/lib/resources";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const bad = (error: string, status = 400) => NextResponse.json({ error }, { status });

/**
 * GET /api/resources — the catalogue every staff member can browse, each
 * resource's upcoming schedule, the caller's own bookings, and the requests
 * waiting for the caller's approval.
 */
export async function GET() {
  const user = await getPermissionUser();
  if (!user) return bad("Unauthorized", 401);
  if (user.role === "STUDENT") return bad("Forbidden", 403);

  const now = new Date();
  const myUnitIds = user.memberships.map((m) => m.unitId);
  const approvableUnitIds = myUnitIds.filter((id) => can(user, "resource.approve", { unit: { id } }));

  const [resources, schedule, mine, toApprove] = await Promise.all([
    prisma.sharedResource.findMany({
      include: resourceInclude,
      orderBy: [{ isActive: "desc" }, { kind: "asc" }, { name: "asc" }],
    }),
    // What is already taken or asked for, so people can pick a free slot.
    prisma.resourceBooking.findMany({
      where: { status: { in: LIVE_STATUSES }, endAt: { gt: now } },
      include: bookingInclude,
      orderBy: { startAt: "asc" },
      take: 500,
    }),
    prisma.resourceBooking.findMany({
      where: { OR: [{ requestedById: user.id }, { requestingUnitId: { in: myUnitIds } }] },
      include: bookingInclude,
      orderBy: { startAt: "desc" },
      take: 100,
    }),
    prisma.resourceBooking.findMany({
      where: {
        status: "PENDING",
        endAt: { gt: now },
        resource: { ownerUnitId: { in: approvableUnitIds } },
      },
      include: bookingInclude,
      orderBy: { startAt: "asc" },
    }),
  ]);

  return NextResponse.json({
    resources: resources
      // Retired resources stay visible only to those who can bring them back.
      .filter((r) => r.isActive || can(user, "resource.manage", { unit: { id: r.ownerUnitId } }))
      .map((r) => serializeResource(r, user)),
    schedule: schedule.map((b) => serializeBooking(b, user)),
    myBookings: mine.map((b) => serializeBooking(b, user)),
    toApprove: toApprove.map((b) => serializeBooking(b, user)),
  });
}

// POST /api/resources — list a resource your unit can share.
export async function POST(req: Request) {
  const user = await getPermissionUser();
  if (!user) return bad("Unauthorized", 401);

  const body = await req.json().catch(() => ({}));
  const ownerUnitId = typeof body.ownerUnitId === "string" ? body.ownerUnitId : "";
  if (!ownerUnitId) return bad("Choose the unit that owns this resource.");
  if (!can(user, "resource.manage", { unit: { id: ownerUnitId } })) {
    return bad("Only the Head or a Deputy of a unit can list its resources.", 403);
  }
  const unit = await prisma.unit.findFirst({ where: { id: ownerUnitId, isActive: true }, select: { id: true } });
  if (!unit) return bad("That unit no longer exists.");

  const fields = parseResourceFields(body);
  if (typeof fields === "string") return bad(fields);

  const created = await prisma.sharedResource.create({
    data: { ...fields, ownerUnitId },
    include: resourceInclude,
  });
  return NextResponse.json({ resource: serializeResource(created, user) }, { status: 201 });
}
