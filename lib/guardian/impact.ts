import { prisma } from "@/lib/prisma";
import { assessFeasibility, type FeasibilityCategory } from "@/lib/feasibility";
import { embed, hasVectorSupport, vectorLiteral } from "@/lib/guardian/embeddings";
import { HARDSHIP_FRESH_SQL, isHardshipFresh } from "@/lib/guardian/freshness";
import { groqJson, llmAvailable } from "@/lib/guardian/llm";
import type {
  Evidence,
  Finding,
  ImpactReport,
  Severity,
} from "@/types";

/**
 * Phase 4 §4 — the pre-publish impact pass, the guardian's one job.
 *
 *  1. DETERMINISTIC findings: calendar conflicts, cohort overload, dependency
 *     gaps (the Part-1 hint, subsumed), feasibility (the pure advisor).
 *  2. RETRIEVE (hybrid): vector similarity + SQL filters over KnowledgeChunks,
 *     cohort-scoped HardshipFacts and NoticeOutcomes; filter-only fallback
 *     when the embedder/pgvector is down.
 *  3. LLM SYNTHESIS (Groq): cite-or-drop enforced in code — a finding whose
 *     evidence refs aren't in the supplied context is discarded (§1.1).
 *  4. DETERMINISTIC BACKSTOP: every isHardRule chunk is re-checked by the
 *     rule engine below; violations force HIGH findings regardless of the LLM.
 *  5. VERDICT = f(max severity).
 */

export interface DraftInput {
  title: string;
  content: string;
  deadline: string | null; // ISO
  unitIds: string[];
  cohorts: {
    branchUnitId: string | null;
    semester: number | null;
    section: string | null;
    batchYear: number | null;
  }[];
  extraDates?: { label: string; start: string; end?: string | null }[];
  excludeNoticeId?: string; // when editing: the draft's own prior version (§3.1)
}

const DAY = 86_400_000;
const SEV_ORDER: Severity[] = ["INFO", "LOW", "MEDIUM", "HIGH"];

function maxSeverity(findings: Finding[]): Severity | null {
  let max: Severity | null = null;
  for (const f of findings) {
    if (!max || SEV_ORDER.indexOf(f.severity) > SEV_ORDER.indexOf(max)) {
      max = f.severity;
    }
  }
  return max;
}

function verdictOf(findings: Finding[]): ImpactReport["verdict"] {
  const max = maxSeverity(findings);
  if (!max) return "CLEAR";
  if (max === "HIGH") return "BLOCK_RECOMMENDED";
  if (max === "MEDIUM") return "WARNING";
  return "ADVISORY";
}

/** Does a calendar entry / fact cohort-scope overlap the draft's audience? */
function cohortOverlaps(
  draft: DraftInput,
  scope: { branchUnitId: string | null; semester: number | null }
): boolean {
  if (draft.cohorts.length === 0) return true; // draft reaches everyone
  return draft.cohorts.some((c) => {
    const branchOk =
      !scope.branchUnitId || !c.branchUnitId || scope.branchUnitId === c.branchUnitId;
    const semOk = !scope.semester || !c.semester || scope.semester === c.semester;
    return branchOk && semOk;
  });
}

// ---------------------------------------------------------------------------
// §4.1 Deterministic findings
// ---------------------------------------------------------------------------

