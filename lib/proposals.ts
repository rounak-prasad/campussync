import { prisma } from "@/lib/prisma";
import { runImpactPass } from "@/lib/guardian/impact";
import { consultRepresentative } from "@/lib/representative/brief";
import { cohortRefsFrom } from "@/lib/representative/cohort-state";
import { embedChunk } from "@/lib/guardian/memory";
import type { ImpactReport, StudentBrief } from "@/types";

/**
 * Phase 6 §3 — rule deliberation & accountable adoption. A RuleProposal is a
 * deliberation artifact; on adoption it MINTS a KnowledgeChunk in DRAFT and the
 * Phase-5 lifecycle (promulgation → effective) takes over. Rejected proposals
 * mint nothing. This module holds the two reusable pieces: the §3.2-step-3
 * impact-check (reusing P4/P5) and the mint itself.
 */

export interface ProposalImpact {
  report: ImpactReport | null;
  brief: StudentBrief | null;
}

/**
 * §3.2 step 3 — run the guardian impact pass on the proposed rule text against
 * institutional memory, and consult the Representative on the affected cohorts.
 * Both are advisory; they inform the human decider. Behind ENABLE_AI.
 */
export async function runProposalImpact(proposalId: string): Promise<ProposalImpact> {
  if (process.env.ENABLE_AI !== "true") return { report: null, brief: null };

  const proposal = await prisma.ruleProposal.findUnique({
    where: { id: proposalId },
    select: {
      title: true,
      proposedContent: true,
      involvements: { select: { unitId: true } },
      cohortScope: { select: { branchUnitId: true, semester: true, section: true } },
    },
  });
  if (!proposal) return { report: null, brief: null };

  const report = await runImpactPass({
    title: proposal.title,
    content: proposal.proposedContent,
    deadline: null,
    unitIds: proposal.involvements.map((i) => i.unitId),
    cohorts: proposal.cohortScope.map((c) => ({
      branchUnitId: c.branchUnitId,
      semester: c.semester,
      section: c.section,
      batchYear: null,
    })),
  });

  const cohorts = await cohortRefsFrom(proposal.cohortScope);
  const brief = await consultRepresentative({
    kind: "RULE_PROPOSAL",
    cohorts,
    attachedFindings: report.findings,
    note: `Deliberating rule proposal “${proposal.title}”.`,
  });

  return { report, brief };
}

/**
 * Adoption mint — create the canonical KnowledgeChunk (lifecycle DRAFT), copy
 * the proposal's cohort scope into RuleCohortBinding, and link it back. Returns
 * the new chunk id. The caller records decidedBy/rationale and the audit entry.
 */
export async function mintRuleFromProposal(
  proposalId: string,
  opts: { sourceRef?: string; effectiveFrom?: Date | null; requiredLeadDays?: number | null }
): Promise<string> {
  const proposal = await prisma.ruleProposal.findUniqueOrThrow({
    where: { id: proposalId },
    select: {
      id: true, title: true, summary: true, proposedContent: true, bindsStudents: true,
      originUnitId: true,
      cohortScope: { select: { branchUnitId: true, semester: true, section: true } },
    },
  });

  const sourceRef =
    opts.sourceRef?.trim().slice(0, 120) || `RULE-${proposal.id.slice(-8).toUpperCase()}`;

  const chunk = await prisma.knowledgeChunk.create({
    data: {
      source: "POLICY",
      title: proposal.title.slice(0, 200),
      content: proposal.proposedContent,
      sourceRef,
      ownerUnitId: proposal.originUnitId,
      lifecycle: "DRAFT", // Phase 5 governs promulgation from here
      bindsStudents: proposal.bindsStudents,
      effectiveFrom: opts.effectiveFrom ?? null,
      requiredLeadDays: opts.requiredLeadDays ?? null,
      cohortBindings: {
        create: proposal.cohortScope.map((c) => ({
          branchUnitId: c.branchUnitId,
          semester: c.semester,
          section: c.section,
        })),
      },
    },
    select: { id: true, title: true, content: true },
  });

  await embedChunk(chunk.id, chunk.title, chunk.content); // best-effort, like /api/knowledge
  return chunk.id;
}
