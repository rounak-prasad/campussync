import { prisma } from "@/lib/prisma";
import { embed, hasVectorSupport, vectorLiteral } from "@/lib/guardian/embeddings";
import { groqJson, llmAvailable } from "@/lib/guardian/llm";
import type { ApplicableRule, AwarenessResult, RelevantRule } from "@/types";

/**
 * Phase 6 §4 — student rule-awareness. Two tiers:
 *   Tier 1 (§4.1) is the deterministic backbone — a structured cohort-binding
 *     query, no AI. It is the canonical "rules that apply to you".
 *   Tier 2 (§4.2) is a situational layer on top — RAG strictly over the Tier-1
 *     set, cite-or-omit, degrading to Tier 1 when the LLM/embedder is offline.
 *
 * Cite-or-omit is enforced in code (like the guardian): a student acting on a
 * hallucinated rule is real harm, so nothing outside the real bound set ships.
 */

const DAY = 86_400_000;
const NEWLY_EFFECTIVE_DAYS = 21;

type Cohort = { branchUnitId: string; currentSemester: number; section: string | null };

async function studentCohort(userId: string): Promise<Cohort | null> {
  const profile = await prisma.studentProfile.findUnique({
    where: { userId },
    select: { branchUnitId: true, currentSemester: true, section: true },
  });
  return profile;
}

/** A binding matches a cohort when every non-null axis equals the student's. */
function bindingMatches(
  b: { branchUnitId: string | null; semester: number | null; section: string | null },
  c: Cohort
): boolean {
  const branchOk = b.branchUnitId === null || b.branchUnitId === c.branchUnitId;
  const semOk = b.semester === null || b.semester === c.currentSemester;
  const sectionOk = b.section === null || b.section === c.section;
  return branchOk && semOk && sectionOk;
}

// ---------------------------------------------------------------------------
// Tier 1 — "rules that apply to you" (deterministic, no AI).
// ---------------------------------------------------------------------------

export async function getApplicableRules(userId: string): Promise<ApplicableRule[]> {
  const cohort = await studentCohort(userId);
  if (!cohort) return [];

  const chunks = await prisma.knowledgeChunk.findMany({
    where: {
      bindsStudents: true,
      isActive: true,
      lifecycle: { in: ["ANNOUNCED", "EFFECTIVE"] },
    },
    orderBy: [{ effectiveFrom: "asc" }, { updatedAt: "desc" }],
    select: {
      id: true, title: true, content: true, sourceRef: true, lifecycle: true, effectiveFrom: true,
      cohortBindings: { select: { branchUnitId: true, semester: true, section: true } },
    },
  });

  const now = Date.now();
  const applicable: ApplicableRule[] = [];
  for (const c of chunks) {
    // No bindings = binds everyone; otherwise at least one binding must match.
    const applies = c.cohortBindings.length === 0 || c.cohortBindings.some((b) => bindingMatches(b, cohort));
    if (!applies) continue;

    const eff = c.effectiveFrom ? c.effectiveFrom.getTime() : null;
    const newlyEffective =
      c.lifecycle === "EFFECTIVE" && eff != null && eff <= now && now - eff <= NEWLY_EFFECTIVE_DAYS * DAY;
    const soonEffective = c.lifecycle === "ANNOUNCED" && eff != null && eff > now;

    applicable.push({
      id: c.id,
      ruleRef: c.sourceRef,
      title: c.title,
      summary: c.content.slice(0, 600),
      lifecycle: c.lifecycle as ApplicableRule["lifecycle"],
      effectiveFrom: c.effectiveFrom ? c.effectiveFrom.toISOString() : null,
      newlyEffective,
      soonEffective,
    });
  }

  // Highlights first: soon-to-bind, then newly-effective, then the rest.
  return applicable.sort((a, b) => {
    const rank = (r: ApplicableRule) => (r.soonEffective ? 0 : r.newlyEffective ? 1 : 2);
    return rank(a) - rank(b);
  });
}

/**
 * Phase 7 §4c — the reverse of getApplicableRules: which students does a rule
 * bind? Used to notify a cohort when a binding rule goes EFFECTIVE. Returns the
 * student User ids. A rule with no bindings binds every student.
 */
export async function studentsBoundByRule(chunkId: string): Promise<string[]> {
  const rule = await prisma.knowledgeChunk.findUnique({
    where: { id: chunkId },
    select: { bindsStudents: true, cohortBindings: { select: { branchUnitId: true, semester: true, section: true } } },
  });
  if (!rule || !rule.bindsStudents) return [];

  if (rule.cohortBindings.length === 0) {
    const all = await prisma.studentProfile.findMany({ select: { userId: true } });
    return all.map((s) => s.userId);
  }

  const matched = new Set<string>();
  for (const b of rule.cohortBindings) {
    const students = await prisma.studentProfile.findMany({
      where: {
        ...(b.branchUnitId ? { branchUnitId: b.branchUnitId } : {}),
        ...(b.semester != null ? { currentSemester: b.semester } : {}),
        ...(b.section ? { section: b.section } : {}),
      },
      select: { userId: true },
    });
    for (const s of students) matched.add(s.userId);
  }
  return [...matched];
}