async function calendarFindings(draft: DraftInput): Promise<Finding[]> {
  const dates: { label: string; start: Date; end: Date }[] = [];
  if (draft.deadline) {
    const d = new Date(draft.deadline);
    if (!Number.isNaN(d.getTime())) dates.push({ label: "Deadline", start: d, end: d });
  }
  for (const e of draft.extraDates ?? []) {
    const s = new Date(e.start);
    if (Number.isNaN(s.getTime())) continue;
    const en = e.end ? new Date(e.end) : s;
    dates.push({ label: e.label || "Date", start: s, end: Number.isNaN(en.getTime()) ? s : en });
  }
  if (dates.length === 0) return [];

  const min = new Date(Math.min(...dates.map((d) => d.start.getTime())) - DAY);
  const max = new Date(Math.max(...dates.map((d) => d.end.getTime())) + DAY);
  const entries = await prisma.academicCalendarEntry.findMany({
    where: { startDate: { lte: max }, endDate: { gte: min } },
  });

  const findings: Finding[] = [];
  for (const entry of entries) {
    if (!cohortOverlaps(draft, entry)) continue;
    const hit = dates.find(
      (d) => d.start <= entry.endDate && d.end >= entry.startDate
    );
    if (!hit) continue;
    findings.push({
      type: "DATE_CONFLICT",
      severity: entry.kind === "EXAM" ? "HIGH" : "MEDIUM",
      message: `${hit.label} falls inside “${entry.title}” (${entry.kind.toLowerCase().replace("_", " ")}, ${entry.startDate.toISOString().slice(0, 10)} → ${entry.endDate.toISOString().slice(0, 10)})${entry.kind === "EXAM" ? " — students will be sitting exams." : "."}`,
      evidence: [
        {
          kind: "CALENDAR",
          ref: entry.id,
          snippet: `${entry.title} · ${entry.kind} · ${entry.startDate.toISOString().slice(0, 10)}–${entry.endDate.toISOString().slice(0, 10)}`,
        },
      ],
      suggestedFix: `Move the ${hit.label.toLowerCase()} outside ${entry.startDate.toISOString().slice(0, 10)}–${entry.endDate.toISOString().slice(0, 10)}.`,
    });
  }
  return findings;
}

async function cohortOverloadFindings(draft: DraftInput): Promise<Finding[]> {
  if (!draft.deadline) return [];
  const d = new Date(draft.deadline);
  if (Number.isNaN(d.getTime())) return [];

  // §3.1 — a passed deadline is not a live competing demand, so require
  // deadline >= now() (the window's lower bound never reaches into the past).
  const now = new Date();
  const others = await prisma.notice.findMany({
    where: {
      status: "ACTIVE",
      ...(draft.excludeNoticeId ? { id: { not: draft.excludeNoticeId } } : {}),
      deadline: {
        gte: new Date(Math.max(d.getTime() - 3 * DAY, now.getTime())),
        lte: new Date(d.getTime() + 3 * DAY),
      },
    },
    select: {
      id: true,
      title: true,
      deadline: true,
      cohortTargets: {
        select: { branchUnitId: true, semester: true },
      },
    },
  });

  const clashing = others.filter((n) => {
    if (n.cohortTargets.length === 0 || draft.cohorts.length === 0) return true;
    return n.cohortTargets.some((c) => cohortOverlaps(draft, c));
  });
  if (clashing.length === 0) return [];

  return [
    {
      type: "COHORT_OVERLOAD",
      severity: clashing.length >= 2 ? "MEDIUM" : "LOW",
      message: `${clashing.length} other active deadline${clashing.length === 1 ? "" : "s"} land${clashing.length === 1 ? "s" : ""} within ±3 days for the same students: ${clashing.map((n) => `“${n.title}”`).join(", ")}.`,
      evidence: clashing.map((n) => ({
        kind: "NOTICE" as const,
        ref: n.id,
        snippet: `${n.title} · due ${n.deadline?.toISOString().slice(0, 10) ?? "—"}`,
      })),
      suggestedFix: "Stagger the deadline by a few days to avoid stacking demands on one cohort.",
    },
  ];
}

async function dependencyFindings(draft: DraftInput): Promise<Finding[]> {
  if (draft.unitIds.length === 0) return [];
  const edges = await prisma.unitDependency.findMany({
    where: { type: "PREREQUISITE", dependentId: { in: draft.unitIds } },
    include: {
      dependent: { select: { name: true, code: true } },
      prerequisite: { select: { id: true, name: true, code: true } },
    },
  });
  const targeted = new Set(draft.unitIds);
  const missing = edges.filter((e) => !targeted.has(e.prerequisiteId));
  if (missing.length === 0) return [];
  return [
    {
      type: "DEPENDENCY_GAP",
      severity: "MEDIUM",
      message: `Coordination gap: ${missing
        .map((e) => `${e.dependent.code} depends on ${e.prerequisite.code} (not targeted)`)
        .join("; ")}.`,
      evidence: missing.map((e) => ({
        kind: "DEPENDENCY" as const,
        ref: e.id,
        snippet: `${e.dependent.code} → ${e.prerequisite.code}${e.note ? `: ${e.note}` : ""}`,
      })),
      suggestedFix: "Add the prerequisite unit(s) as targets so they can declare readiness first.",
    },
  ];
}

