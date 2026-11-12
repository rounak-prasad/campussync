import { NextResponse } from "next/server";

import { can, getPermissionUser } from "@/lib/permissions";
import { prisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

/**
 * Phase 6 §3 — the RuleProposal flow. Proposing is `proposal.create` (any unit
 * member, STAFF and above). The list is visible to anyone who can participate
 * in deliberation/adoption.
 */

// GET /api/proposals — the deliberation board.
export async function GET() {
  const user = await getPermissionUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (!can(user, "proposal.create")) {
    return NextResponse.json(
      { error: "Viewing rule proposals needs unit membership (STAFF and above)." },
      { status: 403 }
    );
  }

  const proposals = await prisma.ruleProposal.findMany({
    orderBy: [{ status: "asc" }, { updatedAt: "desc" }],
    select: {
      id: true, title: true, summary: true, status: true, bindsStudents: true,
      createdAt: true, decidedAt: true,
      proposer: { select: { name: true } },
      originUnit: { select: { code: true, name: true } },
      _count: { select: { signals: true, comments: true, involvements: true } },
    },
  });
  return NextResponse.json(proposals);
}

// POST /api/proposals — raise a proposal with its scope.
//   { title, summary, proposedContent, originUnitId?, bindsStudents?,
//     involvedUnitIds: string[], cohortScope: {branchUnitId?,semester?,section?}[] }
export async function POST(req: Request) {
  const user = await getPermissionUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (!can(user, "proposal.create")) {
    return NextResponse.json(
      { error: "Raising a rule proposal needs unit membership (STAFF and above)." },
      { status: 403 }
    );
  }

  const body = await req.json().catch(() => ({}));
  const title = typeof body.title === "string" ? body.title.trim().slice(0, 200) : "";
  const summary = typeof body.summary === "string" ? body.summary.trim().slice(0, 1000) : "";
  const proposedContent = typeof body.proposedContent === "string" ? body.proposedContent.trim() : "";
  if (!title || !summary || proposedContent.length < 10) {
    return NextResponse.json(
      { error: "title, summary and proposedContent (≥10 chars) are required" },
      { status: 400 }
    );
  }

  const originUnitId =
    typeof body.originUnitId === "string" && body.originUnitId ? body.originUnitId : null;
  const bindsStudents = Boolean(body.bindsStudents);
  const involvedUnitIds = Array.isArray(body.involvedUnitIds)
    ? (body.involvedUnitIds as unknown[]).filter((x): x is string => typeof x === "string" && !!x)
    : [];
  const cohortScope = Array.isArray(body.cohortScope)
    ? (body.cohortScope as Record<string, unknown>[]).map((c) => ({
        branchUnitId: typeof c.branchUnitId === "string" && c.branchUnitId ? c.branchUnitId : null,
        semester: Number.isInteger(Number(c.semester)) ? Number(c.semester) : null,
        section: typeof c.section === "string" && c.section ? c.section : null,
      }))
    : [];

  // Always include the origin unit in the involved set (it must weigh in).
  const involved = Array.from(new Set([...involvedUnitIds, ...(originUnitId ? [originUnitId] : [])]));

  const proposal = await prisma.ruleProposal.create({
    data: {
      title,
      summary,
      proposedContent,
      proposerId: user.id,
      originUnitId,
      bindsStudents,
      status: "PROPOSED",
      involvements: { create: involved.map((unitId) => ({ unitId })) },
      cohortScope: cohortScope.length > 0 ? { create: cohortScope } : undefined,
      // §3.2 step 5 — the provenance chain starts here, on the audit trail.
      comments: {
        create: {
          authorId: user.id,
          authorName: user.name ?? "Unknown",
          body: `Proposal raised${originUnitId ? "" : " (no origin unit)"}.`,
        },
      },
    },
    select: { id: true },
  });

  return NextResponse.json({ id: proposal.id }, { status: 201 });
}
