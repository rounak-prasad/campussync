// Pure, testable "real-world feasibility" logic. Decides whether a notice gives
// students enough lead time to comply, given the kind of action it demands.
// India-aware defaults (confirmed Indian Railways tickets ~30 days in advance).

import { formatDay } from "@/lib/dates";

export type FeasibilityCategory =
  | "CAMPUS_RETURN" // reopening, report to campus, return from vacation, hostel
  | "TRAVEL" // any travel required
  | "IN_PERSON" // submit/attend/verify in person (local)
  | "GENERAL"; // online / no logistics

export const DEFAULT_LEAD_DAYS: Record<FeasibilityCategory, number> = {
  CAMPUS_RETURN: 30,
  TRAVEL: 21,
  IN_PERSON: 7,
  GENERAL: 3,
};

const CATEGORY_ACTION: Record<FeasibilityCategory, string> = {
  CAMPUS_RETURN: "return to campus",
  TRAVEL: "travel for this",
  IN_PERSON: "complete this in person",
  GENERAL: "act on this",
};

const CATEGORY_REASON: Record<FeasibilityCategory, string> = {
  CAMPUS_RETURN:
    "long-distance return travel (confirmed Indian Railways tickets often need ~30 days)",
  TRAVEL: "travel arrangements",
  IN_PERSON: "arranging an in-person visit",
  GENERAL: "students to respond",
};

export interface FeasibilityInput {
  category: FeasibilityCategory;
  actionDateISO: string | null;
  recommendedLeadDays?: number | null;
  requiresTravel?: boolean;
  todayISO?: string;
}

export interface FeasibilityAssessment {
  flagged: boolean;
  severity: "ok" | "warning" | "critical";
  category: FeasibilityCategory;
  requiresTravel: boolean;
  leadDays: number | null;
  recommendedLeadDays: number;
  actionDateISO: string | null;
  recommendedDateISO: string | null; // earliest feasible action date (today + lead)
  announceByISO: string | null; // when it should have been announced
  message: string;
}

const DAY = 86_400_000;

function parseDayUTC(s: string | null | undefined): number | null {
  if (!s) return null;
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(s.trim());
  if (m) {
    const ms = Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
    return Number.isNaN(ms) ? null : ms;
  }
  const t = Date.parse(s);
  if (Number.isNaN(t)) return null;
  const d = new Date(t);
  return Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate());
}

function todayUTC(todayISO?: string): number {
  const parsed = parseDayUTC(todayISO);
  if (parsed !== null) return parsed;
  const now = new Date();
  return Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate());
}

export function assessFeasibility(
  input: FeasibilityInput
): FeasibilityAssessment {
  const category = input.category;
  const requiresTravel =
    input.requiresTravel ?? (category === "CAMPUS_RETURN" || category === "TRAVEL");
  const recommendedLeadDays =
    input.recommendedLeadDays && input.recommendedLeadDays > 0
      ? Math.round(input.recommendedLeadDays)
      : DEFAULT_LEAD_DAYS[category];

  const today = todayUTC(input.todayISO);
  const actionMs = parseDayUTC(input.actionDateISO);

  if (actionMs === null) {
    return {
      flagged: false,
      severity: "ok",
      category,
      requiresTravel,
      leadDays: null,
      recommendedLeadDays,
      actionDateISO: null,
      recommendedDateISO: null,
      announceByISO: null,
      message: "",
    };
  }

  const leadDays = Math.floor((actionMs - today) / DAY);
  let severity: "ok" | "warning" | "critical";
  if (leadDays >= recommendedLeadDays) severity = "ok";
  else if (leadDays * 2 >= recommendedLeadDays) severity = "warning";
  else severity = "critical";

  const flagged = severity !== "ok";
  const recommendedDateMs = today + recommendedLeadDays * DAY;
  const announceByMs = actionMs - recommendedLeadDays * DAY;

  const toISO = (ms: number) => new Date(ms).toISOString().slice(0, 10);

  let message = "";
  if (flagged) {
    const lead =
      leadDays <= 0
        ? "which is already due or past"
        : `only ${leadDays} day${leadDays === 1 ? "" : "s"} from now`;
    message =
      `Students are expected to ${CATEGORY_ACTION[category]} by ` +
      `${formatDay(actionMs)} — ${lead}. For ${CATEGORY_REASON[category]}, ` +
      `about ${recommendedLeadDays} days' notice is advisable. Consider moving the ` +
      `date to ${formatDay(recommendedDateMs)} or later` +
      (announceByMs < today
        ? `, or note that this should ideally have been announced by ${formatDay(announceByMs)}.`
        : `.`);
  }

  return {
    flagged,
    severity,
    category,
    requiresTravel,
    leadDays,
    recommendedLeadDays,
    actionDateISO: toISO(actionMs),
    recommendedDateISO: toISO(recommendedDateMs),
    announceByISO: toISO(announceByMs),
    message,
  };
}
