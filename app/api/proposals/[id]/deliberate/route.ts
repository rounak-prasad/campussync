import { NextResponse } from "next/server";

import { canDeliberateProposal, getPermissionUser } from "@/lib/permissions";
import { prisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const STANCES = new Set(["SUPPORT", "OBJECT", "ABSTAIN"]);

/**
 * POST /api/proposals/[id]/deliberate — add a comment and/or one advisory
 * signal (§3.2 step 2). Only members of the proposal's involved units may
 * deliberate. Signals are advisory and never binding; one per user (upserted).
 *   { comment?: string, stance?: "SUPPORT"|"OBJECT"|"ABSTAIN", rationale?: string }
 */
export async function POST(req: Request, { params }: { params: { id: string } }) {
  const user = await getPermissionUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const proposal = await prisma.ruleProposal.findUnique({
    where: { id: params.id },
    select: { id: true, status: true, involvements: { select: { unitId: true } } },
  });
  if (!proposal) return NextResponse.json({ error: "Proposal not found" }, { status: 404 });

  const involvedUnitIds = proposal.involvements.map((i) => i.unitId);
  if (!canDeliberateProposal(user, involvedUnitIds)) {
    return NextResponse.json(
      { error: "Deliberating needs membership in one of the proposal's involved units." },
      { status: 403 }
    );
  }
  if (proposal.status !== "PROPOSED" && proposal.status !== "UNDER_DELIBERATION") {
    return NextResponse.json(
      { error: "This proposal is closed to deliberation." },
      { status: 400 }
    );
  }

  const body = await req.json().catch(() => ({}));
  const comment = typeof body.comment === "string" ? body.comment.trim().slice(0, 2000) : "";
  const stance = typeof body.stance === "string" ? body.stance.toUpperCase() : "";
  const rationale = typeof body.rationale === "string" ? body.rationale.trim().slice(0, 1000) : null;

  if (!comment && !STANCES.has(stance)) {
    return NextResponse.json({ error: "Provide a comment and/or a valid stance." }, { status: 400 });
  }

  // The signal's unit = the user's first involved-unit membership (for context).
  const signalUnitId = user.memberships.find((m) => involvedUnitIds.includes(m.unitId))?.unitId ?? null;

  await prisma.$transaction(async (tx) => {
    if (comment) {
      await tx.proposalComment.create({
        data: { proposalId: proposal.id, authorId: user.id, authorName: user.name ?? "Unknown", body: comment },
      });
    }
    if (STANCES.has(stance)) {
      await tx.proposalSignal.upsert({
        where: { proposalId_userId: { proposalId: proposal.id, userId: user.id } },
        create: { proposalId: proposal.id, userId: user.id, unitId: signalUnitId, stance, rationale },
        update: { stance, rationale, unitId: signalUnitId },
      });
    }
    // Open it for deliberation on first activity.
    if (proposal.status === "PROPOSED") {
      await tx.ruleProposal.update({
        where: { id: proposal.id },
        data: { status: "UNDER_DELIBERATION" },
      });
    }
  });

  return NextResponse.json({ ok: true });
}
