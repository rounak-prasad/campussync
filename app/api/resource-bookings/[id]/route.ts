import { NextResponse } from "next/server";
import { Prisma } from "@prisma/client";

import { prisma } from "@/lib/prisma";
import { getPermissionUser } from "@/lib/permissions";
import { bookingInclude, overlapWhere, serializeBooking } from "@/lib/resources";
import { notify } from "@/lib/notify";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const bad = (error: string, status = 400) => NextResponse.json({ error }, { status });

/**
 * POST /api/resource-bookings/[id] — { action, note? }
 *   approve  the owning unit's Head/Deputy confirms the slot
 *   decline  the owning unit's Head/Deputy refuses it (a reason is required)
 *   cancel   the requester (or their unit's Head/Deputy) gives it up, or the
 *            owning unit takes back an approval (a reason is required)
 */
export async function POST(req: Request, { params }: { params: { id: string } }) {
  const user = await getPermissionUser();
  if (!user) return bad("Unauthorized", 401);
  if (user.role === "STUDENT") return bad("Forbidden", 403);

  const booking = await prisma.resourceBooking.findUnique({
    where: { id: params.id },
    include: bookingInclude,
  });
  if (!booking) return bad("Booking not found", 404);

  const body = await req.json().catch(() => ({}));
  const action = String(body.action || "");
  const note = typeof body.note === "string" ? body.note.trim().slice(0, 1000) : "";
  const view = serializeBooking(booking, user); // carries what this user may do
  const actor = user.name ?? "User";
  const tell = (title: string, text: string) =>
    booking.requestedById === user.id
      ? Promise.resolve()
      : notify(
          booking.requestedById,
          { title, body: text, url: "/dashboard/resources?tab=mine" },
          "ROUTINE"
        ).then(() => undefined).catch(() => undefined);

  if (action === "approve") {
    if (!view.canDecide) return bad("Only the Head or a Deputy of the owning unit can approve this request.", 403);
    try {
      const clash = await prisma.$transaction(
        async (tx) => {
          const other = await tx.resourceBooking.findFirst({
            where: {
              resourceId: booking.resourceId,
              status: "APPROVED",
              id: { not: booking.id },
              ...overlapWhere(booking.startAt, booking.endAt),
            },
            include: { requestingUnit: { select: { code: true } } },
          });
          if (other) return other;
          await tx.resourceBooking.update({
            where: { id: booking.id },
            data: { status: "APPROVED", decisionNote: note || null, decidedByName: actor, decidedAt: new Date() },
          });
          return null;
        },
        { isolationLevel: Prisma.TransactionIsolationLevel.Serializable }
      );
      if (clash) {
        return bad(
          `That time is already approved for ${clash.requestingUnit.code} (${clash.refNo}). Decline this request or cancel the other one first.`,
          409
        );
      }
    } catch (err) {
      if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === "P2034") {
        return bad("Another approval was being recorded at the same moment. Please try again.", 409);
      }
      throw err;
    }
    await tell(`${booking.refNo} approved`, `${booking.resource.name} is yours for the requested time.${note ? ` Note: ${note}` : ""}`);
  } else if (action === "decline") {
    if (!view.canDecide) return bad("Only the Head or a Deputy of the owning unit can decline this request.", 403);
    if (note.length < 5) return bad("Give a reason, so the requesting unit can plan around it.");
    await prisma.resourceBooking.update({
      where: { id: booking.id },
      data: { status: "DECLINED", decisionNote: note, decidedByName: actor, decidedAt: new Date() },
    });
    await tell(`${booking.refNo} declined`, `${booking.resource.name}: ${note}`);
  } else if (action === "cancel") {
    if (!view.canCancel) return bad("You cannot cancel this booking.", 403);
    const byRequesterSide =
      booking.requestedById === user.id ||
      user.memberships.some((m) => m.unitId === booking.requestingUnitId);
    if (!byRequesterSide && note.length < 5) {
      return bad("Give a reason for taking back an approved booking.");
    }
    await prisma.resourceBooking.update({
      where: { id: booking.id },
      data: {
        status: "CANCELLED",
        decisionNote: note || (byRequesterSide ? "Cancelled by the requesting unit." : null),
        decidedByName: actor,
        decidedAt: new Date(),
      },
    });
    if (!byRequesterSide) {
      await tell(`${booking.refNo} cancelled by ${booking.resource.ownerUnit.code}`, `${booking.resource.name}: ${note}`);
    }
  } else {
    return bad("Unknown action");
  }

  const fresh = await prisma.resourceBooking.findUnique({ where: { id: booking.id }, include: bookingInclude });
  return NextResponse.json({ booking: fresh ? serializeBooking(fresh, user) : null });
}
