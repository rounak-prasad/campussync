import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { getUserMemberships } from "@/lib/units";
import { triggerPusher } from "@/lib/pusher-server";
import { channels } from "@/lib/realtime";
import { resolveUserTableAccess } from "@/lib/shared-tables";
import type { TableAccessLevel } from "@prisma/client";

export const dynamic = "force-dynamic";

export async function GET(
  _req: Request,
  { params }: { params: { id: string } }
) {
  const session = await auth();
  if (!session?.user || session.user.role === "STUDENT") {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const memberships = await getUserMemberships(session.user.id);
  const myUnitIdSet = new Set(memberships.map((m) => m.unitId));

  const table = await prisma.sharedDataTable.findUnique({
    where: { id: params.id },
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
        take: 12,
      },
    },
  });

  if (!table) {
    return NextResponse.json({ error: "Table not found" }, { status: 404 });
  }

  const myAccess = resolveUserTableAccess({
    userId: session.user.id,
    userRole: session.user.role,
    userUnitIds: myUnitIdSet,
    table,
  });

  if (myAccess === "NONE") {
    return NextResponse.json(
      { error: "Your department does not have access to this table." },
      { status: 403 }
    );
  }

  return NextResponse.json({
    table: {
      id: table.id,
      title: table.title,
      subtitle: table.subtitle,
      ownerUnitId: table.ownerUnitId,
      ownerUnit: table.ownerUnit,
      createdBy: table.createdBy,
      lastEditedByName: table.lastEditedByName,
      lastEditedUnitCode: table.lastEditedUnitCode,
      columns: table.columns,
      rows: table.rows,
      groupByColId: table.groupByColId,
      subGroupByColId: table.subGroupByColId,
      sortColId: table.sortColId,
      sortDir: table.sortDir,
      version: table.version,
      isInstitutionWide: table.isInstitutionWide,
      updatedAt: table.updatedAt.toISOString(),
      myAccess,
      shares: table.shares.map((s) => ({
        unitId: s.unitId,
        unitCode: s.unit.code,
        unitName: s.unit.name,
        unitType: s.unit.type,
        accessLevel: s.accessLevel,
      })),
      editLogs: table.editLogs.map((l) => ({
        id: l.id,
        actorName: l.actorName,
        unitCode: l.unitCode,
        summary: l.summary,
        version: l.version,
        createdAt: l.createdAt.toISOString(),
      })),
    },
  });
}