/**
 * Phase 7 §4c — resolve the student User ids targeted by a public Notice's
 * NoticeCohortTarget rows (empty cohortTargets = all students).
 */
export async function studentsTargetedByNotice(noticeId: string): Promise<string[]> {
  const notice = await prisma.notice.findUnique({
    where: { id: noticeId },
    select: {
      isPublic: true,
      cohortTargets: {
        select: { branchUnitId: true, semester: true, section: true, batchYear: true },
      },
    },
  });
  if (!notice || !notice.isPublic) return [];

  if (notice.cohortTargets.length === 0) {
    const all = await prisma.studentProfile.findMany({ select: { userId: true } });
    return all.map((s) => s.userId);
  }

  const matched = new Set<string>();
  for (const c of notice.cohortTargets) {
    const students = await prisma.studentProfile.findMany({
      where: {
        ...(c.branchUnitId ? { branchUnitId: c.branchUnitId } : {}),
        ...(c.semester != null ? { currentSemester: c.semester } : {}),
        ...(c.section ? { section: c.section } : {}),
        ...(c.batchYear != null ? { batchYear: c.batchYear } : {}),
      },
      select: { userId: true },
    });
    for (const s of students) matched.add(s.userId);
  }
  return [...matched];
}

// ---------------------------------------------------------------------------
// Tier 2 — situational relevance (AI, advisory, scoped to the Tier-1 set).
// ---------------------------------------------------------------------------

export async function getSituationalRules(
  userId: string,
  situation: string
): Promise<AwarenessResult> {
  const bound = await getApplicableRules(userId);
  if (bound.length === 0) return { applicable: [], degraded: false };

  // Degrade to the Tier-1 list when the AI layer is off/unavailable (§4.2).
  if (process.env.ENABLE_AI !== "true" || !llmAvailable()) {
    return { applicable: tier1Fallback(bound), degraded: true };
  }

  // Optionally narrow the candidate set by embedding similarity, but ONLY ever
  // within the bound set — never the whole rulebook (§2.3 cite-or-omit).
  let candidates = bound;
  try {
    if (await hasVectorSupport()) {
      const vec = await embed(situation.slice(0, 2000));
      if (vec) {
        const lit = vectorLiteral(vec);
        const ranked = await prisma.$queryRawUnsafe<{ id: string }[]>(
          `SELECT id FROM "KnowledgeChunk"
           WHERE id = ANY($2)
           ORDER BY CASE WHEN embedding IS NULL THEN 1 ELSE 0 END, embedding <=> $1::vector
           LIMIT 12`,
          lit,
          bound.map((b) => b.id)
        );
        const order = new Map(ranked.map((r, i) => [r.id, i]));
        candidates = [...bound].sort(
          (a, b) => (order.get(a.id) ?? 99) - (order.get(b.id) ?? 99)
        );
      }
    }
  } catch {
    /* similarity unavailable — fall through with the full bound set */
  }

  const validRefs = new Set(candidates.map((c) => c.ruleRef));
  const refToTitle = new Map(candidates.map((c) => [c.ruleRef, c.title]));

  const system =
    "You are CampusSync's student rule-awareness assistant. Given a student's situation and ONLY the " +
    "list of rules that actually bind this student, return the ones situationally relevant, each with a " +
    "plain-language explanation grounded strictly in that rule's text. " +
    "Hard rules: (1) cite or omit — only use ruleRef values from the supplied list, never invent a rule; " +
    "(2) do not paraphrase a rule into existence or overstate it; (3) if none are relevant, return an empty list; " +
    "(4) plain, non-alarming language. " +
    'Return JSON: {"applicable":[{"ruleRef":"...","whyRelevant":"..."}]}';
  const user = JSON.stringify({
    situation: situation.slice(0, 2000),
    boundRules: candidates.map((c) => ({ ruleRef: c.ruleRef, title: c.title, text: c.summary })),
  });

  const out = await groqJson<{ applicable?: unknown[] }>(system, user, 1200);
  if (!out || !Array.isArray(out.applicable)) {
    // LLM offline / unparseable → degrade to Tier 1.
    return { applicable: tier1Fallback(bound), degraded: true };
  }

  const applicable: RelevantRule[] = [];
  const seen = new Set<string>();
  for (const raw of out.applicable as Record<string, unknown>[]) {
    if (!raw || typeof raw !== "object") continue;
    const ruleRef = String(raw.ruleRef ?? "");
    const whyRelevant = String(raw.whyRelevant ?? "").trim().slice(0, 600);
    // Cite-or-omit (§2.3): drop anything not in the real bound set.
    if (!validRefs.has(ruleRef) || !whyRelevant || seen.has(ruleRef)) continue;
    seen.add(ruleRef);
    applicable.push({ ruleRef, title: refToTitle.get(ruleRef) ?? ruleRef, whyRelevant });
  }

  return { applicable, degraded: false };
}

/** Tier-1 fallback shaped as a Tier-2 result (no AI explanation). */
function tier1Fallback(bound: ApplicableRule[]): RelevantRule[] {
  return bound.map((b) => ({
    ruleRef: b.ruleRef,
    title: b.title,
    whyRelevant: "This rule currently binds your cohort. (AI explanation unavailable — showing the rule directly.)",
  }));
}
