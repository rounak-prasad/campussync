import { prisma } from "@/lib/prisma";
import { notifyMany } from "@/lib/notify";
import { studentsBoundByRule } from "@/lib/awareness";
import type { Finding } from "@/types";

/**
 * Phase 5 §4 — rule promulgation, the mirror image of the pre-publish pass.
 * A rule that binds students cannot take effect until it has been *announced*
 * to them, with adequate lead time and adequate acknowledgement. Deterministic;
 * no AI. Advisory-first: it produces cited findings before it ever gates.
 *
 *   PROMULGATED ⇔ a published notice exists that
 *     • targets the rule's bound cohorts (every RuleCohortBinding is covered by
 *       one of the notice's cohort targets), AND
 *     • was published ≥ requiredLeadDays before effectiveFrom, AND
 *     • has been acknowledged by an adequate fraction of the bound cohort.
 */

const DAY = 86_400_000;

/** Acknowledgement bar (read-receipts / readiness over the announcement). */
function ackFractionRequired(): number {
  const n = Number(process.env.RULE_PROMULGATION_ACK_FRACTION);
  return Number.isFinite(n) && n > 0 && n <= 1 ? n : 0.5;
}

/** Burden-scaled default lead time when a rule leaves requiredLeadDays unset. */
export function defaultLeadDays(content: string, title: string): number {
  const t = `${title}\n${content}`.toLowerCase();
  // A payment / fee-process change defaults high — it is the canonical §1 example.
  if (/payment|fee|fine|charge|dues|refund/.test(t)) return 30;
  if (/exam|registration|enroll|admission/.test(t)) return 21;
  return 14;
}

type Binding = { branchUnitId: string | null; semester: number | null; section: string | null };

/** Does a notice cohort target COVER a binding (target ⊇ binding on every axis)? */
function targetCoversBinding(target: Binding, binding: Binding): boolean {
  const branchOk = target.branchUnitId === null || target.branchUnitId === binding.branchUnitId;
  const semOk = target.semester === null || target.semester === binding.semester;
  const sectionOk = target.section === null || target.section === binding.section;
  return branchOk && semOk && sectionOk;
}

export interface PromulgationResult {
  promulgated: boolean;
  announcement: { id: string; title: string; publishedAt: string } | null;
  ackFraction: number | null; // measured acknowledgement of the announcement
  findings: Finding[]; // cited reasons it is NOT promulgated (empty when it is)
}

interface RuleForCheck {
  id: string;
  title: string;
  sourceRef: string;
  content: string;
  bindsStudents: boolean;
  requiredLeadDays: number | null;
  effectiveFrom: Date | null;
  announcementNoticeId: string | null;
  cohortBindings: Binding[];
}

/**
 * The pre-effective check for a single rule. Returns whether PROMULGATED holds
 * and, when it does not, cite-or-omit findings explaining each gap (§2 rule 6).
 */