export async function PATCH(
  req: Request,
  { params }: { params: { id: string } }
) {
  const session = await auth();
  if (!session?.user || session.user.role === "STUDENT") {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const memberships = await getUserMemberships(session.user.id);
  const myUnitIdSet = new Set(memberships.map((m) => m.unitId));
  const actorUnitCode = memberships[0]?.unitCode || session.user.role;

  const existing = await prisma.sharedDataTable.findUnique({
    where: { id: params.id },
    include: { shares: true },
  });

  if (!existing) {
    return NextResponse.json({ error: "Table not found" }, { status: 404 });
  }

  const myAccess = resolveUserTableAccess({
    userId: session.user.id,
    userRole: session.user.role,
    userUnitIds: myUnitIdSet,
    table: existing,
  });

  if (myAccess !== "OWNER" && myAccess !== "EDIT") {
    return NextResponse.json(
      {
        error:
          "Read-Only Access: Your department only has VIEW permission on this table and cannot save edits.",
      },
      { status: 403 }
    );
  }

  const body = await req.json().catch(() => ({}));
  const nextVersion = existing.version + 1;

  // Only OWNER can change department sharing permissions
  if (myAccess === "OWNER" && Array.isArray(body.shares)) {
    const cleanShares: { unitId: string; accessLevel: TableAccessLevel }[] =
      body.shares
        .filter(
          (s: { unitId?: string; accessLevel?: string }) =>
            s &&
            s.unitId &&
            s.unitId !== existing.ownerUnitId &&
            (s.accessLevel === "VIEW" || s.accessLevel === "EDIT")
        )
        .map((s: { unitId: string; accessLevel: TableAccessLevel }) => ({
          unitId: String(s.unitId),
          accessLevel: s.accessLevel === "EDIT" ? "EDIT" : "VIEW",
        }));

    await prisma.sharedDataTableAccess.deleteMany({
      where: { tableId: existing.id },
    });
    if (cleanShares.length > 0) {
      await prisma.sharedDataTableAccess.createMany({
        data: cleanShares.map((s) => ({
          tableId: existing.id,
          unitId: s.unitId,
          accessLevel: s.accessLevel,
        })),
      });
    }
  }

  const summaryNote = body.editSummary
    ? String(body.editSummary)
    : `Synced collaborative changes (${
        Array.isArray(body.rows) ? body.rows.length : "updated"
      } rows, ${
        Array.isArray(body.columns) ? body.columns.length : "updated"
      } columns)`;

  const updated = await prisma.sharedDataTable.update({
    where: { id: existing.id },
    data: {
      title: body.title !== undefined ? String(body.title).trim() : undefined,
      subtitle:
        body.subtitle !== undefined ? String(body.subtitle).trim() : undefined,
      columns: body.columns !== undefined ? body.columns : undefined,
      rows: body.rows !== undefined ? body.rows : undefined,
      groupByColId:
        body.groupByColId !== undefined ? String(body.groupByColId) : undefined,
      subGroupByColId:
        body.subGroupByColId !== undefined
          ? String(body.subGroupByColId)
          : undefined,
      sortColId:
        body.sortColId !== undefined ? String(body.sortColId) : undefined,
      sortDir:
        body.sortDir !== undefined
          ? body.sortDir === "desc"
            ? "desc"
            : "asc"
          : undefined,
      isInstitutionWide:
        myAccess === "OWNER" && body.isInstitutionWide !== undefined
          ? Boolean(body.isInstitutionWide)
          : undefined,
      lastEditedById: session.user.id,
      lastEditedByName: session.user.name || session.user.email || "Staff",
      lastEditedUnitCode: actorUnitCode,
      version: nextVersion,
      editLogs: {
        create: {
          actorId: session.user.id,
          actorName: session.user.name || session.user.email || "Staff",
          unitCode: actorUnitCode,
          summary: summaryNote,
          version: nextVersion,
        },
      },
    },
    include: {
      ownerUnit: { select: { id: true, code: true, name: true, type: true } },
      shares: {
        include: {
          unit: { select: { id: true, code: true, name: true, type: true } },
        },
        orderBy: { grantedAt: "asc" },
      },
      editLogs: {
        orderBy: { createdAt: "desc" },
        take: 12,
      },
    },
  });

  // Broadcast real-time update to collaborating departments
  await triggerPusher(channels.sharedTable(updated.id), "table-updated", {
    tableId: updated.id,
    version: updated.version,
    lastEditedByName: updated.lastEditedByName,
    lastEditedUnitCode: updated.lastEditedUnitCode,
  }).catch(() => {});

  return NextResponse.json({
    table: {
      ...updated,
      updatedAt: updated.updatedAt.toISOString(),
      myAccess,
      shares: updated.shares.map((s) => ({
        unitId: s.unitId,
        unitCode: s.unit.code,
        unitName: s.unit.name,
        unitType: s.unit.type,
        accessLevel: s.accessLevel,
      })),
      editLogs: updated.editLogs.map((l) => ({
        id: l.id,
        actorName: l.actorName,
        unitCode: l.unitCode,
        summary: l.summary,
        version: l.version,
        createdAt: l.createdAt.toISOString(),
      })),
    },
  });
}

export async function DELETE(
  _req: Request,
  { params }: { params: { id: string } }
) {
  const session = await auth();
  if (!session?.user || session.user.role === "STUDENT") {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const memberships = await getUserMemberships(session.user.id);
  const myUnitIdSet = new Set(memberships.map((m) => m.unitId));

  const existing = await prisma.sharedDataTable.findUnique({
    where: { id: params.id },
    include: { shares: true },
  });
  if (!existing) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }

  const myAccess = resolveUserTableAccess({
    userId: session.user.id,
    userRole: session.user.role,
    userUnitIds: myUnitIdSet,
    table: existing,
  });

  if (myAccess !== "OWNER") {
    return NextResponse.json(
      { error: "Only the owning department can delete a shared table." },
      { status: 403 }
    );
  }

  await prisma.sharedDataTable.delete({ where: { id: params.id } });
  return NextResponse.json({ deleted: true });
}
