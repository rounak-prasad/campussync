import { NextResponse } from "next/server";

import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { getUserMemberships } from "@/lib/units";
import { pusherServer } from "@/lib/pusher-server";
import { channels } from "@/lib/realtime";
import { resolveUserTableAccess } from "@/lib/shared-tables";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

/**
 * POST /api/pusher/auth — signs a subscription to a private realtime channel,
 * but only for a signed-in user who is allowed to hear it:
 *   private-admin-notices      → SUPER_ADMIN / LEADERSHIP
 *   private-unit-<unitId>      → members of that unit (and the two roles above)
 *   private-shared-table-<id>  → anyone with at least VIEW access to the table
 */
export async function POST(req: Request) {
  const session = await auth();
  if (!session?.user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  if (!pusherServer) {
    return NextResponse.json({ error: "Realtime is not configured" }, { status: 503 });
  }

  const form = await req.formData().catch(() => null);
  const socketId = String(form?.get("socket_id") ?? "");
  const channel = String(form?.get("channel_name") ?? "");
  if (!/^\d+\.\d+$/.test(socketId) || !channel) {
    return NextResponse.json({ error: "Bad request" }, { status: 400 });
  }

  const { id: userId, role } = session.user;
  const isOversight = role === "SUPER_ADMIN" || role === "LEADERSHIP";
  let allowed = false;

  if (channel === channels.adminNotices) {
    allowed = isOversight;
  } else if (channel.startsWith(channels.user(""))) {
    const targetUserId = channel.slice(channels.user("").length);
    allowed = targetUserId === userId;
  } else if (channel.startsWith(channels.workroom(""))) {
    allowed = role !== "STUDENT";
  } else if (channel.startsWith(channels.unit(""))) {
    const unitId = channel.slice(channels.unit("").length);
    if (isOversight) {
      allowed = true;
    } else if (role === "STAFF") {
      const memberships = await getUserMemberships(userId);
      allowed = memberships.some((m) => m.unitId === unitId);
    }
  } else if (channel.startsWith(channels.sharedTable(""))) {
    const tableId = channel.slice(channels.sharedTable("").length);
    if (role !== "STUDENT") {
      const [table, memberships] = await Promise.all([
        prisma.sharedDataTable.findUnique({
          where: { id: tableId },
          select: {
            createdById: true,
            ownerUnitId: true,
            isInstitutionWide: true,
            shares: { select: { unitId: true, accessLevel: true } },
          },
        }),
        getUserMemberships(userId),
      ]);
      allowed =
        !!table &&
        resolveUserTableAccess({
          userId,
          userRole: role,
          userUnitIds: new Set(memberships.map((m) => m.unitId)),
          table,
        }) !== "NONE";
    }
  }

  if (!allowed) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }
  return NextResponse.json(pusherServer.authorizeChannel(socketId, channel));
}
