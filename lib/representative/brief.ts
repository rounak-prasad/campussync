import { groqJson, llmAvailable } from "@/lib/guardian/llm";
import { getCohortState } from "@/lib/representative/cohort-state";
import type { CohortRef, CohortState, DecisionContext, Finding, StudentBrief } from "@/types";

/**
 * Phase 5 §5.2/§5.3 — the Representative. A standing advocate that holds a
 * current read of each cohort and is *consulted* (not "delivers a speech")
 * before any student-affecting decision.
 *
 * Principles, enforced here as code (§2):
 *   1. Amplify verified signal; never synthesize a voice — the brief's findings
 *      are the verified, already-cited findings handed in by the calling
 *      decision (guardian impact / promulgation check). The Representative does
 *      not invent new positions.
 *   4. Speak proportionally — LOW load and no findings ⇒ empty/minimal brief.
 *   5. Brief, don't argue — the summary is neutral, observed-data-only.
 *   6. Cite or omit — the LLM summary is built ONLY from the supplied state +
 *      findings; if the LLM is offline we fall back to a deterministic summary.
 */

function labelCohort(c: CohortRef): string {
  const parts = [c.branchCode === "*" ? "all branches" : c.branchCode];
  if (c.semester != null) parts.push(`sem ${c.semester}`);
  if (c.section != null) parts.push(`sec ${c.section}`);
  return parts.join(" · ");
}

/** A neutral, data-only summary when the LLM is unavailable (degrade gracefully). */
function deterministicSummary(state: CohortState, findings: Finding[]): string {
  if (state.loadIndex === "LOW" && findings.length === 0) return ""; // stay quiet
  const bits: string[] = [];
  bits.push(`${labelCohort(state.cohort)}: load ${state.loadIndex.toLowerCase()}`);
  if (state.openRequests > 0) bits.push(`${state.openRequests} open request(s)`);
  if (state.upcomingDeadlines.length > 0) bits.push(`${state.upcomingDeadlines.length} upcoming deadline(s)`);
  if (state.examOrFeeWindows.length > 0) bits.push(`${state.examOrFeeWindows.length} exam/fee window(s)`);
  if (state.freshHardships.length > 0) bits.push(`${state.freshHardships.length} current hardship(s) on record`);
  if (state.feePressure && state.feePressure.dueOrOverdue > 0)
    bits.push(`${state.feePressure.dueOrOverdue} student(s) with fees due/overdue`);
  if (state.avgAttendance != null && state.avgAttendance < 75)
    bits.push(`attendance averaging ${state.avgAttendance}%`);
  const churn = state.noticeChurn.published7d + state.noticeChurn.cancelled7d;
  if (churn > 0) bits.push(`${state.noticeChurn.published7d} published / ${state.noticeChurn.cancelled7d} cancelled in 7d`);
  if (findings.length > 0) bits.push(`${findings.length} finding(s) flagged`);
  return bits.join("; ") + ".";
}

async function llmSummary(state: CohortState, findings: Finding[]): Promise<string | null> {
  if (!llmAvailable()) return null;
  const system =
    "You are the CampusSync Representative: a neutral standing advocate for a student cohort. " +
    "Given ONLY the supplied cohort state (aggregate counts) and already-verified findings, write a " +
    "short, neutral, observed-data-only briefing for the official about to make a decision. " +
    "Rules: (1) use only the supplied numbers and findings — invent nothing, cite no figure not present; " +
    "(2) no persuasion, no advocacy framing, no recommendation to act or not act — just describe the load; " +
    "(3) no names or individuals (the data is aggregate); " +
    "(4) if the state is light and there are no findings, return an empty summary. " +
    'Return JSON: {"summary":"...one or two plain sentences, or empty..."}';
  const user = JSON.stringify({
    cohort: state.cohort,
    state: {
      openRequests: state.openRequests,
      upcomingDeadlines: state.upcomingDeadlines.length,
      examOrFeeWindows: state.examOrFeeWindows,
      freshHardships: state.freshHardships,
      noticeChurn: state.noticeChurn,
      feePressure: state.feePressure,
      avgAttendance: state.avgAttendance,
      loadIndex: state.loadIndex,
    },
    findings: findings.map((f) => ({ type: f.type, severity: f.severity, message: f.message })),
  });
  const out = await groqJson<{ summary?: string }>(system, user, 300);
  if (!out) return null;
  return typeof out.summary === "string" ? out.summary.trim().slice(0, 600) : "";
}

/**
 * The single entry point (§5.3). Called from each student-affecting decision
 * hook, surfacing the brief before the confirm step. Builds the current state
 * for the affected cohort(s); for a multi-cohort decision the brief speaks for
 * the most-loaded cohort (the one most at risk), while the summary may mention
 * the others.
 */
export async function consultRepresentative(ctx: DecisionContext): Promise<StudentBrief> {
  const cohorts: CohortRef[] =
    ctx.cohorts.length > 0 ? ctx.cohorts : [{ branchCode: "*", semester: null, section: null }];

  const states = await Promise.all(cohorts.map((c) => getCohortState(c)));

  // Pick the most-loaded cohort as the brief's subject (§5: most at risk first).
  const order = { HIGH: 3, MODERATE: 2, LOW: 1 } as const;
  states.sort((a, b) => order[b.loadIndex] - order[a.loadIndex] || b.openRequests - a.openRequests);
  const primary = states[0];

  // §2.1 amplify verified signal: the findings are the ones already verified and
  // cited by the calling decision. The Representative does not synthesize more.
  const findings = ctx.attachedFindings ?? [];

  // §4 proportionality: stay quiet when nothing is material.
  const quiet = primary.loadIndex === "LOW" && findings.length === 0;

  let summary = "";
  let degraded = true;
  if (!quiet) {
    const llm = await llmSummary(primary, findings);
    if (llm !== null) {
      summary = llm;
      degraded = false;
    } else {
      summary = deterministicSummary(primary, findings);
    }
  } else {
    degraded = !llmAvailable();
  }

  // Note any heavier sibling cohorts the official should also keep in mind.
  const otherLoaded = states.slice(1).filter((s) => s.loadIndex !== "LOW");
  if (summary && otherLoaded.length > 0) {
    summary += ` Also under load: ${otherLoaded.map((s) => labelCohort(s.cohort)).join(", ")}.`;
  }

  return {
    cohort: primary.cohort,
    state: primary,
    summary,
    findings,
    advisory: true,
    degraded,
    generatedAt: new Date().toISOString(),
  };
}
