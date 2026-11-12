import { NextResponse } from "next/server";

import { can, canAdoptProposal, getPermissionUser } from "@/lib/permissions";
import { prisma } from "@/lib/prisma";
import { runProposalImpact } from "@/lib/proposals";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

/** Institution-wide = empty scope, or any all-branches (null-branch) scope row. */
function isInstitutionWide(scope: { branchUnitId: string | null }[]): boolean {
  return scope.length === 0 || scope.some((s) => s.branchUnitId === null);
}

// GET /api/proposals/[id] — full proposal with deliberation + (advisory) impact.
export async function GET(_req: Request, { params }: { params: { id: string } }) {
  const user = await getPermissionUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (!can(user, "proposal.create")) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const proposal = await prisma.ruleProposal.findUnique({
    where: { id: params.id },
    include: {
      proposer: { select: { name: true } },
      decidedBy: { select: { name: true } },
      originUnit: { select: { id: true, code: true, name: true } },
      adoptedRule: { select: { id: true, sourceRef: true, lifecycle: true } },
      involvements: { include: { unit: { select: { id: true, code: true, name: true } } } },
      comments: { orderBy: { createdAt: "asc" } },
      signals: { include: { user: { select: { name: true } } }, orderBy: { createdAt: "asc" } },
      cohortScope: true,
    },
  });
  if (!proposal) return NextResponse.json({ error: "Proposal not found" }, { status: 404 });

  // §3.2 step 2 — advisory signals rendered as a "sense of the room" to everyone;
  // the per-person breakdown (with rationales) is reserved for the decider.
  const tally = { SUPPORT: 0, OBJECT: 0, ABSTAIN: 0 } as Record<string, number>;
  for (const s of proposal.signals) tally[s.stance] = (tally[s.stance] ?? 0) + 1;

  const involvedUnitIds = proposal.involvements.map((i) => i.unitId);
  const institutionWide = isInstitutionWide(proposal.cohortScope);
  const canAdopt = canAdoptProposal(user, { originUnitId: proposal.originUnitId, institutionWide });
  const mySignal = proposal.signals.find((s) => s.userId === user.id) ?? null;

  // §3.2 step 3 — impact-check (advisory, reuses P4/P5). Only meaningful while
  // the proposal is still open and only when the AI layer is on.
  const open = proposal.status === "PROPOSED" || proposal.status === "UNDER_DELIBERATION";
  const impact = open ? await runProposalImpact(proposal.id) : { report: null, brief: null };

  return NextResponse.json({
    id: proposal.id,
    title: proposal.title,
    summary: proposal.summary,
    proposedContent: proposal.proposedContent,
    status: proposal.status,
    bindsStudents: proposal.bindsStudents,
    institutionWide,
    proposer: proposal.proposer.name,
    originUnit: proposal.originUnit,
    decidedBy: proposal.decidedBy?.name ?? null,
    decidedAt: proposal.decidedAt,
    decisionRationale: proposal.decisionRationale,
    adoptedRule: proposal.adoptedRule,
    involvements: proposal.involvements.map((i) => ({
      unit: i.unit,
      acknowledgedAt: i.acknowledgedAt,
    })),
    cohortScope: proposal.cohortScope.map((c) => ({
      branchUnitId: c.branchUnitId,
      semester: c.semester,
      section: c.section,
    })),
    comments: proposal.comments.map((c) => ({
      authorName: c.authorName,
      body: c.body,
      createdAt: c.createdAt,
    })),
    signalTally: tally,
    // Identity-attached breakdown only for the accountable decider (§2.1 chill).
    signals: canAdopt
      ? proposal.signals.map((s) => ({
          userName: s.user.name,
          stance: s.stance,
          rationale: s.rationale,
          createdAt: s.createdAt,
        }))
      : undefined,
    mySignal: mySignal ? { stance: mySignal.stance, rationale: mySignal.rationale } : null,
    permissions: {
      canDeliberate: involvedUnitIds.some((uid) => can(user, "proposal.deliberate", { unit: { id: uid } })) || canAdopt,
      canAdopt,
    },
    impact: impact.report,
    brief: impact.brief,
  });
}