function inferFeasibilityCategory(text: string): FeasibilityCategory {
  const t = text.toLowerCase();
  if (/report to campus|return to campus|reopen|hostel.*(vacate|report)|joining/.test(t))
    return "CAMPUS_RETURN";
  if (/travel|journey|ticket|train|flight/.test(t)) return "TRAVEL";
  if (/in person|submit.*(office|counter)|collect|appear|visit/.test(t)) return "IN_PERSON";
  return "GENERAL";
}

function feasibilityFindings(draft: DraftInput): Finding[] {
  if (!draft.deadline) return [];
  const category = inferFeasibilityCategory(`${draft.title}\n${draft.content}`);
  const a = assessFeasibility({ category, actionDateISO: draft.deadline });
  if (!a.flagged) return [];
  return [
    {
      type: "FEASIBILITY",
      severity: a.severity === "critical" ? "HIGH" : "MEDIUM",
      message: a.message,
      evidence: [
        {
          kind: "RULE",
          ref: `feasibility:${category}`,
          snippet: `Lead-time guidance: ~${a.recommendedLeadDays} days for ${category.toLowerCase().replace("_", " ")} actions; this draft allows ${a.leadDays ?? "?"}.`,
        },
      ],
      suggestedFix: a.recommendedDateISO
        ? `Move the deadline to ${a.recommendedDateISO} or later.`
        : undefined,
    },
  ];
}

// ---------------------------------------------------------------------------
// §4.4 Deterministic hard-rule backstop. Hard rules may carry machine-checkable
// directives inside their content (documented convention, seeded examples):
//   CHECK: min_lead_days=15 match=fee        — deadline must be ≥N days out
//   CHECK: no_deadline_in_calendar kind=EXAM — deadline must avoid these windows
// Chunks without directives are still force-included in retrieval, so
// similarity can never drop a hard constraint (§1.3).
// ---------------------------------------------------------------------------

interface HardChunk {
  id: string;
  title: string;
  content: string;
  sourceRef: string;
}

export async function hardRuleBackstop(
  draft: DraftInput,
  hardChunks: HardChunk[]
): Promise<Finding[]> {
  const findings: Finding[] = [];
  const deadline = draft.deadline ? new Date(draft.deadline) : null;
  const text = `${draft.title}\n${draft.content}`.toLowerCase();

  for (const chunk of hardChunks) {
    for (const line of chunk.content.split("\n")) {
      const m = /^\s*CHECK:\s*(.+)$/.exec(line);
      if (!m) continue;
      const directive = m[1].trim();

      // min_lead_days=N [match=word]
      const lead = /min_lead_days=(\d+)(?:\s+match=(\S+))?/.exec(directive);
      if (lead && deadline && !Number.isNaN(deadline.getTime())) {
        const minDays = Number(lead[1]);
        const match = lead[2]?.toLowerCase();
        const applies = !match || text.includes(match);
        const leadDays = Math.floor((deadline.getTime() - Date.now()) / DAY);
        if (applies && leadDays < minDays) {
          findings.push({
            type: "RULE_VIOLATION",
            severity: "HIGH",
            message: `Hard rule ${chunk.sourceRef}: requires at least ${minDays} days' notice${match ? ` for ${match}-related deadlines` : ""}; this draft allows ${leadDays}.`,
            evidence: [
              { kind: "RULE", ref: chunk.sourceRef, snippet: chunk.title },
            ],
            suggestedFix: `Set the deadline at least ${minDays} days out.`,
          });
        }
      }

      // no_deadline_in_calendar kind=KIND
      const cal = /no_deadline_in_calendar\s+kind=(\S+)/.exec(directive);
      if (cal && deadline && !Number.isNaN(deadline.getTime())) {
        const kind = cal[1].toUpperCase();
        const windows = await prisma.academicCalendarEntry.findMany({
          where: { kind, startDate: { lte: deadline }, endDate: { gte: deadline } },
        });
        const hit = windows.find((w) => cohortOverlaps(draft, w));
        if (hit) {
          findings.push({
            type: "RULE_VIOLATION",
            severity: "HIGH",
            message: `Hard rule ${chunk.sourceRef}: deadlines must not fall inside ${kind.toLowerCase().replace("_", " ")} windows — this one lands in “${hit.title}”.`,
            evidence: [
              { kind: "RULE", ref: chunk.sourceRef, snippet: chunk.title },
              {
                kind: "CALENDAR",
                ref: hit.id,
                snippet: `${hit.title} · ${hit.startDate.toISOString().slice(0, 10)}–${hit.endDate.toISOString().slice(0, 10)}`,
              },
            ],
            suggestedFix: "Move the deadline outside the window.",
          });
        }
      }
    }
  }
  return findings;
}

