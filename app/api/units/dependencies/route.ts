import { NextResponse } from "next/server";
import { DependencyType } from "@prisma/client";

import { can, getPermissionUser } from "@/lib/permissions";
import { prisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";

const DEPENDENCY_TYPES = ["PREREQUISITE", "REPORTS_TO"];

// The coordination graph is configuration too (Part 3 §6): `unit.configure`.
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
        { error: "Configuring the dependency graph needs unit.configure." },
        { status: 403 }
      ),
    };
  }
  return { ok: true as const };
}

// Walks existing PREREQUISITE edges from `startId`; returns true if `targetId`
// is reachable — i.e. adding dependent→prerequisite would close a cycle.
async function wouldCreateCycle(dependentId: string, prerequisiteId: string) {
  // New edge says: dependent needs prerequisite first. A cycle exists if the
  // prerequisite already (transitively) depends on the dependent.
  const edges = await prisma.unitDependency.findMany({
    where: { type: "PREREQUISITE" },
    select: { dependentId: true, prerequisiteId: true },
  });
  const out = new Map<string, string[]>();
  for (const e of edges) {
    (out.get(e.dependentId) ?? out.set(e.dependentId, []).get(e.dependentId)!)
      .push(e.prerequisiteId);
  }
  const seen = new Set<string>();
  const stack = [prerequisiteId];
  while (stack.length) {
    const cur = stack.pop()!;
    if (cur === dependentId) return true;
    if (seen.has(cur)) continue;
    seen.add(cur);
    stack.push(...(out.get(cur) ?? []));
  }
  return false;
}

// GET /api/units/dependencies — the whole coordination graph (admin)
export async function GET() {
  const guard = await requireConfigure();
  if (!guard.ok) return guard.res;

  const edges = await prisma.unitDependency.findMany({
    orderBy: { createdAt: "asc" },
    include: {
      dependent: { select: { id: true, name: true, code: true } },
      prerequisite: { select: { id: true, name: true, code: true } },
    },
  });

  return NextResponse.json(
    edges.map((e) => ({
      id: e.id,
      dependentId: e.dependentId,
      dependentName: e.dependent.name,
      dependentCode: e.dependent.code,
      prerequisiteId: e.prerequisiteId,
      prerequisiteName: e.prerequisite.name,
      prerequisiteCode: e.prerequisite.code,
      type: e.type,
      note: e.note,
    }))
  );
}

// POST /api/units/dependencies — add a standing coordination edge:
// `dependent` needs `prerequisite` to act first (spec §2.6).
export async function POST(req: Request) {
  const guard = await requireConfigure();
  if (!guard.ok) return guard.res;

  const { dependentId, prerequisiteId, type, note } = await req.json();
  if (!dependentId || !prerequisiteId) {
    return NextResponse.json(
      { error: "dependentId and prerequisiteId are required" },
      { status: 400 }
    );
  }
  if (dependentId === prerequisiteId) {
    return NextResponse.json(
      { error: "A unit cannot depend on itself" },
      { status: 400 }
    );
  }
  const safeType: DependencyType = DEPENDENCY_TYPES.includes(type)
    ? (type as DependencyType)
    : "PREREQUISITE";

  const [dep, pre] = await Promise.all([
    prisma.unit.findUnique({ where: { id: dependentId }, select: { id: true } }),
    prisma.unit.findUnique({ where: { id: prerequisiteId }, select: { id: true } }),
  ]);
  if (!dep || !pre) {
    return NextResponse.json({ error: "Unit not found" }, { status: 404 });
  }

  if (safeType === "PREREQUISITE" && await wouldCreateCycle(dependentId, prerequisiteId)) {
    return NextResponse.json(
      { error: "That edge would create a dependency cycle." },
      { status: 409 }
    );
  }

  try {
    const edge = await prisma.unitDependency.create({
      data: {
        dependentId,
        prerequisiteId,
        type: safeType,
        note: typeof note === "string" && note.trim() ? note.trim().slice(0, 500) : null,
      },
    });
    return NextResponse.json({ id: edge.id }, { status: 201 });
  } catch {
    return NextResponse.json(
      { error: "That dependency edge already exists" },
      { status: 409 }
    );
  }
}

// DELETE /api/units/dependencies?id= — remove an edge (admin)
export async function DELETE(req: Request) {
  const guard = await requireConfigure();
  if (!guard.ok) return guard.res;

  const { searchParams } = new URL(req.url);
  const id = searchParams.get("id");
  if (!id) {
    return NextResponse.json({ error: "id is required" }, { status: 400 });
  }
  await prisma.unitDependency.delete({ where: { id } }).catch(() => {});
  return NextResponse.json({ ok: true });
}
