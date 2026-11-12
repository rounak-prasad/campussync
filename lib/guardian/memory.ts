import { prisma } from "@/lib/prisma";
import { storeEmbedding } from "@/lib/guardian/embeddings";
import { groqJson, llmAvailable } from "@/lib/guardian/llm";
import { retireResolvedFacts } from "@/lib/guardian/freshness";

/**
 * Phase 4 — the institutional-memory side: knowledge loading (§2.1/§7),
 * the curation pipeline (§3) and the decision→outcome feedback loop (§2.3).
 */

// ---------------------------------------------------------------------------
// Knowledge loading: chunk long text (~800 tokens ≈ 3200 chars) on paragraph
// boundaries; embed on write (best-effort).
// ---------------------------------------------------------------------------

export function chunkText(text: string, maxChars = 3200): string[] {
  const paragraphs = text.split(/\n{2,}/).map((p) => p.trim()).filter(Boolean);
  const chunks: string[] = [];
  let current = "";
  for (const p of paragraphs) {
    if ((current + "\n\n" + p).length > maxChars && current) {
      chunks.push(current);
      current = p;
    } else {
      current = current ? `${current}\n\n${p}` : p;
    }
    // A single oversized paragraph still gets split hard.
    while (current.length > maxChars) {
      chunks.push(current.slice(0, maxChars));
      current = current.slice(maxChars);
    }
  }
  if (current) chunks.push(current);
  return chunks;
}

export async function embedChunk(id: string, title: string, content: string) {
  await storeEmbedding("KnowledgeChunk", id, `${title}\n${content}`);
}

// ---------------------------------------------------------------------------
// §3 The curation pipeline: ComplianceReport → (verifier gate) → LLM
// distillation (JSON only; reject on parse failure) → merge-or-create
// HardshipFact. Confidential committee data never reaches this path —
// ComplianceReports hang off notices, and the request-side gate excludes
// confidential requests by query.
// ---------------------------------------------------------------------------

interface Distilled {
  category: string;
  condition: string;
  severity: "LOW" | "MEDIUM" | "HIGH";
  isRecurring: boolean;
  branchScope: string | null; // unit code or null = institution-wide
}

const SEVERITIES = new Set(["LOW", "MEDIUM", "HIGH"]);

async function distill(reportText: string): Promise<Distilled | null> {
  const out = await groqJson<Record<string, unknown>>(
    "You distill ONE verified student hardship report into a reusable institutional-memory fact. " +
      "Generalise: no names, no roll numbers, no raw complaint text — a distilled condition like " +
      '"North-East hostellers cannot get confirmed train tickets under 30 days in monsoon season". ' +
      'Return JSON only: {"category":"Travel|Finance|Exam load|Hostel|Health|Other",' +
      '"condition":"one distilled sentence","severity":"LOW|MEDIUM|HIGH",' +
      '"isRecurring":bool,"branchScope":"unit code or null"}',
    reportText,
    400
  );
  if (!out) return null;
  const category = String(out.category ?? "").trim().slice(0, 40);
  const condition = String(out.condition ?? "").trim().slice(0, 400);
  const severity = String(out.severity ?? "");
  if (!category || !condition || !SEVERITIES.has(severity)) return null; // reject half-parsed
  return {
    category,
    condition,
    severity: severity as Distilled["severity"],
    isRecurring: Boolean(out.isRecurring),
    branchScope:
      typeof out.branchScope === "string" && out.branchScope.trim()
        ? out.branchScope.trim().toUpperCase().slice(0, 12)
        : null,
  };
}

export interface CurationResult {
  scanned: number;
  distilled: number;
  merged: number;
  skipped: number;
  retired: number; // Phase 5 §3.2 — facts marked RESOLVED this run
  degraded: boolean;
}

export async function runCuration(): Promise<CurationResult> {
  // §3.2 — retire first (shared deterministic helper) so a resolved condition
  // can't be re-merged as "current" on this run.
  const retired = await retireResolvedFacts();
  // Which reports already fed a fact?
  const facts = await prisma.hardshipFact.findMany({
    select: { id: true, sourceIds: true, category: true, condition: true },
  });
  const consumed = new Set(facts.flatMap((f) => f.sourceIds));

  // The verifier gate (§3): only Verified / Plausible enter memory.
  const reports = await prisma.complianceReport.findMany({
    where: { verifierStatus: { in: ["VERIFIED", "PLAUSIBLE"] } },
    include: { notice: { select: { title: true } } },
    orderBy: { createdAt: "asc" },
  });
  const pending = reports.filter((r) => !consumed.has(r.id));

  if (!llmAvailable()) {
    return {
      scanned: pending.length,
      distilled: 0,
      merged: 0,
      skipped: pending.length,
      retired,
      degraded: true,
    };
  }

  let distilledCount = 0;
  let merged = 0;
  let skipped = 0;

  for (const r of pending) {
    const d = await distill(
      JSON.stringify({
        notice: r.notice.title,
        reason: r.reason,
        note: r.note,
        verifierReasoning: r.verifierReasoning,
        verdict: r.verifierStatus,
      })
    );
    if (!d) {
      skipped += 1; // parse failure → skip, never store half-parsed (§3)
      continue;
    }

    const branchUnit = d.branchScope
      ? await prisma.unit.findUnique({ where: { code: d.branchScope }, select: { id: true } })
      : null;

    const evidence = [
      r.id,
      ...(r.verifierEvidence
        ? (() => {
            try {
              const arr = JSON.parse(r.verifierEvidence) as { url?: string }[];
              return arr.map((e) => e.url).filter(Boolean) as string[];
            } catch {
              return [];
            }
          })()
        : []),
    ];

    // Merge-or-create: same category + same distilled condition family.
    const existing = facts.find(
      (f) =>
        f.category.toLowerCase() === d.category.toLowerCase() &&
        f.condition.toLowerCase().slice(0, 60) === d.condition.toLowerCase().slice(0, 60)
    );
    if (existing) {
      await prisma.hardshipFact.update({
        where: { id: existing.id },
        data: {
          occurrences: { increment: 1 },
          lastSeenAt: r.createdAt,
          isRecurring: true,
          sourceIds: { push: r.id },
          evidenceLinks: { push: evidence.slice(1) },
        },
      });
      merged += 1;
    } else {
      const fact = await prisma.hardshipFact.create({
        data: {
          sourceType: "COMPLIANCE_REPORT",
          sourceIds: [r.id],
          branchUnitId: branchUnit?.id ?? null,
          category: d.category,
          condition: d.condition,
          severity: d.severity,
          isRecurring: d.isRecurring,
          occurrences: 1,
          firstSeenAt: r.createdAt,
          lastSeenAt: r.createdAt,
          evidenceLinks: evidence.slice(1),
        },
      });
      await storeEmbedding("HardshipFact", fact.id, d.condition);
      facts.push({ id: fact.id, sourceIds: [r.id], category: d.category, condition: d.condition });
      distilledCount += 1;
    }
  }

  return {
    scanned: pending.length,
    distilled: distilledCount,
    merged,
    skipped,
    retired,
    degraded: false,
  };
}

