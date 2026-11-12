import { NextResponse } from "next/server";
import { Priority } from "@prisma/client";

import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const PRIORITIES = ["LOW", "NORMAL", "HIGH", "URGENT"];

async function requireAdmin() {
  const session = await auth();
  if (!session?.user)
    return { ok: false as const, res: NextResponse.json({ error: "Unauthorized" }, { status: 401 }) };
  if (session.user.role !== "SUPER_ADMIN")
    return { ok: false as const, res: NextResponse.json({ error: "Forbidden" }, { status: 403 }) };
  return { ok: true as const, userId: session.user.id };
}

// GET /api/templates — list reusable notice templates (admin)
export async function GET() {
  const guard = await requireAdmin();
  if (!guard.ok) return guard.res;
  const templates = await prisma.noticeTemplate.findMany({
    orderBy: { createdAt: "desc" },
  });
  return NextResponse.json(
    templates.map((t) => ({ ...t, createdAt: t.createdAt.toISOString() }))
  );
}

// POST /api/templates — save a reusable notice template (admin)
export async function POST(req: Request) {
  const guard = await requireAdmin();
  if (!guard.ok) return guard.res;

  const body = await req.json();
  const name = typeof body.name === "string" ? body.name.trim().slice(0, 120) : "";
  if (!name) {
    return NextResponse.json({ error: "Template name is required" }, { status: 400 });
  }
  const title = typeof body.title === "string" ? body.title.slice(0, 200) : "";
  const content = typeof body.content === "string" ? body.content.slice(0, 8000) : "";
  const priority = PRIORITIES.includes(body.priority) ? body.priority : "NORMAL";
  const isPublic = Boolean(body.isPublic);
  const rawUnitIds = body.unitIds ?? body.departmentIds; // legacy key accepted
  const unitIds = Array.isArray(rawUnitIds)
    ? rawUnitIds.filter((x: unknown) => typeof x === "string").slice(0, 100)
    : [];
  const audienceTags = Array.isArray(body.audienceTags)
    ? body.audienceTags.filter((x: unknown) => typeof x === "string").slice(0, 30)
    : [];

  const t = await prisma.noticeTemplate.create({
    data: {
      name,
      title,
      content,
      priority: priority as Priority,
      isPublic,
      unitIds,
      audienceTags,
      createdById: guard.userId,
    },
  });
  return NextResponse.json({ id: t.id }, { status: 201 });
}