export async function checkPromulgation(ruleOrId: string | RuleForCheck): Promise<PromulgationResult> {
  const rule =
    typeof ruleOrId === "string"
      ? await prisma.knowledgeChunk.findUnique({
          where: { id: ruleOrId },
          select: {
            id: true, title: true, sourceRef: true, content: true, bindsStudents: true,
            requiredLeadDays: true, effectiveFrom: true, announcementNoticeId: true,
            cohortBindings: { select: { branchUnitId: true, semester: true, section: true } },
          },
        })
      : ruleOrId;

  if (!rule) {
    return { promulgated: false, announcement: null, ackFraction: null, findings: [] };
  }

  // A rule that imposes no student obligation needs no promulgation.
  if (!rule.bindsStudents) {
    return { promulgated: true, announcement: null, ackFraction: null, findings: [] };
  }

  const findings: Finding[] = [];
  const leadDays = rule.requiredLeadDays ?? defaultLeadDays(rule.content, rule.title);
  const evidence = { kind: "RULE" as const, ref: rule.sourceRef, snippet: rule.title.slice(0, 200) };

  // No announcement linked at all → not promulgated (the core promulgation failure).
  if (!rule.announcementNoticeId) {
    findings.push({
      type: "RULE_VIOLATION",
      severity: "HIGH",
      message: `Rule “${rule.title}” binds students but has not been announced to them. It cannot take effect until a notice promulgates it with ≥${leadDays} days' lead time.`,
      evidence: [evidence],
      suggestedFix: "Publish an announcement notice targeting the bound cohorts, then link it as the rule's promulgation.",
    });
    return { promulgated: false, announcement: null, ackFraction: null, findings };
  }

  const notice = await prisma.notice.findUnique({
    where: { id: rule.announcementNoticeId },
    select: {
      id: true, title: true, status: true, createdAt: true,
      cohortTargets: { select: { branchUnitId: true, semester: true, section: true } },
      targets: { select: { unitId: true } },
      seenReceipts: { select: { unitId: true } },
      acknowledgments: { select: { readinessStatus: true } },
    },
  });

  if (!notice || (notice.status !== "ACTIVE" && notice.status !== "ARCHIVED")) {
    findings.push({
      type: "RULE_VIOLATION",
      severity: "HIGH",
      message: `Rule “${rule.title}”'s announcement notice is not published — a rule binds only once its announcement is live.`,
      evidence: [evidence],
      suggestedFix: "Publish the announcement notice before the rule takes effect.",
    });
    return { promulgated: false, announcement: null, ackFraction: null, findings };
  }

  const noticeEvidence = { kind: "NOTICE" as const, ref: notice.id, snippet: notice.title.slice(0, 200) };
  const publishedAt = notice.createdAt; // publication proxy, consistent with the rest of the system

  // (a) Cohort coverage: every binding covered by some notice cohort target.
  // A notice with NO cohort targets reaches everyone, so it covers any binding.
  const bindings = rule.cohortBindings.length > 0 ? rule.cohortBindings : [{ branchUnitId: null, semester: null, section: null }];
  const covered =
    notice.cohortTargets.length === 0 ||
    bindings.every((b) => notice.cohortTargets.some((t) => targetCoversBinding(t, b)));
  if (!covered) {
    findings.push({
      type: "RULE_VIOLATION",
      severity: "HIGH",
      message: `The announcement for “${rule.title}” does not reach every cohort the rule binds — some bound students were never told.`,
      evidence: [evidence, noticeEvidence],
      suggestedFix: "Widen the announcement's cohort targets to cover all of the rule's bindings.",
    });
  }

  // (b) Lead time: published ≥ requiredLeadDays before effectiveFrom.
  if (rule.effectiveFrom) {
    const leadMs = rule.effectiveFrom.getTime() - publishedAt.getTime();
    const actualLeadDays = Math.floor(leadMs / DAY);
    if (actualLeadDays < leadDays) {
      findings.push({
        type: "FEASIBILITY",
        severity: "HIGH",
        message: `“${rule.title}” was announced only ${actualLeadDays} day(s) before it takes effect; this kind of rule needs at least ${leadDays} (vacatio legis).`,
        evidence: [evidence, noticeEvidence],
        suggestedFix: `Push the effective date to at least ${leadDays} days after the announcement, or announce earlier.`,
      });
    }
  }

  // (c) Acknowledgement: an adequate fraction of the bound cohort has seen it.
  // Read-receipts are unit-scoped in this schema; we use the announcement's
  // seen/ready receipts over its targeted units as the acknowledgement proxy.
  const denom = notice.targets.length;
  const seen = new Set(notice.seenReceipts.map((s) => s.unitId)).size;
  const ready = notice.acknowledgments.filter((a) => a.readinessStatus === "READY").length;
  const ackFraction = denom > 0 ? Math.max(seen, ready) / denom : seen + ready > 0 ? 1 : 0;
  const need = ackFractionRequired();
  if (ackFraction < need) {
    findings.push({
      type: "RULE_VIOLATION",
      severity: "MEDIUM",
      message: `Only ${Math.round(ackFraction * 100)}% of the announcement's audience has acknowledged it (need ${Math.round(need * 100)}%). The rule may bind students who have not yet seen it.`,
      evidence: [evidence, noticeEvidence],
      suggestedFix: "Send a reminder and wait for wider acknowledgement before making the rule effective.",
    });
  }

  return {
    promulgated: findings.length === 0,
    announcement: { id: notice.id, title: notice.title, publishedAt: publishedAt.toISOString() },
    ackFraction,
    findings,
  };
}

// ---------------------------------------------------------------------------
// §4.2 The rule sweep — advance ANNOUNCED → EFFECTIVE when PROMULGATED holds
// and now() >= effectiveFrom. Same cron family as the SLA / freshness sweeps.
// ---------------------------------------------------------------------------

export interface RuleSweepResult {
  scanned: number;
  madeEffective: number;
  blocked: number; // due but not yet promulgated — surfaced, never forced
}

export async function runRuleSweep(): Promise<RuleSweepResult> {
  const now = new Date();
  const due = await prisma.knowledgeChunk.findMany({
    where: {
      lifecycle: "ANNOUNCED",
      bindsStudents: true,
      effectiveFrom: { lte: now },
    },
    select: {
      id: true, title: true, sourceRef: true, content: true, bindsStudents: true,
      requiredLeadDays: true, effectiveFrom: true, announcementNoticeId: true,
      cohortBindings: { select: { branchUnitId: true, semester: true, section: true } },
    },
  });

  let madeEffective = 0;
  let blocked = 0;
  for (const rule of due) {
    const result = await checkPromulgation(rule);
    if (result.promulgated) {
      await prisma.knowledgeChunk.update({
        where: { id: rule.id },
        data: { lifecycle: "EFFECTIVE" },
      });
      madeEffective += 1;
      // Phase 7 §4c — a new EFFECTIVE rule that binds you is high-stakes reach.
      try {
        const students = await studentsBoundByRule(rule.id);
        await notifyMany(
          students,
          { title: "A new rule now applies to you", body: rule.title, url: "/student" },
          "HIGH"
        );
      } catch (err) {
        console.error("[rule-sweep] notify failed:", err);
      }
    } else {
      blocked += 1; // stays ANNOUNCED; the gap is visible via checkPromulgation
    }
  }

  return { scanned: due.length, madeEffective, blocked };
}
