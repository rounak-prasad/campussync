import { prisma } from "@/lib/prisma";
import { HARDSHIP_FRESH_SQL, isHardshipFresh } from "@/lib/guardian/freshness";
import type { CohortRef, CohortState } from "@/types";

/**
 * Phase 5 §5.1 — the Cohort-State service. A computed, *current* snapshot of a
 * cohort's condition, derived on demand from existing tables. It is never
 * persisted: the whole point is currency (a cached stale copy would be a lie).
 *
 * Two hard rules are enforced here, not in prompts:
 *   §2.2 Aggregate only — counts and conditions, never names/roll numbers.
 *   §2.3 The confidentiality wall — ICC / anti-ragging data (confidential
 *        requests) never enters cohort state. We exclude isConfidential rows
 *        by query, reusing the Part-3 data-layer filter convention.
 */

const DAY = 86_400_000;
const OPEN_STATUSES = ["SUBMITTED", "IN_PROGRESS", "ON_HOLD"] as const;

/** Resolve a cohort's branch code to its ACADEMIC Unit id (null if unknown). */
async function branchUnitId(branchCode: string): Promise<string | null> {
  const unit = await prisma.unit.findUnique({ where: { code: branchCode }, select: { id: true } });
  return unit?.id ?? null;
}

/**
 * Turn cohort-target / binding rows (which carry branchUnitId) into the
 * branchCode-keyed CohortRefs the Representative speaks in. Deduped. A row with
 * a null branch becomes the institution-wide cohort ("*").
 */
export async function cohortRefsFrom(
  rows: { branchUnitId: string | null; semester: number | null; section: string | null }[]
): Promise<CohortRef[]> {
  const ids = Array.from(new Set(rows.map((r) => r.branchUnitId).filter(Boolean))) as string[];
  const units = ids.length
    ? await prisma.unit.findMany({ where: { id: { in: ids } }, select: { id: true, code: true } })
    : [];
  const codeOf = new Map(units.map((u) => [u.id, u.code]));
  const seen = new Set<string>();
  const refs: CohortRef[] = [];
  for (const r of rows) {
    const branchCode = r.branchUnitId ? codeOf.get(r.branchUnitId) ?? "*" : "*";
    const key = `${branchCode}|${r.semester ?? ""}|${r.section ?? ""}`;
    if (seen.has(key)) continue;
    seen.add(key);
    refs.push({ branchCode, semester: r.semester, section: r.section });
  }
  return refs;
}

function deriveLoadIndex(s: Omit<CohortState, "loadIndex" | "cohort">): CohortState["loadIndex"] {
  let score = 0;
  score += Math.min(s.openRequests, 10) * 0.4; // backlog pressure
  score += s.upcomingDeadlines.length * 1.0; // stacked demands
  score += s.examOrFeeWindows.length * 1.5; // exams/fees weigh heavily
  score += s.freshHardships.filter((h) => h.severity === "HIGH").length * 2.0;
  score += s.freshHardships.filter((h) => h.severity !== "HIGH").length * 0.5;
  score += s.noticeChurn.published7d * 0.5 + s.noticeChurn.cancelled7d * 0.75;
  // Phase 7 §2.5 — ingested operational signal: fee pressure + low attendance.
  if (s.feePressure) score += Math.min(s.feePressure.dueOrOverdue, 10) * 0.3;
  if (s.avgAttendance != null && s.avgAttendance < 75) score += 2.0; // below the usual 75% bar
  if (score >= 7) return "HIGH";
  if (score >= 3) return "MODERATE";
  return "LOW";
}