// ---------------------------------------------------------------------------
// §4.2 Hybrid retrieval — vector distance AND SQL filters in one query;
// filter-only (recency) fallback when no embedding is available.
// ---------------------------------------------------------------------------

export interface RetrievedContext {
  chunks: { id: string; source: string; title: string; content: string; sourceRef: string; isHardRule: boolean }[];
  facts: { id: string; category: string; condition: string; severity: string; occurrences: number; branchUnitId: string | null; semester: number | null }[];
  outcomes: { id: string; noticeId: string; title: string; summary: string }[];
}

export async function retrieveContext(draft: DraftInput): Promise<RetrievedContext> {
  const queryText = `${draft.title}\n${draft.content}`.slice(0, 2000);
  const vec = (await hasVectorSupport()) ? await embed(queryText) : null;
  const lit = vec ? vectorLiteral(vec) : null;

  // KnowledgeChunks: top-k by similarity (or recency), in force, active —
  // PLUS every hard rule, which bypasses similarity entirely (§1.3).
  const chunks = lit
    ? await prisma.$queryRawUnsafe<RetrievedContext["chunks"]>(
        `SELECT id, source, title, content, "sourceRef", "isHardRule"
         FROM "KnowledgeChunk"
         WHERE "isActive" = true
           AND ("effectiveTo" IS NULL OR "effectiveTo" > now())
         ORDER BY CASE WHEN embedding IS NULL THEN 1 ELSE 0 END,
                  embedding <=> $1::vector
         LIMIT 8`,
        lit
      )
    : await prisma.knowledgeChunk.findMany({
        where: { isActive: true, OR: [{ effectiveTo: null }, { effectiveTo: { gt: new Date() } }] },
        orderBy: { createdAt: "desc" },
        take: 8,
        select: { id: true, source: true, title: true, content: true, sourceRef: true, isHardRule: true },
      });

  const hardRules = await prisma.knowledgeChunk.findMany({
    where: { isActive: true, isHardRule: true, OR: [{ effectiveTo: null }, { effectiveTo: { gt: new Date() } }] },
    select: { id: true, source: true, title: true, content: true, sourceRef: true, isHardRule: true },
  });
  const seen = new Set(chunks.map((c) => c.id));
  for (const h of hardRules) if (!seen.has(h.id)) chunks.push(h);

  // HardshipFacts: ACTIVE, cohort-scoped via SQL filter (+ vector order).
  const branchIds = draft.cohorts.map((c) => c.branchUnitId).filter(Boolean) as string[];
  const semesters = draft.cohorts.map((c) => c.semester).filter(Boolean) as number[];
  // §3.2 freshness gate: ACTIVE + (recurring OR not yet decayed) + in-season.
  const facts = lit
    ? await prisma.$queryRawUnsafe<RetrievedContext["facts"]>(
        `SELECT id, category, condition, severity, occurrences, "branchUnitId", semester
         FROM "HardshipFact"
         WHERE ${HARDSHIP_FRESH_SQL}
           AND ("branchUnitId" IS NULL ${branchIds.length ? `OR "branchUnitId" = ANY($2)` : ""})
         ORDER BY CASE WHEN embedding IS NULL THEN 1 ELSE 0 END,
                  embedding <=> $1::vector
         LIMIT 6`,
        ...(branchIds.length ? [lit, branchIds] : [lit])
      )
    : (
        await prisma.hardshipFact.findMany({
          where: {
            status: "ACTIVE",
            OR: [{ branchUnitId: null }, ...(branchIds.length ? [{ branchUnitId: { in: branchIds } }] : [])],
          },
          orderBy: { lastSeenAt: "desc" },
          take: 24, // over-fetch; the JS freshness gate trims to the live ones
          select: {
            id: true, category: true, condition: true, severity: true, occurrences: true,
            branchUnitId: true, semester: true, status: true,
            isRecurring: true, lastSeenAt: true, decayDays: true, seasonStart: true, seasonEnd: true,
          },
        })
      )
        .filter((f) => isHardshipFresh(f))
        .slice(0, 6)
        .map((f) => ({
          id: f.id, category: f.category, condition: f.condition, severity: f.severity,
          occurrences: f.occurrences, branchUnitId: f.branchUnitId, semester: f.semester,
        }));
  const scopedFacts = facts.filter(
    (f) => !f.semester || semesters.length === 0 || semesters.includes(f.semester)
  );

  // NoticeOutcomes: similar past notices (or most recent).
  const rawOutcomes = lit
    ? await prisma.$queryRawUnsafe<{ id: string; noticeId: string; summary: string }[]>(
        `SELECT id, "noticeId", summary
         FROM "NoticeOutcome"
         ORDER BY CASE WHEN embedding IS NULL THEN 1 ELSE 0 END,
                  embedding <=> $1::vector
         LIMIT 4`,
        lit
      )
    : await prisma.noticeOutcome.findMany({
        orderBy: { computedAt: "desc" },
        take: 4,
        select: { id: true, noticeId: true, summary: true },
      });
  const titles = await prisma.notice.findMany({
    where: { id: { in: rawOutcomes.map((o) => o.noticeId) } },
    select: { id: true, title: true, status: true },
  });
  // §3.1 — a cancelled notice is labelled cancelled in any evidence snippet,
  // so it is never cited as if it actually happened.
  const titleOf = new Map(
    titles.map((t) => [t.id, t.status === "CANCELLED" ? `${t.title} (CANCELLED — did not take effect)` : t.title])
  );
  const outcomes = rawOutcomes.map((o) => ({
    ...o,
    title: titleOf.get(o.noticeId) ?? "Past notice",
  }));

  return { chunks, facts: scopedFacts, outcomes };
}

