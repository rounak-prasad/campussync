import { NextResponse } from "next/server";

import { can, getPermissionUser } from "@/lib/permissions";
import { prisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

// GET /api/integrations/[sourceId] — detail + recent sync runs (observability §2.3).
export async function GET(_req: Request, { params }: { params: { sourceId: string } }) {
  const user = await getPermissionUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (!can(user, "integration.view_sync")) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const source = await prisma.integrationSource.findUnique({
    where: { id: params.sourceId },
    select: {
      id: true, name: true, kind: true, config: true, isActive: true, status: true,
      lastSyncedAt: true, createdAt: true,
      syncRuns: {
        orderBy: { startedAt: "desc" },
        take: 20,
        select: {
          id: true, entityType: true, status: true, recordsIngested: true,
          startedAt: true, finishedAt: true, errors: true,
        },
      },
      _count: { select: { refs: true } },
    },
  });
  if (!source) return NextResponse.json({ error: "Source not found" }, { status: 404 });
  // Only admins (integration.manage) need the secret; never leak it here.
  return NextResponse.json(source);
}

// PATCH /api/integrations/[sourceId] — edit config / active flag (manage).
export async function PATCH(req: Request, { params }: { params: { sourceId: string } }) {
  const user = await getPermissionUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (!can(user, "integration.manage")) {
    return NextResponse.json({ error: "Editing integrations needs integration.manage." }, { status: 403 });
  }

  const body = await req.json().catch(() => ({}));
  const data: { name?: string; config?: object; isActive?: boolean } = {};
  if (typeof body.name === "string" && body.name.trim()) data.name = body.name.trim().slice(0, 120);
  if (typeof body.config === "object" && body.config) data.config = body.config;
  if (typeof body.isActive === "boolean") data.isActive = body.isActive;

  await prisma.integrationSource.update({ where: { id: params.sourceId }, data });
  return NextResponse.json({ ok: true });
}

// DELETE /api/integrations/[sourceId] — remove a source (and its refs/runs).
export async function DELETE(_req: Request, { params }: { params: { sourceId: string } }) {
  const user = await getPermissionUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (!can(user, "integration.manage")) {
    return NextResponse.json({ error: "Deleting integrations needs integration.manage." }, { status: 403 });
  }
  await prisma.integrationSource.delete({ where: { id: params.sourceId } }).catch(() => {});
  return NextResponse.json({ ok: true });
}
