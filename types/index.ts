// Shared, client-safe types. These string unions are structurally identical to
// the Prisma-generated enums, so Prisma query results assign cleanly to them
// without forcing @prisma/client into client bundles.

export type Priority = "LOW" | "NORMAL" | "HIGH" | "URGENT";
export type NoticeStatus =
  | "DRAFT"
  | "SCHEDULED"
  | "ACTIVE"
  | "ARCHIVED"
  | "CANCELLED";
export type ReadinessStatus = "NOT_READY" | "PREPARING" | "READY";

// Role model (spec §2.1): a flat global role + a per-unit membership role.
export type GlobalRole = "SUPER_ADMIN" | "LEADERSHIP" | "STAFF" | "STUDENT";
export type UnitRole = "HEAD" | "DEPUTY" | "STAFF" | "MEMBER";
export type UnitType =
  | "ACADEMIC"
  | "ADMIN_OFFICE"
  | "SUPPORT_SERVICE"
  | "STATUTORY_COMMITTEE";
export type DependencyType = "PREREQUISITE" | "REPORTS_TO";

export const PRIORITIES: Priority[] = ["LOW", "NORMAL", "HIGH", "URGENT"];
export const READINESS_OPTIONS: ReadinessStatus[] = ["NOT_READY", "PREPARING", "READY"];
export const NOTICE_STATUSES: NoticeStatus[] = ["ACTIVE", "ARCHIVED", "CANCELLED"];
export const GLOBAL_ROLES: GlobalRole[] = [
  "SUPER_ADMIN",
  "LEADERSHIP",
  "STAFF",
  "STUDENT",
];
export const UNIT_ROLES: UnitRole[] = ["HEAD", "DEPUTY", "STAFF", "MEMBER"];
export const UNIT_TYPES: UnitType[] = [
  "ACADEMIC",
  "ADMIN_OFFICE",
  "SUPPORT_SERVICE",
  "STATUTORY_COMMITTEE",
];

export const UNIT_TYPE_LABEL: Record<UnitType, string> = {
  ACADEMIC: "Academic",
  ADMIN_OFFICE: "Administrative Offices",
  SUPPORT_SERVICE: "Support Services",
  STATUTORY_COMMITTEE: "Committees & Cells",
};

export const UNIT_ROLE_LABEL: Record<UnitRole, string> = {
  HEAD: "Head",
  DEPUTY: "Deputy",
  STAFF: "Staff",
  MEMBER: "Member",
};

/** A unit option for pickers, grouped by type. */
export interface UnitOption {
  id: string;
  name: string;
  code: string;
  type: UnitType;
  location: string | null;
  parentId: string | null;
}

/** A standing coordination edge (spec §2.6), as exposed to the client. */
export interface DependencyEdge {
  id: string;
  dependentId: string;
  prerequisiteId: string;
  type: DependencyType;
  note: string | null;
}

/** A user's membership in a unit (for session-adjacent UI). */
export interface MembershipInfo {
  unitId: string;
  unitName: string;
  unitCode: string;
  role: UnitRole;
  title: string | null;
}

/** One unit's readiness for a single notice (admin tracker + student board). */
export interface UnitReadiness {
  unitId: string;
  unitName: string;
  location: string | null;
  phone: string | null;
  acknowledged: boolean;
  acknowledgedByName: string | null;
  acknowledgedAt: string | null;
  readinessStatus: ReadinessStatus;
  readinessNote: string | null;
  seenAt: string | null;
}

/** Row used by notice list tables. */
export interface NoticeListItem {
  id: string;
  title: string;
  priority: Priority;
  status: NoticeStatus;
  deadline: string | null;
  isPublic: boolean;
  createdAt: string;
  targetCount: number;
  readyCount: number;
}

/** Bell notification item (persisted in InAppNotification + live Pusher stream). */
export interface NotificationItem {
  id: string;
  kind: string;
  title: string;
  message: string;
  href: string;
  createdAt: string;
  isRead?: boolean;
  unitCode?: string | null;
}

/** Cohort target row (spec §4) as exposed to the client. null = all. */
export interface CohortTargetInput {
  branchUnitId: string | null;
  semester: number | null;
  section: string | null;
  batchYear: number | null;
}

// ----- Pusher event payloads -------------------------------------------------

export interface NewNoticePayload {
  noticeId: string;
  title: string;
  priority: Priority;
  deadline: string | null;
}

export interface ReadinessUpdatedPayload {
  noticeId: string;
  noticeTitle: string;
  unitId: string;
  unitName: string;
  readinessStatus: ReadinessStatus;
  readinessNote: string | null;
}

export interface NoticeArchivedPayload {
  noticeId: string;
}

// ----- Ticketing (Part 2) ------------------------------------------------

export type RequestStatus =
  | "SUBMITTED"
  | "IN_PROGRESS"
  | "ON_HOLD"
  | "RESOLVED"
  | "CLOSED"
  | "REJECTED";

export type RequestEventType =
  | "CREATED"
  | "STATUS_CHANGE"
  | "ASSIGNED"
  | "REROUTED"
  | "COMMENT"
  | "ATTACHMENT"
  | "ESCALATED"
  | "SLA_BREACH"
  | "BLOCKED"
  | "UNBLOCKED";

export type EventVisibility = "PUBLIC" | "INTERNAL";

