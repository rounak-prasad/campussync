import { NextResponse } from "next/server";

import { can, getPermissionUser } from "@/lib/permissions";
import { prisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";

// Part 3 §6: the catalog is configuration — `requesttype.manage`. A unit HEAD
// additionally holds `sla.adjust` for *their* unit (see PATCH).
async function requireManage() {
  const user = await getPermissionUser();
  if (!user) {
    return {
      ok: false as const,
      res: NextResponse.json({ error: "Unauthorized" }, { status: 401 }),
    };
  }
  if (!can(user, "requesttype.manage")) {
    return {
      ok: false as const,
      res: NextResponse.json(
        { error: "Managing the request catalog needs requesttype.manage." },
        { status: 403 }
      ),
    };
  }
  return { ok: true as const };
}

// GET /api/request-types — the catalog with queue stats (admin)
export async function GET() {
  const guard = await requireManage();
  if (!guard.ok) return guard.res;

  const types = await prisma.requestType.findMany({
    orderBy: [{ category: "asc" }, { name: "asc" }],
    include: {
      ownerUnit: { select: { id: true, name: true, code: true } },
      _count: { select: { requests: true } },
    },
  });

  return NextResponse.json(
    types.map((t) => ({
      id: t.id,
      code: t.code,
      name: t.name,
      category: t.category,
      ownerUnitId: t.ownerUnitId,
      ownerUnitName: t.ownerUnit.name,
      ownerUnitCode: t.ownerUnit.code,
      slaHours: t.slaHours,
      description: t.description,
      requiresAttachment: t.requiresAttachment,
      isConfidential: t.isConfidential,
      isOfficialRecord: t.isOfficialRecord,
      isActive: t.isActive,
      requestCount: t._count.requests,
    }))
  );
}

function sanitize(body: Record<string, unknown>) {
  const code =
    typeof body.code === "string"
      ? body.code.trim().toUpperCase().replace(/[^A-Z0-9_]/g, "").slice(0, 30)
      : "";
  const name = typeof body.name === "string" ? body.name.trim().slice(0, 120) : "";
  const category =
    typeof body.category === "string" ? body.category.trim().slice(0, 60) : "";
  const slaHours = Number(body.slaHours);
  return {
    code,
    name,
    category,
    slaHours:
      Number.isInteger(slaHours) && slaHours >= 1 && slaHours <= 24 * 365
        ? slaHours
        : null,
    ownerUnitId: typeof body.ownerUnitId === "string" ? body.ownerUnitId : "",
    description:
      typeof body.description === "string" && body.description.trim()
        ? body.description.trim().slice(0, 500)
        : null,
    requiresAttachment: Boolean(body.requiresAttachment),
    isConfidential: Boolean(body.isConfidential),
    isOfficialRecord: Boolean(body.isOfficialRecord),
    isActive: body.isActive === undefined ? true : Boolean(body.isActive),
  };
}

// POST /api/request-types — add a catalog entry (configuration, not code: spec §1)
export async function POST(req: Request) {
  const guard = await requireManage();
  if (!guard.ok) return guard.res;

  const s = sanitize(await req.json());
  if (!s.code || !s.name || !s.category || !s.slaHours || !s.ownerUnitId) {
    return NextResponse.json(
      { error: "code, name, category, ownerUnitId and a valid slaHours are required" },
      { status: 400 }
    );
  }
  const unit = await prisma.unit.findUnique({ where: { id: s.ownerUnitId } });
  if (!unit) {
    return NextResponse.json({ error: "Owning unit not found" }, { status: 404 });
  }

  try {
    const t = await prisma.requestType.create({
      data: {
        code: s.code,
        name: s.name,
        category: s.category,
        ownerUnitId: s.ownerUnitId,
        slaHours: s.slaHours,
        description: s.description,
        requiresAttachment: s.requiresAttachment,
        isConfidential: s.isConfidential,
        isOfficialRecord: s.isOfficialRecord,
      },
    });
    return NextResponse.json({ id: t.id }, { status: 201 });
  } catch {
    return NextResponse.json(
      { error: "A request type with that code already exists" },
      { status: 409 }
    );
  }
}

// PATCH /api/request-types — update a catalog entry.
// `requesttype.manage` may edit anything; a unit HEAD with `sla.adjust` (Part 3
// §2/§6) may change ONLY the slaHours of types their unit owns.
export async function PATCH(req: Request) {
  const user = await getPermissionUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const body = await req.json();
  const id = typeof body.id === "string" ? body.id : "";
  if (!id) {
    return NextResponse.json({ error: "id is required" }, { status: 400 });
  }

  if (!can(user, "requesttype.manage")) {
    // SLA-only path for unit heads.
    const existing = await prisma.requestType.findUnique({
      where: { id },
      select: { ownerUnitId: true },
    });
    if (!existing) {
      return NextResponse.json({ error: "Request type not found" }, { status: 404 });
    }
    if (!can(user, "sla.adjust", { unit: { id: existing.ownerUnitId } })) {
      return NextResponse.json(
        { error: "Adjusting this type needs requesttype.manage or sla.adjust in the owning unit." },
        { status: 403 }
      );
    }
    const sla = Number(body.slaHours);
    if (!Number.isInteger(sla) || sla < 1 || sla > 24 * 365) {
      return NextResponse.json(
        { error: "sla.adjust may only change slaHours (a whole number of hours)" },
        { status: 400 }
      );
    }
    await prisma.requestType.update({ where: { id }, data: { slaHours: sla } });
    return NextResponse.json({ ok: true, adjusted: "slaHours" });
  }

  const s = sanitize(body);
  if (s.ownerUnitId) {
    const unit = await prisma.unit.findUnique({ where: { id: s.ownerUnitId } });
    if (!unit) {
      return NextResponse.json({ error: "Owning unit not found" }, { status: 404 });
    }
  }

  try {
    await prisma.requestType.update({
      where: { id },
      data: {
        ...(s.code ? { code: s.code } : {}),
        ...(s.name ? { name: s.name } : {}),
        ...(s.category ? { category: s.category } : {}),
        ...(s.slaHours ? { slaHours: s.slaHours } : {}),
        ...(s.ownerUnitId ? { ownerUnitId: s.ownerUnitId } : {}),
        description: s.description,
        requiresAttachment: s.requiresAttachment,
        isConfidential: s.isConfidential,
        isOfficialRecord: s.isOfficialRecord,
        isActive: s.isActive,
      },
    });
  } catch {
    return NextResponse.json(
      { error: "Could not update (duplicate code?)" },
      { status: 409 }
    );
  }
  return NextResponse.json({ ok: true });
}