// ---------------------------------------------------------------------------
// §4.3 LLM synthesis — cite-or-drop enforced in code.
// ---------------------------------------------------------------------------

const FINDING_TYPES = new Set([
  "DATE_CONFLICT", "COHORT_OVERLOAD", "DEPENDENCY_GAP", "FEASIBILITY",
  "RULE_VIOLATION", "CONTRADICTS_DECISION", "IGNORES_HARDSHIP",
]);
const SEVERITIES = new Set(["INFO", "LOW", "MEDIUM", "HIGH"]);

async function synthesize(
  draft: DraftInput,
  deterministic: Finding[],
  ctx: RetrievedContext
): Promise<Finding[] | null> {
  if (!llmAvailable()) return null;

  const validRefs = new Map<string, Evidence["kind"]>();
  for (const c of ctx.chunks) validRefs.set(c.sourceRef, "RULE");
  for (const f of ctx.facts) validRefs.set(f.id, "HARDSHIP");
  for (const o of ctx.outcomes) validRefs.set(o.noticeId, "NOTICE");

  const system =
    "You are the CampusSync guardian: a pre-publish conscience for college notices. " +
    "Given a draft notice, deterministic findings already computed, and retrieved institutional context " +
    "(rules, verified hardship facts, past-notice outcomes), identify ADDITIONAL findings only. " +
    "Rules: (1) cite or stay silent — every finding must reference at least one provided ref id verbatim; " +
    "(2) high precision over recall — if the draft is clean, return an empty list; " +
    "(3) types allowed: RULE_VIOLATION, CONTRADICTS_DECISION, IGNORES_HARDSHIP, COHORT_OVERLOAD, FEASIBILITY; " +
    "(4) severities: INFO, LOW, MEDIUM, HIGH. " +
    'Return JSON: {"findings":[{"type":"...","severity":"...","message":"...","refs":["..."],"suggestedFix":"..."}]}';

  const user = JSON.stringify({
    draft: {
      title: draft.title,
      content: draft.content.slice(0, 4000),
      deadline: draft.deadline,
      cohorts: draft.cohorts,
    },
    deterministicFindings: deterministic.map((f) => ({ type: f.type, severity: f.severity, message: f.message })),
    context: {
      rules: ctx.chunks.map((c) => ({ ref: c.sourceRef, title: c.title, text: c.content.slice(0, 700) })),
      hardships: ctx.facts.map((f) => ({ ref: f.id, category: f.category, condition: f.condition, severity: f.severity, occurrences: f.occurrences })),
      pastOutcomes: ctx.outcomes.map((o) => ({ ref: o.noticeId, title: o.title, summary: o.summary })),
    },
  });

  const out = await groqJson<{ findings?: unknown[] }>(system, user, 1600);
  if (!out || !Array.isArray(out.findings)) return out ? [] : null;

  const findings: Finding[] = [];
  for (const raw of out.findings as Record<string, unknown>[]) {
    if (!raw || typeof raw !== "object") continue;
    const type = String(raw.type ?? "");
    const severity = String(raw.severity ?? "");
    const message = String(raw.message ?? "").slice(0, 600);
    const refs = Array.isArray(raw.refs) ? raw.refs.map(String) : [];
    if (!FINDING_TYPES.has(type) || !SEVERITIES.has(severity) || !message) continue;
    // Cite-or-drop (§1.1): keep only refs that exist in the supplied context.
    const evidence: Evidence[] = [];
    for (const ref of refs) {
      const kind = validRefs.get(ref);
      if (!kind) continue;
      const snippet =
        kind === "RULE"
          ? ctx.chunks.find((c) => c.sourceRef === ref)?.title ?? ref
          : kind === "HARDSHIP"
            ? ctx.facts.find((f) => f.id === ref)?.condition ?? ref
            : ctx.outcomes.find((o) => o.noticeId === ref)?.summary ?? ref;
      evidence.push({ kind, ref, snippet: snippet.slice(0, 200) });
    }
    if (evidence.length === 0) continue; // no citation → no warning
    findings.push({
      type: type as Finding["type"],
      severity: severity as Severity,
      message,
      evidence,
      suggestedFix:
        typeof raw.suggestedFix === "string" && raw.suggestedFix.trim()
          ? raw.suggestedFix.trim().slice(0, 300)
          : undefined,
    });
  }
  return findings;
}

