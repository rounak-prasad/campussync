import { NextResponse } from "next/server";
import { UnitType } from "@prisma/client";

import { can, getPermissionUser } from "@/lib/permissions";
import { prisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";

const UNIT_TYPES = [
  "ACADEMIC",
  "ADMIN_OFFICE",
  "SUPPORT_SERVICE",
  "STATUTORY_COMMITTEE",
];

// Part 3 §6: units + the dependency graph are configuration — `unit.configure`.
async function requireConfigure() {
  const user = await getPermissionUser();
  if (!user) {
    return {
      ok: false as const,
      res: NextResponse.json({ error: "Unauthorized" }, { status: 401 }),
    };
  }
  if (!can(user, "unit.configure")) {
    return {
      ok: false as const,
      res: NextResponse.json(
        { error: "Configuring units needs unit.configure." },
        { status: 403 }
      ),
    };
  }
  return { ok: true as const };
}

// GET /api/units — list every unit with member counts, the parent link and the
// unit's outgoing dependency edges (the coordination graph, spec §2.6).
export async function GET() {
  const guard = await requireConfigure();
  if (!guard.ok) return guard.res;

  const units = await prisma.unit.findMany({
    orderBy: [{ type: "asc" }, { name: "asc" }],
    include: {
      _count: { select: { memberships: true, branchStudents: true } },
      parent: { select: { id: true, name: true, code: true } },
      dependsOn: {
        include: { prerequisite: { select: { id: true, name: true, code: true } } },
      },
    },
  });

  return NextResponse.json(
    units.map((u) => ({
      id: u.id,
      name: u.name,
      code: u.code,
      type: u.type,
      parentId: u.parentId,
      parentName: u.parent?.name ?? null,
      description: u.description,
      location: u.location,
      phone: u.phone,
      email: u.email,
      isActive: u.isActive,
      memberCount: u._count.memberships,
      studentCount: u._count.branchStudents,
      dependsOn: u.dependsOn.map((d) => ({
        id: d.id,
        prerequisiteId: d.prerequisiteId,
        prerequisiteName: d.prerequisite.name,
        prerequisiteCode: d.prerequisite.code,
        type: d.type,
        note: d.note,
      })),
    }))
  );
}

// POST /api/units — create a unit (configuration is data, not code: spec §1.2)
export async function POST(req: Request) {
  const guard = await requireConfigure();
  if (!guard.ok) return guard.res;

  const { name, code, type, parentId, description, location, phone, email } =
    await req.json();
  if (!name || typeof name !== "string" || !name.trim()) {
    return NextResponse.json({ error: "Name is required" }, { status: 400 });
  }
  if (!code || typeof code !== "string" || !code.trim()) {
    return NextResponse.json(
      { error: "A stable code is required (e.g. EXAM, CSE, LIB)" },
      { status: 400 }
    );
  }
  if (!UNIT_TYPES.includes(type)) {
    return NextResponse.json({ error: "Invalid unit type" }, { status: 400 });
  }
  if (parentId) {
    const parent = await prisma.unit.findUnique({ where: { id: parentId } });
    if (!parent) {
      return NextResponse.json({ error: "Parent unit not found" }, { status: 400 });
    }
  }

  try {
    const unit = await prisma.unit.create({
      data: {
        name: name.trim(),
        code: code.trim().toUpperCase(),
        type: type as UnitType,
        parentId: parentId || null,
        description: description || null,
        location: location || null,
        phone: phone || null,
        email: email || null,
      },
    });
    return NextResponse.json({ id: unit.id }, { status: 201 });
  } catch {
    return NextResponse.json(
      { error: "A unit with that code already exists" },
      { status: 409 }
    );
  }
}

// PATCH /api/units — update details (incl. parent, type, active flag)
export async function PATCH(req: Request) {
  const guard = await requireConfigure();
  if (!guard.ok) return guard.res;

  const body = await req.json();
  const { id, name, code, type, parentId, description, location, phone, email, isActive } =
    body;
  if (!id) {
    return NextResponse.json({ error: "id is required" }, { status: 400 });
  }
  if (parentId) {
    if (parentId === id) {
      return NextResponse.json(
        { error: "A unit cannot be its own parent" },
        { status: 400 }
      );
    }
    // Prevent cycles: the proposed parent must not be a descendant of this unit.
    let cursor: string | null = parentId;
    while (cursor) {
      if (cursor === id) {
        return NextResponse.json(
          { error: "That parent would create a cycle in the unit tree" },
          { status: 400 }
        );
      }
      const up: { parentId: string | null } | null = await prisma.unit.findUnique({
        where: { id: cursor },
        select: { parentId: true },
      });
      cursor = up?.parentId ?? null;
    }
  }

  try {
    await prisma.unit.update({
      where: { id },
      data: {
        ...(typeof name === "string" && name.trim() ? { name: name.trim() } : {}),
        ...(typeof code === "string" && code.trim()
          ? { code: code.trim().toUpperCase() }
          : {}),
        ...(UNIT_TYPES.includes(type) ? { type: type as UnitType } : {}),
        ...(parentId !== undefined ? { parentId: parentId || null } : {}),
        ...(typeof isActive === "boolean" ? { isActive } : {}),
        description: description ?? null,
        location: location ?? null,
        phone: phone ?? null,
        email: email ?? null,
      },
    });
  } catch {
    return NextResponse.json(
      { error: "Could not update (is the code already in use?)" },
      { status: 409 }
    );
  }

  return NextResponse.json({ ok: true });
}
