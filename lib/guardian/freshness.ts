import { prisma } from "@/lib/prisma";

/**
 * Phase 5 §3 — the state-awareness clock, freshness side. One place owns what
 * "current" means so retrieval (lib/guardian/impact.ts), the Representative
 * (lib/representative/*) and the retirement sweep can't drift apart.
 *
 * The §3.2 retrieval gate, in words:
 *   status = 'ACTIVE'
 *   AND (isRecurring OR lastSeenAt > now() - decayDays)
 *   AND (no seasonal window, OR the current month falls inside it).
 */

const DAY = 86_400_000;

/** Is `month` (1–12) inside [start, end], wrap-around aware (e.g. Nov→Feb)? */
function monthInSeason(month: number, start: number, end: number): boolean {
  return start <= end
    ? month >= start && month <= end
    : month >= start || month <= end; // window crosses the year boundary
}

/** The JS predicate — used by the filter-only fallback and the sweep. */
export function isHardshipFresh(
  f: {
    status: string;
    isRecurring: boolean;
    lastSeenAt: Date;
    decayDays: number;
    seasonStart: number | null;
    seasonEnd: number | null;
  },
  now: Date = new Date()
): boolean {
  if (f.status !== "ACTIVE") return false;
  const decayed = !f.isRecurring && f.lastSeenAt.getTime() <= now.getTime() - f.decayDays * DAY;
  if (decayed) return false;
  if (f.seasonStart != null && f.seasonEnd != null) {
    if (!monthInSeason(now.getMonth() + 1, f.seasonStart, f.seasonEnd)) return false;
  }
  return true;
}

/**
 * The SQL fragment for the §3.2 gate, to be AND-ed into a WHERE clause on a
 * `HardshipFact` row (no leading AND/WHERE). Pure literals — safe to inline.
 */
export const HARDSHIP_FRESH_SQL = `
  status = 'ACTIVE'
  AND ("isRecurring" = true OR "lastSeenAt" > now() - ("decayDays" * interval '1 day'))
  AND (
    "seasonStart" IS NULL OR "seasonEnd" IS NULL
    OR CASE WHEN "seasonStart" <= "seasonEnd"
         THEN EXTRACT(MONTH FROM now()) BETWEEN "seasonStart" AND "seasonEnd"
         ELSE EXTRACT(MONTH FROM now()) >= "seasonStart" OR EXTRACT(MONTH FROM now()) <= "seasonEnd"
       END
  )
`.trim();

// ---------------------------------------------------------------------------
// §3.2 retirement sweep + §3.1 notice expiry. Same cron family as the SLA
// sweep: deterministic, idempotent, no AI.
// ---------------------------------------------------------------------------

export interface FreshnessSweepResult {
  noticesArchived: number;
  hardshipsResolved: number;
  hardshipsDormant: number;
}

/**
 * §3.2 — mark RESOLVED any ACTIVE, non-recurring fact whose every distilled
 * source has been resolved. A recurring fact is a standing condition and is
 * left alone; a one-off whose sources are all closed is no longer current and
 * must not be cited. Deterministic (no AI) — reused by runCuration too.
 */
export async function retireResolvedFacts(): Promise<number> {
  const candidates = await prisma.hardshipFact.findMany({
    where: { status: "ACTIVE", isRecurring: false },
    select: { id: true, sourceType: true, sourceIds: true },
  });
  if (candidates.length === 0) return 0;

  // Only COMPLIANCE_REPORT-sourced facts have a resolvable source readable here;
  // a report counts as resolved once its adminStatus leaves "OPEN".
  const reportIds = candidates
    .filter((f) => f.sourceType === "COMPLIANCE_REPORT")
    .flatMap((f) => f.sourceIds);
  if (reportIds.length === 0) return 0;
  const reports = await prisma.complianceReport.findMany({
    where: { id: { in: reportIds } },
    select: { id: true, adminStatus: true },
  });
  const openReports = new Set(reports.filter((r) => r.adminStatus === "OPEN").map((r) => r.id));

  let retired = 0;
  const now = new Date();
  for (const f of candidates) {
    if (f.sourceType !== "COMPLIANCE_REPORT" || f.sourceIds.length === 0) continue;
    if (!f.sourceIds.every((id) => !openReports.has(id))) continue;
    await prisma.hardshipFact.update({
      where: { id: f.id },
      data: { status: "RESOLVED", resolvedAt: now },
    });
    retired += 1;
  }
  return retired;
}

export async function runFreshnessSweep(): Promise<FreshnessSweepResult> {
  const now = new Date();

  // §3.2 — retire facts whose underlying issues are resolved (deterministic).
  const hardshipsResolved = await retireResolvedFacts();

  // §3.1 Notice expiry: ACTIVE → ARCHIVED for any notice whose deadline has
  // passed and which carries no pending required action. "Pending required
  // action" = a targeted unit that has not yet declared READY.
  const expired = await prisma.notice.findMany({
    where: { status: "ACTIVE", deadline: { lt: now } },
    select: {
      id: true,
      targets: { select: { unitId: true } },
      acknowledgments: { select: { unitId: true, readinessStatus: true } },
    },
  });
  let noticesArchived = 0;
  for (const n of expired) {
    const readyUnits = new Set(
      n.acknowledgments.filter((a) => a.readinessStatus === "READY").map((a) => a.unitId)
    );
    const pending = n.targets.some((t) => !readyUnits.has(t.unitId));
    if (pending) continue; // a live required action keeps it ACTIVE
    await prisma.notice.update({ where: { id: n.id }, data: { status: "ARCHIVED" } });
    noticesArchived += 1;
  }

  // §3.2 Hardship retirement: non-recurring ACTIVE facts past their decay
  // window go DORMANT. (RESOLVED is set by runCuration / an admin — see below.)
  const active = await prisma.hardshipFact.findMany({
    where: { status: "ACTIVE", isRecurring: false },
    select: { id: true, lastSeenAt: true, decayDays: true },
  });
  let hardshipsDormant = 0;
  for (const f of active) {
    if (f.lastSeenAt.getTime() <= now.getTime() - f.decayDays * DAY) {
      await prisma.hardshipFact.update({ where: { id: f.id }, data: { status: "DORMANT" } });
      hardshipsDormant += 1;
    }
  }

  return { noticesArchived, hardshipsResolved, hardshipsDormant };
}
