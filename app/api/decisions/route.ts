import { NextResponse } from "next/server";

import { prisma } from "@/lib/prisma";
import { can, getPermissionUser } from "@/lib/permissions";
import {
  decisionInclude,
  decisionVisibleWhere,
  nextDecisionRef,
  serializeDecision,
  unitLeadIds,
} from "@/lib/decisions";
import { notifyMany } from "@/lib/notify";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

// GET /api/decisions — every decision this user may see.
export async function GET() {
  const user = await getPermissionUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (user.role === "STUDENT") return NextResponse.json({ error: "Forbidden" }, { status: 403 });

  const decisions = await prisma.decision.findMany({
    where: decisionVisibleWhere(user),
    include: decisionInclude,
    orderBy: { updatedAt: "desc" },
    take: 200,
  });
  return NextResponse.json({ decisions: decisions.map((d) => serializeDecision(d, user)) });
}

// POST /api/decisions — raise a matter. { title, summary, originUnitId, involvedUnitIds[] }
export async function POST(req: Request) {
  const user = await getPermissionUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const body = await req.json().catch(() => ({}));
  const title = typeof body.title === "string" ? body.title.trim() : "";
  const summary = typeof body.summary === "string" ? body.summary.trim() : "";
  const originUnitId = typeof body.originUnitId === "string" ? body.originUnitId : "";
  const involvedUnitIds: string[] = Array.isArray(body.involvedUnitIds)
    ? Array.from(
        new Set<string>(
          body.involvedUnitIds.filter((x: unknown): x is string => typeof x === "string")
        )
      ).filter((id) => id !== originUnitId)
    : [];

  if (title.length < 5 || title.length > 200) {
    return NextResponse.json({ error: "Give the matter a title of 5 to 200 characters." }, { status: 400 });
  }
  if (summary.length < 10 || summary.length > 8000) {
    return NextResponse.json({ error: "Describe the matter and what you propose (at least 10 characters)." }, { status: 400 });
  }
  if (!originUnitId) {
    return NextResponse.json({ error: "Choose the unit raising this matter." }, { status: 400 });
  }
  // You raise a matter on behalf of a unit you belong to (Leadership: any unit).
  if (!can(user, "decision.raise", { unit: { id: originUnitId } })) {
    return NextResponse.json(
      { error: "You can only raise a matter on behalf of a unit you belong to." },
      { status: 403 }
    );
  }
  if (involvedUnitIds.length === 0) {
    return NextResponse.json(
      { error: "Choose at least one other unit that must weigh in." },
      { status: 400 }
    );
  }
  if (involvedUnitIds.length > 25) {
    return NextResponse.json({ error: "Too many units (25 at most)." }, { status: 400 });
  }

  const units = await prisma.unit.findMany({
    where: { id: { in: [originUnitId, ...involvedUnitIds] }, isActive: true },
    select: { id: true, code: true },
  });
  if (units.length !== involvedUnitIds.length + 1) {
    return NextResponse.json({ error: "One of the chosen units no longer exists." }, { status: 400 });
  }

  const created = await prisma.$transaction(async (tx) => {
    const refNo = await nextDecisionRef(tx);
    return tx.decision.create({
      data: {
        refNo,
        title,
        summary,
        originUnitId,
        raisedById: user.id,
        units: { create: involvedUnitIds.map((unitId) => ({ unitId })) },
      },
      include: decisionInclude,
    });
  });

  const originCode = units.find((u) => u.id === originUnitId)?.code ?? "A unit";
  await notifyMany(
    (await unitLeadIds(involvedUnitIds)).filter((id) => id !== user.id),
    {
      title: `${created.refNo}: your unit's position is requested`,
      body: `${originCode} has raised "${title}" and asked your unit to weigh in.`,
      url: `/dashboard/decisions?open=${created.id}`,
    },
    "ROUTINE"
  ).catch(() => {});

  return NextResponse.json({ decision: serializeDecision(created, user) }, { status: 201 });
}