export async function getCohortState(cohort: CohortRef): Promise<CohortState> {
  const now = new Date();
  const branchId = await branchUnitId(cohort.branchCode);
  const weekAgo = new Date(now.getTime() - 7 * DAY);

  // --- Open requests (aggregate, confidential excluded) --------------------
  const openRequests = await prisma.request.count({
    where: {
      status: { in: [...OPEN_STATUSES] },
      isConfidential: false, // §2.3 confidentiality wall
      requester: {
        studentProfile: {
          ...(branchId ? { branchUnitId: branchId } : {}),
          ...(cohort.semester != null ? { currentSemester: cohort.semester } : {}),
          ...(cohort.section != null ? { section: cohort.section } : {}),
        },
      },
    },
  });

  // --- Upcoming deadlines: notices (future) + rules (approaching effective) ---
  const futureNotices = await prisma.notice.findMany({
    where: {
      status: "ACTIVE",
      deadline: { gte: now },
      OR: [
        { cohortTargets: { none: {} } }, // reaches everyone
        {
          cohortTargets: {
            some: {
              AND: [
                { OR: [{ branchUnitId: null }, ...(branchId ? [{ branchUnitId: branchId }] : [])] },
                { OR: [{ semester: null }, ...(cohort.semester != null ? [{ semester: cohort.semester }] : [])] },
              ],
            },
          },
        },
      ],
    },
    select: { title: true, deadline: true },
    orderBy: { deadline: "asc" },
    take: 10,
  });

  const futureRules = await prisma.knowledgeChunk.findMany({
    where: {
      bindsStudents: true,
      lifecycle: { in: ["ANNOUNCED", "EFFECTIVE"] },
      effectiveFrom: { gte: now },
      OR: [
        { cohortBindings: { none: {} } },
        {
          cohortBindings: {
            some: {
              AND: [
                { OR: [{ branchUnitId: null }, ...(branchId ? [{ branchUnitId: branchId }] : [])] },
                { OR: [{ semester: null }, ...(cohort.semester != null ? [{ semester: cohort.semester }] : [])] },
              ],
            },
          },
        },
      ],
    },
    select: { title: true, effectiveFrom: true },
    orderBy: { effectiveFrom: "asc" },
    take: 10,
  });

  // --- Calendar windows (cohort-scoped) ------------------------------------
  const calendar = await prisma.academicCalendarEntry.findMany({
    where: {
      endDate: { gte: now },
      OR: [
        { branchUnitId: null },
        ...(branchId ? [{ branchUnitId: branchId }] : []),
      ],
      // semester scoping is applied in JS below (calForCohort)
    },
    select: { kind: true, title: true, startDate: true, endDate: true, semester: true },
    orderBy: { startDate: "asc" },
    take: 20,
  });
  const calForCohort = calendar.filter(
    (c) => c.semester == null || cohort.semester == null || c.semester === cohort.semester
  );

  const examOrFeeWindows = calForCohort
    .filter((c) => c.kind === "EXAM" || c.kind === "FEE_WINDOW")
    .map((c) => ({
      kind: c.kind,
      title: c.title,
      start: c.startDate.toISOString(),
      end: c.endDate.toISOString(),
    }));

  const upcomingDeadlines: CohortState["upcomingDeadlines"] = [
    ...futureNotices.map((n) => ({ title: n.title, date: n.deadline!.toISOString(), source: "NOTICE" as const })),
    ...futureRules.map((r) => ({ title: `${r.title} takes effect`, date: r.effectiveFrom!.toISOString(), source: "RULE" as const })),
    ...calForCohort
      .filter((c) => c.startDate >= now && c.kind !== "EXAM" && c.kind !== "FEE_WINDOW")
      .map((c) => ({ title: c.title, date: c.startDate.toISOString(), source: "CALENDAR" as const })),
  ]
    .sort((a, b) => a.date.localeCompare(b.date))
    .slice(0, 12);

  // --- Fresh hardships (§3.2 gate applied) ---------------------------------
  let freshHardships: CohortState["freshHardships"] = [];
  try {
    const rows = await prisma.$queryRawUnsafe<{ condition: string; severity: string }[]>(
      `SELECT condition, severity FROM "HardshipFact"
       WHERE ${HARDSHIP_FRESH_SQL}
         AND ("branchUnitId" IS NULL ${branchId ? `OR "branchUnitId" = $1` : ""})
       ORDER BY "lastSeenAt" DESC
       LIMIT 8`,
      ...(branchId ? [branchId] : [])
    );
    freshHardships = rows;
  } catch {
    // Fallback when raw SQL / pgvector isn't available: gate in JS.
    const candidates = await prisma.hardshipFact.findMany({
      where: {
        status: "ACTIVE",
        OR: [{ branchUnitId: null }, ...(branchId ? [{ branchUnitId: branchId }] : [])],
      },
      orderBy: { lastSeenAt: "desc" },
      take: 32,
      select: {
        condition: true, severity: true, status: true, isRecurring: true,
        lastSeenAt: true, decayDays: true, seasonStart: true, seasonEnd: true, semester: true,
      },
    });
    freshHardships = candidates
      .filter((f) => isHardshipFresh(f))
      .filter((f) => f.semester == null || cohort.semester == null || f.semester === cohort.semester)
      .slice(0, 8)
      .map((f) => ({ condition: f.condition, severity: f.severity }));
  }

  // --- Notice churn (last 7 days, cohort-scoped) ---------------------------
  const churnWhere = {
    OR: [
      { cohortTargets: { none: {} } },
      {
        cohortTargets: {
          some: {
            OR: [{ branchUnitId: null }, ...(branchId ? [{ branchUnitId: branchId }] : [])],
          },
        },
      },
    ],
  };
  const [published7d, cancelled7d] = await Promise.all([
    prisma.notice.count({
      where: { status: { in: ["ACTIVE", "ARCHIVED"] }, createdAt: { gte: weekAgo }, ...churnWhere },
    }),
    prisma.notice.count({
      where: { status: "CANCELLED", updatedAt: { gte: weekAgo }, ...churnWhere },
    }),
  ]);

  // --- Ingested operational signal (Phase 7 §2.5): fees + attendance --------
  // Scoped to the cohort's students; null when nothing has been synced yet.
  const studentWhere = {
    studentProfile: {
      ...(branchId ? { branchUnitId: branchId } : {}),
      ...(cohort.semester != null ? { currentSemester: cohort.semester } : {}),
      ...(cohort.section != null ? { section: cohort.section } : {}),
    },
  };
  const [feeTotal, feeUnpaid, attendance] = await Promise.all([
    prisma.feeRecord.count({ where: { student: { is: studentWhere } } }),
    prisma.feeRecord.count({
      where: { student: { is: studentWhere }, status: { in: ["DUE", "OVERDUE", "PARTIAL"] } },
    }),
    prisma.attendanceSummary.findMany({
      where: { student: { is: studentWhere } },
      select: { percentage: true },
    }),
  ]);
  const feePressure = feeTotal > 0 ? { dueOrOverdue: feeUnpaid } : null;
  const avgAttendance =
    attendance.length > 0
      ? Math.round((attendance.reduce((a, b) => a + b.percentage, 0) / attendance.length) * 10) / 10
      : null;

  const partial = {
    openRequests,
    upcomingDeadlines,
    examOrFeeWindows,
    freshHardships,
    noticeChurn: { published7d, cancelled7d },
    feePressure,
    avgAttendance,
  };

  return { cohort, ...partial, loadIndex: deriveLoadIndex(partial) };
}