export const REQUEST_STATUSES: RequestStatus[] = [
  "SUBMITTED",
  "IN_PROGRESS",
  "ON_HOLD",
  "RESOLVED",
  "CLOSED",
  "REJECTED",
];

export const REQUEST_STATUS_LABEL: Record<RequestStatus, string> = {
  SUBMITTED: "Submitted",
  IN_PROGRESS: "In progress",
  ON_HOLD: "On hold",
  RESOLVED: "Resolved",
  CLOSED: "Closed",
  REJECTED: "Rejected",
};

/** Statuses where the clock is still running (sweep targets these). */
export const OPEN_REQUEST_STATUSES: RequestStatus[] = [
  "SUBMITTED",
  "IN_PROGRESS",
  "ON_HOLD",
];

// ----- The Guardian (Phase 4) — the ImpactReport contract (spec §4) -------

export type Severity = "INFO" | "LOW" | "MEDIUM" | "HIGH";

export interface Evidence {
  kind: "RULE" | "NOTICE" | "HARDSHIP" | "CALENDAR" | "DEPENDENCY";
  ref: string; // e.g. "Rule 4.2", a Notice id, a HardshipFact id
  snippet: string; // short, human-readable, paraphrased
  url?: string;
}

export interface Finding {
  type:
    | "DATE_CONFLICT"
    | "COHORT_OVERLOAD"
    | "DEPENDENCY_GAP"
    | "FEASIBILITY"
    | "RULE_VIOLATION"
    | "CONTRADICTS_DECISION"
    | "IGNORES_HARDSHIP";
  severity: Severity;
  message: string;
  evidence: Evidence[]; // never empty
  suggestedFix?: string;
}

export interface ImpactReport {
  verdict: "CLEAR" | "ADVISORY" | "WARNING" | "BLOCK_RECOMMENDED";
  findings: Finding[];
  degraded: boolean; // true if AI was offline and only deterministic checks ran
  checkedAt: string;
}

// ----- The Representative (Phase 5 §5) -----------------------------------

/** The identity of one cohort the Representative speaks for. */
export interface CohortRef {
  branchCode: string;
  semester: number | null;
  section: string | null;
}

/**
 * A computed, current snapshot of a cohort's condition (§5.1). Derived on
 * demand from existing tables — never persisted (a stale copy defeats the
 * point). §3 freshness gates and the §2 confidentiality wall are applied.
 */
export interface CohortState {
  cohort: CohortRef;
  openRequests: number; // current Requests, not RESOLVED/CLOSED
  upcomingDeadlines: { title: string; date: string; source: "NOTICE" | "RULE" | "CALENDAR" }[]; // future only
  examOrFeeWindows: { kind: string; title: string; start: string; end: string }[];
  freshHardships: { condition: string; severity: string }[]; // §3.2 gate applied
  noticeChurn: { published7d: number; cancelled7d: number };
  // Phase 7 §2.5 — ingested operational signal (null when no data is synced).
  feePressure: { dueOrOverdue: number } | null; // students with DUE/OVERDUE/PARTIAL fees
  avgAttendance: number | null; // mean attendance % across the cohort
  loadIndex: "LOW" | "MODERATE" | "HIGH"; // derived from the above
}

/**
 * The Representative's brief (§5.2): observed-data-only, every finding cited,
 * always rendered as advisory. Minimal/empty when the cohort is quiet.
 */
export interface StudentBrief {
  cohort: CohortRef;
  state: CohortState;
  summary: string; // short, neutral, observed-data-only; empty when nothing material
  findings: Finding[]; // reuse the Phase-4 Finding type, every one cited
  advisory: true; // never "the students' decision"
  degraded: boolean; // true when the LLM summary was unavailable (deterministic fallback)
  generatedAt: string;
}

/** What student-affecting decision the Representative is being consulted on (§5.3). */
export interface DecisionContext {
  kind:
    | "NOTICE_PUBLISH"
    | "NOTICE_CANCEL"
    | "CALENDAR_CHANGE"
    | "RULE_MAKE_EFFECTIVE"
    | "RULE_PROPOSAL" // Phase 6 §3.2 — consulted during proposal deliberation
    | "BULK";
  cohorts: CohortRef[];
  // Optional carry-through of any findings the calling decision already computed
  // (e.g. the guardian's impact pass, or a promulgation check) so the brief can
  // present them alongside the cohort state without recomputing.
  attachedFindings?: Finding[];
  note?: string;
}

// ----- Student rule-awareness (Phase 6 §4) ------------------------------

/** One rule that binds the logged-in student (Tier 1 — deterministic feed). */
export interface ApplicableRule {
  ruleRef: string; // the KnowledgeChunk sourceRef (citeable)
  id: string;
  title: string;
  summary: string; // the rule text (trimmed for display)
  lifecycle: "ANNOUNCED" | "EFFECTIVE";
  effectiveFrom: string | null;
  newlyEffective: boolean; // became effective recently — highlight
  soonEffective: boolean; // announced, takes effect in the future — highlight
}

/** One situationally-relevant rule (Tier 2 — AI, advisory, cite-or-omit). */
export interface RelevantRule {
  ruleRef: string;
  title: string;
  whyRelevant: string; // plain-language, grounded in the rule
}

export interface AwarenessResult {
  applicable: RelevantRule[]; // cite-or-omit: every item is a real bound rule
  degraded: boolean; // true when the LLM/embedder was offline (fell back to Tier 1)
}