// ---------------------------------------------------------------------------
// Phase 6 §4.3 — consent-gated contribution of a student situation note into
// the hardship ledger. It reuses the SAME anonymising distillation as curation:
// the note is distilled into a generalised, name-free condition before it ever
// becomes a HardshipFact. The note is only ever offered here when the student
// set sharedAsHardship=true (explicit consent); the aggregate/confidentiality
// walls to the Representative are unchanged (a fact is cohort-scoped, never an
// individual). Returns the new HardshipFact id, or null if it couldn't distill.
// ---------------------------------------------------------------------------

export async function contributeSituationAsHardship(note: {
  id: string;
  body: string;
  branchUnitId: string | null;
  semester: number | null;
}): Promise<string | null> {
  if (!llmAvailable()) return null; // never store un-distilled (raw) student text

  const d = await distill(
    JSON.stringify({ situation: note.body, source: "student situation note (consented)" })
  );
  if (!d) return null; // parse failure → store nothing (§3 reject-on-failure)

  // Prefer a distilled branch scope; otherwise fall back to the student's cohort.
  const branchUnit = d.branchScope
    ? await prisma.unit.findUnique({ where: { code: d.branchScope }, select: { id: true } })
    : null;

  const now = new Date();
  const fact = await prisma.hardshipFact.create({
    data: {
      sourceType: "SITUATION_NOTE",
      sourceIds: [note.id],
      branchUnitId: branchUnit?.id ?? note.branchUnitId,
      semester: note.semester,
      category: d.category,
      condition: d.condition, // distilled, anonymised — never the raw paragraph
      severity: d.severity,
      isRecurring: d.isRecurring,
      occurrences: 1,
      firstSeenAt: now,
      lastSeenAt: now,
      evidenceLinks: [],
    },
  });
  await storeEmbedding("HardshipFact", fact.id, d.condition);
  return fact.id;
}

// ---------------------------------------------------------------------------
// §2.3 NoticeOutcome — computed after a notice's deadline passes. The LLM
// writes the 1–2 sentence digest; without it, a deterministic template stands
// in so the feedback loop never stalls.
// ---------------------------------------------------------------------------

export interface OutcomeResult {
  computed: number;
  degraded: boolean;
}

export async function computeOutcomes(): Promise<OutcomeResult> {
  const due = await prisma.notice.findMany({
    where: {
      deadline: { lt: new Date() },
      status: { in: ["ACTIVE", "ARCHIVED"] },
      outcome: null,
    },
    include: {
      targets: { select: { unitId: true } },
      acknowledgments: { select: { unitId: true, readinessStatus: true } },
      complianceReports: {
        select: { verifierStatus: true },
      },
      revisions: { select: { note: true } },
    },
    take: 25,
  });

  let computed = 0;
  const aiUp = llmAvailable();

  for (const n of due) {
    const ready = n.acknowledgments.filter((a) => a.readinessStatus === "READY").length;
    const readiness =
      n.targets.length > 0 ? Math.round((ready / n.targets.length) * 1000) / 10 : null;
    const verified = n.complianceReports.filter((r) =>
      ["VERIFIED", "PLAUSIBLE"].includes(r.verifierStatus)
    ).length;
    const extensions = n.revisions.filter((r) => /extend|extension/i.test(r.note)).length;

    const template =
      `${n.complianceReports.length} can't-comply report(s) (${verified} verified), ` +
      `${extensions} extension(s) granted, ${readiness ?? "?"}% of targeted units ready at deadline.`;

    let summary = template;
    if (aiUp) {
      const out = await groqJson<{ summary?: string }>(
        'Summarise in 1–2 plain sentences what happened with this college notice — facts only. Return JSON {"summary":"..."}',
        JSON.stringify({
          title: n.title,
          deadline: n.deadline,
          stats: template,
        }),
        200
      );
      if (out?.summary && typeof out.summary === "string") {
        summary = out.summary.trim().slice(0, 500) || template;
      }
    }

    const outcome = await prisma.noticeOutcome.create({
      data: {
        noticeId: n.id,
        complianceReportCount: n.complianceReports.length,
        verifiedHardshipCount: verified,
        extensionsGranted: extensions,
        readinessAtDeadline: readiness,
        summary,
      },
    });
    await storeEmbedding("NoticeOutcome", outcome.id, `${n.title}. ${summary}`);
    computed += 1;
  }

  return { computed, degraded: !aiUp };
}
