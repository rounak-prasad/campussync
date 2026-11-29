export type WorkKind =
  | "OFFICIAL_FILE"
  | "COUNTER_TOKEN"
  | "STUDENT_REQUEST"
  | "UNIT_REQUEST"
  | "NOTICE"
  | "GATE_PASS"
  | "FEE_UTR"
  | "CLEARANCE_REVIEW"
  | "CERTIFICATE"
  | "CLASSROOM_SUBMISSION"
  | "DECISION"
  | "DECISION_ACTION"
  | "BOOKING"
  | "PROPOSAL";

export interface WorkQuickAction {
  action: string;
  label: string;
  payload: Record<string, unknown>;
  tone?: "emerald" | "indigo" | "amber";
}

export interface WorkItem {
  id: string;
  kind: WorkKind;
  ask: string;
  title: string;
  context: string;
  href: string;
  due: string | null;
  overdue: boolean;
  urgent: boolean;
  priorityScore?: number;
  priorityBand?: "CRITICAL" | "HIGH_IMPACT" | "QUICK_WIN" | "ROUTINE";
  priorityReason?: string;
  delegatedFor?: string | null;
  quickAction?: WorkQuickAction;
}

export interface ActiveDelegationSummary {
  id: string;
  staffName: string;
  delegateName: string;
  unitCode: string;
  fromDate: string;
  toDate: string;
  reason: string;
  direction: "OUTGOING" | "INCOMING";
}

export interface EmployeeDailyGlance {
  classesToday: {
    timeSlot: string;
    subjectCode: string;
    subjectName: string;
    roomNo: string;
    cohort: string;
  }[];
  invigilations: {
    examDate: string;
    timeSlot: string;
    roomNo: string;
    role: string;
  }[];
  waitingTokensCount: number;
  activeFilesInMyUnits: number;
  delegations?: ActiveDelegationSummary[];
}

export const WORK_KIND_LABEL: Record<WorkKind, string> = {
  OFFICIAL_FILE: "Green-Sheet files awaiting e-sign",
  COUNTER_TOKEN: "Students waiting at your desk window",
  STUDENT_REQUEST: "Student SLA tickets",
  UNIT_REQUEST: "Inter-department requests",
  NOTICE: "Notices to acknowledge & mark ready",
  GATE_PASS: "Student leave & hostel gate-passes",
  FEE_UTR: "Fee UTR receipts to verify",
  CLEARANCE_REVIEW: "No-dues clearance reviews",
  CERTIFICATE: "Official certificates to release",
  CLASSROOM_SUBMISSION: "Classroom assignments to grade",
  DECISION: "Joint cross-unit decisions",
  DECISION_ACTION: "Action items from resolutions",
  BOOKING: "Shared resource booking approvals",
  PROPOSAL: "Rule proposals for deliberation",
};
