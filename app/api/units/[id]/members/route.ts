import { NextResponse } from "next/server";
import { UnitRole } from "@prisma/client";

import { can, getPermissionUser } from "@/lib/permissions";
import { prisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const UNIT_ROLES = ["HEAD", "DEPUTY", "STAFF", "MEMBER"];

/**
 * Unit-scoped membership management (Part 3 §6):
 *   • a unit HEAD holds `member.manage` for THEIR unit;
 *   • `member.manage_any` (Super Admin) works across all units.
 * This endpoint only attaches/detaches existing staff accounts to ONE unit —
 * creating users, changing global roles or editing student profiles stays on
 * /api/users (member.manage_any).
 */
async function guardFor(unitId: string) {
  const user = await getPermissionUser();
  if (!user) {
    return {
      ok: false as const,
      res: NextResponse.json({ error: "Unauthorized" }, { status: 401 }),
    };
  }
  if (
    !can(user, "member.manage_any") &&
    !can(user, "member.manage", { unit: { id: unitId } })
  ) {
    return {
      ok: false as const,
      res: NextResponse.json(
        { error: "Managing this unit's members needs member.manage (its Head) or member.manage_any." },
        { status: 403 }
      ),
    };
  }
  return { ok: true as const, user };
}

// GET /api/units/[id]/members — the unit's membership list
export async function GET(
  _req: Request,
  { params }: { params: { id: string } }
) {
  const guard = await guardFor(params.id);
  if (!guard.ok) return guard.res;

  const members = await prisma.membership.findMany({
    where: { unitId: params.id },
    include: { user: { select: { id: true, name: true, email: true, role: true } } },
    orderBy: { createdAt: "asc" },
  });
  return NextResponse.json(
    members.map((m) => ({
      userId: m.user.id,
      name: m.user.name,
      email: m.user.email,
      globalRole: m.user.role,
      role: m.role,
      title: m.title,
    }))
  );
}

// POST /api/units/[id]/members — add/update a membership in this unit
export async function POST(
  req: Request,
  { params }: { params: { id: string } }
) {
  const guard = await guardFor(params.id);
  if (!guard.ok) return guard.res;

  const body = await req.json().catch(() => ({}));
  const userId = typeof body.userId === "string" ? body.userId : "";
  const role: UnitRole = UNIT_ROLES.includes(body.role)
    ? (body.role as UnitRole)
    : "STAFF";
  const title =
    typeof body.title === "string" && body.title.trim()
      ? body.title.trim().slice(0, 120)
      : null;

  if (!userId) {
    return NextResponse.json({ error: "userId is required" }, { status: 400 });
  }
  const [unit, target] = await Promise.all([
    prisma.unit.findUnique({ where: { id: params.id }, select: { id: true } }),
    prisma.user.findUnique({ where: { id: userId }, select: { id: true, role: true } }),
  ]);
  if (!unit) {
    return NextResponse.json({ error: "Unit not found" }, { status: 404 });
  }
  if (!target) {
    return NextResponse.json({ error: "User not found" }, { status: 404 });
  }
  if (target.role === "STUDENT") {
    return NextResponse.json(
      { error: "Students belong to a branch via their profile, not memberships" },
      { status: 400 }
    );
  }

  await prisma.membership.upsert({
    where: { userId_unitId: { userId, unitId: params.id } },
    update: { role, title },
    create: { userId, unitId: params.id, role, title },
  });
  return NextResponse.json({ ok: true }, { status: 201 });
}

// DELETE /api/units/[id]/members?userId= — remove a membership from this unit
export async function DELETE(
  req: Request,
  { params }: { params: { id: string } }
) {
  const guard = await guardFor(params.id);
  if (!guard.ok) return guard.res;

  const { searchParams } = new URL(req.url);
  const userId = searchParams.get("userId");
  if (!userId) {
    return NextResponse.json({ error: "userId is required" }, { status: 400 });
  }
  await prisma.membership
    .delete({ where: { userId_unitId: { userId, unitId: params.id } } })
    .catch(() => {});
  return NextResponse.json({ ok: true });
}
