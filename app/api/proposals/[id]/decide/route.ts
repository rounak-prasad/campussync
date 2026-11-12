import { NextResponse } from "next/server";

import { canAdoptProposal, getPermissionUser } from "@/lib/permissions";
import { prisma } from "@/lib/prisma";
import { mintRuleFromProposal } from "@/lib/proposals";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

/**
 * POST /api/proposals/[id]/decide — the accountable decision (§3.2 step 4).
 *   { action: "adopt" | "reject" | "withdraw", rationale?, sourceRef?,
 *     effectiveFrom?, requiredLeadDays? }
 *
 * Adopt/reject need adoption authority that COVERS the proposal's scope (a Head
 * for a unit-scoped rule, Leadership for institution-wide). Withdraw is the
 * proposer pulling their own proposal. Adoption MINTS a KnowledgeChunk in DRAFT
 * and hands off to Phase 5; reject/withdraw mint nothing. Every decision is
 * recorded with a name and rationale — the provenance chain (§3.2 step 5).
 */
export async function POST(req: Request, { params }: { params: { id: string } }) {
  const user = await getPermissionUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const proposal = await prisma.ruleProposal.findUnique({
    where: { id: params.id },
    select: {
      id: true, status: true, proposerId: true, originUnitId: true, title: true,
      cohortScope: { select: { branchUnitId: true } },
    },
  });
  if (!proposal) return NextResponse.json({ error: "Proposal not found" }, { status: 404 });
  if (proposal.status !== "PROPOSED" && proposal.status !== "UNDER_DELIBERATION") {
    return NextResponse.json({ error: "This proposal has already been decided." }, { status: 400 });
  }

  const body = await req.json().catch(() => ({}));
  const action = typeof body.action === "string" ? body.action : "";
  const rationale = typeof body.rationale === "string" ? body.rationale.trim().slice(0, 1000) : "";

  const institutionWide =
    proposal.cohortScope.length === 0 || proposal.cohortScope.some((s) => s.branchUnitId === null);

  // --- Withdraw: the proposer pulls it (or an adopter does) ----------------
  if (action === "withdraw") {
    const mayWithdraw =
      proposal.proposerId === user.id ||
      canAdoptProposal(user, { originUnitId: proposal.originUnitId, institutionWide });
    if (!mayWithdraw) {
      return NextResponse.json({ error: "Only the proposer (or an adopter) may withdraw it." }, { status: 403 });
    }
    await prisma.$transaction([
      prisma.ruleProposal.update({
        where: { id: proposal.id },
        data: {
          status: "WITHDRAWN",
          decidedById: user.id,
          decidedAt: new Date(),
          decisionRationale: rationale || "Withdrawn by the proposer.",
        },
      }),
      prisma.proposalComment.create({
        data: {
          proposalId: proposal.id, authorId: user.id, authorName: user.name ?? "Unknown",
          body: `Proposal WITHDRAWN${rationale ? `: ${rationale}` : "."}`,
        },
      }),
    ]);
    return NextResponse.json({ ok: true, status: "WITHDRAWN" });
  }

  // --- Adopt / Reject: need adoption authority over the scope --------------
  if (action !== "adopt" && action !== "reject") {
    return NextResponse.json({ error: "action must be adopt, reject or withdraw." }, { status: 400 });
  }
  if (!canAdoptProposal(user, { originUnitId: proposal.originUnitId, institutionWide })) {
    return NextResponse.json(
      {
        error: institutionWide
          ? "Adopting an institution-wide rule needs Leadership authority."
          : "Adopting this rule needs Head authority over its origin unit (or Leadership).",
      },
      { status: 403 }
    );
  }

  if (action === "reject") {
    if (!rationale) {
      return NextResponse.json({ error: "A rejection needs a rationale." }, { status: 400 });
    }
    await prisma.$transaction([
      prisma.ruleProposal.update({
        where: { id: proposal.id },
        data: { status: "REJECTED", decidedById: user.id, decidedAt: new Date(), decisionRationale: rationale },
      }),
      prisma.proposalComment.create({
        data: {
          proposalId: proposal.id, authorId: user.id, authorName: user.name ?? "Unknown",
          body: `Proposal REJECTED: ${rationale}`,
        },
      }),
    ]);
    return NextResponse.json({ ok: true, status: "REJECTED" });
  }

  // --- Adopt: mint the canonical KnowledgeChunk (DRAFT), then record it ----
  const effectiveFrom = body.effectiveFrom ? new Date(body.effectiveFrom) : null;
  const requiredLeadDays =
    Number.isInteger(Number(body.requiredLeadDays)) && Number(body.requiredLeadDays) >= 0
      ? Number(body.requiredLeadDays)
      : null;
  const ruleId = await mintRuleFromProposal(proposal.id, {
    sourceRef: typeof body.sourceRef === "string" ? body.sourceRef : undefined,
    effectiveFrom: effectiveFrom && !Number.isNaN(effectiveFrom.getTime()) ? effectiveFrom : null,
    requiredLeadDays,
  });

  await prisma.$transaction([
    prisma.ruleProposal.update({
      where: { id: proposal.id },
      data: {
        status: "ADOPTED",
        adoptedRuleId: ruleId,
        decidedById: user.id,
        decidedAt: new Date(),
        decisionRationale: rationale || "Adopted.",
      },
    }),
    prisma.proposalComment.create({
      data: {
        proposalId: proposal.id, authorId: user.id, authorName: user.name ?? "Unknown",
        body: `Proposal ADOPTED → rule minted in DRAFT (Phase 5 promulgation now governs)${
          rationale ? `: ${rationale}` : "."
        }`,
      },
    }),
  ]);

  return NextResponse.json({ ok: true, status: "ADOPTED", ruleId });
}