// ---------------------------------------------------------------------------
// The pass itself.
// ---------------------------------------------------------------------------

export async function runImpactPass(draft: DraftInput): Promise<ImpactReport> {
  // 1. Deterministic findings (always run — the dialog works without AI).
  const [calendar, overload, dependency] = await Promise.all([
    calendarFindings(draft),
    cohortOverloadFindings(draft),
    dependencyFindings(draft),
  ]);
  const deterministic: Finding[] = [
    ...calendar,
    ...overload,
    ...dependency,
    ...feasibilityFindings(draft),
  ];

  let findings = [...deterministic];
  let degraded = true;

  if (process.env.ENABLE_AI === "true") {
    // 2. Retrieve (hybrid; degrades to filter-only inside).
    const ctx = await retrieveContext(draft);

    // 4. Deterministic backstop on every hard rule — independent of the LLM.
    const backstop = await hardRuleBackstop(
      draft,
      ctx.chunks.filter((c) => c.isHardRule)
    );
    // Dedupe identical rule violations.
    const have = new Set(findings.map((f) => `${f.type}:${f.evidence[0]?.ref}`));
    for (const f of backstop) {
      const key = `${f.type}:${f.evidence[0]?.ref}`;
      if (!have.has(key)) {
        findings.push(f);
        have.add(key);
      }
    }

    // 3. LLM synthesis (null = LLM offline → degraded stays true).
    const synthesized = await synthesize(draft, findings, ctx);
    if (synthesized !== null) {
      degraded = false;
      for (const f of synthesized) {
        const key = `${f.type}:${f.evidence[0]?.ref}`;
        if (!have.has(key)) {
          findings.push(f);
          have.add(key);
        }
      }
    }
  }

  // Rank by severity, descending (§1.2).
  findings = findings.sort(
    (a, b) => SEV_ORDER.indexOf(b.severity) - SEV_ORDER.indexOf(a.severity)
  );

  return {
    verdict: verdictOf(findings),
    findings,
    degraded,
    checkedAt: new Date().toISOString(),
  };
}
