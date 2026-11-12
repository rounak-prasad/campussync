import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { getUserMemberships } from "@/lib/units";
import { notifyMany } from "@/lib/notify";
import { triggerPusher } from "@/lib/pusher-server";
import { channels } from "@/lib/realtime";
import type { TableAccessLevel } from "@prisma/client";
import { resolveUserTableAccess } from "@/lib/shared-tables";

export const dynamic = "force-dynamic";

export async function GET() {
  const session = await auth();
  if (!session?.user || session.user.role === "STUDENT") {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const userId = session.user.id;
  const userRole = session.user.role;
  const memberships = await getUserMemberships(userId);
  const myUnitIds = memberships.map((m) => m.unitId);
  const myUnitIdSet = new Set(myUnitIds);

  const [allTables, allUnits] = await Promise.all([
    prisma.sharedDataTable.findMany({
      where:
        userRole === "SUPER_ADMIN" || userRole === "LEADERSHIP"
          ? {}
          : {
              OR: [
                { createdById: userId },
                ...(myUnitIds.length > 0
                  ? [
                      { ownerUnitId: { in: myUnitIds } },
                      { shares: { some: { unitId: { in: myUnitIds } } } },
                    ]
                  : []),
                { isInstitutionWide: true },
              ],
            },
      orderBy: { updatedAt: "desc" },
      include: {
        ownerUnit: { select: { id: true, code: true, name: true, type: true } },
        createdBy: { select: { id: true, name: true, email: true } },
        shares: {
          include: {
            unit: { select: { id: true, code: true, name: true, type: true } },
          },
          orderBy: { grantedAt: "asc" },
        },
        editLogs: {
          orderBy: { createdAt: "desc" },
          take: 8,
        },
      },
    }),
    prisma.unit.findMany({
      where: { isActive: true },
      orderBy: [{ type: "asc" }, { code: "asc" }],
      select: { id: true, code: true, name: true, type: true },
    }),
  ]);

  const tables = allTables
    .map((t) => {
      const myAccess = resolveUserTableAccess({
        userId,
        userRole,
        userUnitIds: myUnitIdSet,
        table: t,
      });
      return {
        id: t.id,
        title: t.title,
        subtitle: t.subtitle,
        ownerUnitId: t.ownerUnitId,
        ownerUnit: t.ownerUnit,
        createdBy: t.createdBy,
        lastEditedByName: t.lastEditedByName,
        lastEditedUnitCode: t.lastEditedUnitCode,
        columns: t.columns,
        rows: t.rows,
        groupByColId: t.groupByColId,
        subGroupByColId: t.subGroupByColId,
        sortColId: t.sortColId,
        sortDir: t.sortDir,
        version: t.version,
        isInstitutionWide: t.isInstitutionWide,
        updatedAt: t.updatedAt.toISOString(),
        myAccess,
        shares: t.shares.map((s) => ({
          unitId: s.unitId,
          unitCode: s.unit.code,
          unitName: s.unit.name,
          unitType: s.unit.type,
          accessLevel: s.accessLevel,
        })),
        editLogs: t.editLogs.map((l) => ({
          id: l.id,
          actorName: l.actorName,
          unitCode: l.unitCode,
          summary: l.summary,
          version: l.version,
          createdAt: l.createdAt.toISOString(),
        })),
      };
    })
    .filter((t) => t.myAccess !== "NONE");

  return NextResponse.json({
    tables,
    allUnits,
    myUnits: memberships.map((m) => ({
      unitId: m.unitId,
      code: m.unitCode,
      name: m.unitName,
      role: m.role,
    })),
  });
}

export async function POST(req: Request) {
  const session = await auth();
  if (!session?.user || session.user.role === "STUDENT") {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const body = await req.json().catch(() => ({}));
  const title = String(body.title || "").trim();
  if (!title) {
    return NextResponse.json(
      { error: "Table title is required." },
      { status: 400 }
    );
  }

  const memberships = await getUserMemberships(session.user.id);
  const ownerUnitId = body.ownerUnitId
    ? String(body.ownerUnitId)
    : memberships[0]?.unitId || null;

  const ownerUnitCode =
    memberships.find((m) => m.unitId === ownerUnitId)?.unitCode ||
    memberships[0]?.unitCode ||
    "ADMIN";

  const sharesInput: { unitId: string; accessLevel: TableAccessLevel }[] =
    Array.isArray(body.shares)
      ? body.shares
          .filter(
            (s: { unitId?: string; accessLevel?: string }) =>
              s &&
              s.unitId &&
              s.unitId !== ownerUnitId &&
              (s.accessLevel === "VIEW" || s.accessLevel === "EDIT")
          )
          .map((s: { unitId: string; accessLevel: TableAccessLevel }) => ({
            unitId: String(s.unitId),
            accessLevel: s.accessLevel === "EDIT" ? "EDIT" : "VIEW",
          }))
      : [];

  const created = await prisma.sharedDataTable.create({
    data: {
      title,
      subtitle: body.subtitle ? String(body.subtitle).trim() : null,
      ownerUnitId,
      createdById: session.user.id,
      lastEditedById: session.user.id,
      lastEditedByName: session.user.name || session.user.email || "Staff",
      lastEditedUnitCode: ownerUnitCode,
      columns: Array.isArray(body.columns) ? body.columns : [],
      rows: Array.isArray(body.rows) ? body.rows : [],
      groupByColId: String(body.groupByColId || ""),
      subGroupByColId: String(body.subGroupByColId || ""),
      sortColId: String(body.sortColId || ""),
      sortDir: body.sortDir === "desc" ? "desc" : "asc",
      version: 1,
      isInstitutionWide: Boolean(body.isInstitutionWide),
      shares: {
        create: sharesInput,
      },
      editLogs: {
        create: {
          actorId: session.user.id,
          actorName: session.user.name || session.user.email || "Staff",
          unitCode: ownerUnitCode,
          summary: `Published shared table (${sharesInput.filter((s) => s.accessLevel === "EDIT").length} edit depts, ${sharesInput.filter((s) => s.accessLevel === "VIEW").length} view-only depts)`,
          version: 1,
        },
      },
    },
    include: {
      ownerUnit: { select: { id: true, code: true, name: true, type: true } },
      shares: {
        include: {
          unit: { select: { id: true, code: true, name: true, type: true } },
        },
      },
      editLogs: { orderBy: { createdAt: "desc" }, take: 8 },
    },
  });

  // Notify members of shared departments
  if (sharesInput.length > 0) {
    const sharedUnitIds = sharesInput.map((s) => s.unitId);
    const unitMembers = await prisma.membership.findMany({
      where: {
        unitId: { in: sharedUnitIds },
        userId: { not: session.user.id },
      },
      select: { userId: true },
    });
    const recipientIds = Array.from(new Set(unitMembers.map((m) => m.userId)));
    if (recipientIds.length > 0) {
      await notifyMany(
        recipientIds,
        {
          title: `[${ownerUnitCode}] Shared Data Table: ${created.title}`,
          body: `${session.user.name || ownerUnitCode} shared the data table "${created.title}" with your department. Open Form & PDF Maker (/dashboard/forms) to view or collaborate.`,
          url: `/dashboard/forms`,
        },
        "ROUTINE"
      ).catch(() => {});
    }

    for (const uid of sharedUnitIds) {
      await triggerPusher(channels.unit(uid), "shared-table-published", {
        tableId: created.id,
        title: created.title,
        fromUnit: ownerUnitCode,
      }).catch(() => {});
    }
  }

  return NextResponse.json({ table: created }, { status: 201 });
}
