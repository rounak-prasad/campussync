// Pure logic for the publish-time "student hardship awareness" warning.
// Compares a candidate notice's deadline against previously VERIFIED/PLAUSIBLE
// student hardships (the deep-research verifier's output).

import { formatDay } from "@/lib/dates";

export interface HardshipReportLite {
  id: string;
  noticeTitle: string;
  reason: string;
  reasonLabel: string;
  canComplyBy: string | null; // ISO yyyy-mm-dd
  note: string | null;
  verdict: string; // VERIFIED | PLAUSIBLE | ...
  confidence: number | null;
}

export interface HardshipSummary {
  hasHardships: boolean;
  blocking: HardshipReportLite[];
  otherCount: number;
  summary: string;
}

function parseDayUTC(s: string | null): number | null {
  if (!s) return null;
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(s.trim());
  if (!m) {
    const t = Date.parse(s);
    return Number.isNaN(t) ? null : t;
  }
  const ms = Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  return Number.isNaN(ms) ? null : ms;
}

/**
 * `reports` should already be filtered to genuine verdicts (VERIFIED/PLAUSIBLE).
 * "blocking" = students who said they can only comply AFTER the new deadline.
 */
export function summarizeHardships(
  candidateDeadlineISO: string | null,
  reports: HardshipReportLite[]
): HardshipSummary {
  const deadlineMs = parseDayUTC(candidateDeadlineISO);
  const blocking: HardshipReportLite[] = [];
  let otherCount = 0;

  for (const r of reports) {
    const cby = parseDayUTC(r.canComplyBy);
    if (deadlineMs !== null && cby !== null && cby > deadlineMs) {
      blocking.push(r);
    } else {
      otherCount += 1;
    }
  }

  const hasHardships = blocking.length > 0;
  let summary = "";
  if (hasHardships && deadlineMs !== null) {
    const latest = Math.max(
      ...blocking.map((b) => parseDayUTC(b.canComplyBy) as number)
    );
    const who =
      blocking.length === 1 ? "1 student has" : `${blocking.length} students have`;
    summary =
      `${who} a verified hardship and reported they can only comply by ${formatDay(latest)} — ` +
      `later than this notice's deadline (${formatDay(deadlineMs)}). ` +
      `Publishing as-is may repeat the same problem; consider moving the deadline to ` +
      `${formatDay(latest)} or later.`;
  }

  return {
    hasHardships,
    blocking: blocking.slice(0, 12),
    otherCount,
    summary,
  };
}
