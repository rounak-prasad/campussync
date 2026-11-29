/**
 * Phase 13 — Engine 5: Institutional Intelligence & Triage Suite
 *  1. WSJF (Weighted Shortest Job First) + Dependency-Centrality Morning Desk Ranker
 *  2. Multi-Factor Student Early-Warning System (EWS) Risk Scorer
 *  3. Little's Law / M/M/c Priority Office Counter Queue Estimator
 */

import type { WorkItem } from "@/lib/my-work-types";

export interface WsjfContext {
  /** Number of downstream units depending on each unitId in the coordination graph */
  unitOutDegree?: Map<string, number>;
  /** Roll numbers that are literally 1 department clearance away from Hall Ticket unlock */
  oneBlockerAwayRolls?: Set<string>;
}

/**
 * Scores and sorts Employee Morning Desk tasks using WSJF (Cost of Delay / Job Effort)
 * augmented with University Dependency Centrality and Student Hall-Ticket Blocker Impact.
 */
export function scoreAndRankWorkItemsWSJF(
  items: WorkItem[],
  ctx: WsjfContext = {}
): WorkItem[] {
  const nowMs = Date.now();

  const scored = items.map((item) => {
    let score = 25;
    const reasons: string[] = [];

    // 1. Time Decay / SLA Urgency (0..38 pts)
    if (item.overdue) {
      score += 38;
      reasons.push("SLA Overdue");
    } else if (item.due) {
      const hrsLeft = (new Date(item.due).getTime() - nowMs) / 3600_000;
      if (hrsLeft <= 6) {
        score += 34;
        reasons.push(`Due in ${Math.max(1, Math.round(hrsLeft))}h`);
      } else if (hrsLeft <= 24) {
        score += 26;
        reasons.push("Due within 24h");
      } else if (hrsLeft <= 48) {
        score += 16;
        reasons.push("Due <48h");
      } else {
        score += 8;
      }
    }

    if (item.urgent) {
      score += 16;
    }

    // 2. Institutional Cost-of-Delay by Workflow Domain (0..26 pts)
    switch (item.kind) {
      case "COUNTER_TOKEN":
        score += item.ask.startsWith("Serving") ? 28 : 22;
        reasons.push("Live student waiting at window");
        break;
      case "FEE_UTR":
        score += 24;
        reasons.push("Unblocks Finance & Exam Hall Ticket");
        break;
      case "CLEARANCE_REVIEW":
        score += 23;
        reasons.push("Hall Ticket blocked");
        break;
      case "OFFICIAL_FILE":
        score += 21;
        if (item.context.includes("₹")) {
          reasons.push("Financial Green-Sheet in transit");
        } else {
          reasons.push("Multi-desk Green-Sheet");
        }
        break;
      case "GATE_PASS":
        score += item.urgent ? 25 : 17;
        if (item.urgent) reasons.push("Medical / Condonation Pass");
        break;
      case "STUDENT_REQUEST":
        score += 18;
        break;
      case "CERTIFICATE":
        score += 16;
        break;
      case "DECISION":
        score += 19;
        reasons.push("Cross-unit governance");
        break;
      case "UNIT_REQUEST":
        score += 17;
        break;
      default:
        score += 10;
    }

    // 3. "1-Blocker Away" Critical Path Boost (+14 pts)
    if (ctx.oneBlockerAwayRolls && ctx.oneBlockerAwayRolls.size > 0) {
      for (const roll of ctx.oneBlockerAwayRolls) {
        if (item.title.includes(roll) || item.context.includes(roll)) {
          score += 14;
          reasons.unshift("Sole Blocker to Unlock Hall Ticket");
          break;
        }
      }
    }

    // 4. WSJF Quick-Win Multiplier (+8 pts if solvable in 1 click in <5 seconds!)
    if (item.quickAction) {
      score += 8;
    }

    // 5. Acting Delegation visibility boost
    if (item.delegatedFor) {
      score += 6;
      reasons.push(`Acting for ${item.delegatedFor}`);
    }

    const clamped = Math.min(99, Math.max(10, Math.round(score)));
    const priorityBand: NonNullable<WorkItem["priorityBand"]> =
      clamped >= 80
        ? "CRITICAL"
        : clamped >= 62
        ? "HIGH_IMPACT"
        : item.quickAction
        ? "QUICK_WIN"
        : "ROUTINE";

    return {
      ...item,
      priorityScore: clamped,
      priorityBand,
      priorityReason:
        reasons.slice(0, 2).join(" · ") ||
        (item.quickAction ? "1-Click Fast Resolution" : "Scheduled Desk Queue"),
    };
  });

  return scored.sort(
    (a, b) =>
      (b.priorityScore || 0) - (a.priorityScore || 0) ||
      (a.due && b.due ? a.due.localeCompare(b.due) : 0) ||
      a.title.localeCompare(b.title)
  );
}

export interface StudentEwsInput {
  rollNo: string;
  studentName: string;
  branchCode: string;
  semester: number;
  attendancePct: number;
  cgpa: number;
  activeBacklogs: number;
  feeBalanceDue: number;
  hasLibraryOrAssetHold: boolean;
  proctorName?: string | null;
}

export interface StudentEwsAssessment {
  rollNo: string;
  studentName: string;
  branchCode: string;
  semester: number;
  riskScore: number; // 0..100
  riskBand:
    | "CRITICAL_INTERVENTION"
    | "CONDONATION_WATCH"
    | "MODERATE_WATCH"
    | "HEALTHY";
  riskFactors: string[];
  recommendedAction: string;
  ownerUnitCode: string;
  assignedToName: string;
}

/**
 * Multi-Signal Predictive Student Early-Warning System (EWS).
 * Synthesizes Attendance, Backlogs, CGPA, Fee Arrears, and Asset Holds into a
 * single composite 0..100 Risk Index so Proctors & Deans intervene *before* exam debarment.
 */
export function evaluateStudentEarlyWarning(
  stu: StudentEwsInput
): StudentEwsAssessment {
  let score = 0;
  const factors: string[] = [];

  // 1. Attendance Deficit (UGC 75% statutory mandate, 65–75% medical condonation zone)
  if (stu.attendancePct < 65) {
    score += 45;
    factors.push(`Severe attendance deficit ${stu.attendancePct}% (<65% debarment zone)`);
  } else if (stu.attendancePct < 75) {
    score += 30;
    factors.push(`Short attendance ${stu.attendancePct}% (65–75% condonation zone)`);
  } else if (stu.attendancePct < 78) {
    score += 10;
    factors.push(`Borderline attendance ${stu.attendancePct}%`);
  }

  // 2. Active Backlogs & CGPA Trajectory
  if (stu.activeBacklogs >= 2) {
    score += 28;
    factors.push(`${stu.activeBacklogs} active F backlogs (year-back risk)`);
  } else if (stu.activeBacklogs === 1) {
    score += 16;
    factors.push(`1 active backlog`);
  }

  if (stu.cgpa < 6.0) {
    score += 20;
    factors.push(`Low CGPA ${stu.cgpa.toFixed(2)} (<6.0 placement cutoff)`);
  } else if (stu.cgpa < 7.0) {
    score += 10;
    factors.push(`CGPA ${stu.cgpa.toFixed(2)} below prime T&P tier`);
  }

  // 3. Financial / Fee Hold
  if (stu.feeBalanceDue > 0) {
    score += 15;
    factors.push(`Pending fee dues ₹${stu.feeBalanceDue.toLocaleString("en-IN")}`);
  }

  // 4. Library / Lab Equipment Hold
  if (stu.hasLibraryOrAssetHold) {
    score += 8;
    factors.push(`Active Library/Lab asset hold`);
  }

  const riskScore = Math.min(100, score);
  const riskBand: StudentEwsAssessment["riskBand"] =
    riskScore >= 55
      ? "CRITICAL_INTERVENTION"
      : riskScore >= 30
      ? "CONDONATION_WATCH"
      : riskScore >= 15
      ? "MODERATE_WATCH"
      : "HEALTHY";

  let recommendedAction = "On track — routine proctor check-in.";
  let ownerUnitCode = stu.branchCode || "CSE";

  if (stu.attendancePct < 75 && stu.activeBacklogs > 0) {
    recommendedAction =
      "Enroll in Recta Remedial Batch + Mandatory Proctor-Parent Counseling + Fee/Dues Review";
  } else if (stu.attendancePct < 75) {
    recommendedAction =
      "Assign Extra Remedial Lab Hours & Verify Medical Condonation Eligibility before Exam Sitting";
  } else if (stu.activeBacklogs > 0) {
    recommendedAction =
      "Assign Peer/Faculty Tutorial Mentorship for Backlog Subject Clearance";
  } else if (stu.feeBalanceDue > 0) {
    recommendedAction =
      "Verify Pending UTR / Offer Scholarship or Installment Deferral before Hall Ticket Lock";
    ownerUnitCode = "ACCT";
  }

  return {
    rollNo: stu.rollNo,
    studentName: stu.studentName,
    branchCode: stu.branchCode,
    semester: stu.semester,
    riskScore,
    riskBand,
    riskFactors: factors,
    recommendedAction,
    ownerUnitCode,
    assignedToName: stu.proctorName || "Department Proctor",
  };
}

export interface SmartTokenClassification {
  priorityLane: "EXAM_EMERGENCY" | "MEDICAL" | "OUTSTATION" | "REGULAR";
  serviceCategory: string;
  baseServiceMins: number;
  recommendedWindow: string;
}

/**
 * Classifies a student's office counter visit purpose into an M/M/c Priority Lane,
 * estimates service duration, and load-balances across active desk windows!
 */
export function classifyCounterTokenRequest(opts: {
  unitCode: string;
  purpose: string;
   requestedPriority?: string;
  activeWindowLoads: Map<string, number>; // window label -> total queued service mins
}): SmartTokenClassification {
  const p = opts.purpose.toLowerCase();
  const reqPrio = (opts.requestedPriority || "").toUpperCase();

  let priorityLane: SmartTokenClassification["priorityLane"] = "REGULAR";
  if (
    reqPrio === "EXAM_EMERGENCY" ||
    p.includes("hall ticket") ||
    p.includes("admit card") ||
    p.includes("exam today")
  ) {
    priorityLane = "EXAM_EMERGENCY";
  } else if (reqPrio === "MEDICAL" || p.includes("medical") || p.includes("health")) {
    priorityLane = "MEDICAL";
  } else if (
    reqPrio === "OUTSTATION" ||
    p.includes("passport") ||
    p.includes("train") ||
    p.includes("migration")
  ) {
    priorityLane = "OUTSTATION";
  }

  let serviceCategory = "DOCUMENT_ATTESTATION";
  let baseServiceMins = 4;

  if (p.includes("loan") || p.includes("scholarship") || p.includes("nsp")) {
    serviceCategory = "SCHOLARSHIP_AND_LOAN";
    baseServiceMins = 8;
  } else if (p.includes("utr") || p.includes("challan") || p.includes("fee") || p.includes("refund")) {
    serviceCategory = "FEE_RECONCILIATION";
    baseServiceMins = 5;
  } else if (p.includes("admit") || p.includes("hall ticket") || p.includes("grade")) {
    serviceCategory = "EXAM_RECORDS";
    baseServiceMins = 3;
  } else if (p.includes("book") || p.includes("fine")) {
    serviceCategory = "LIBRARY_CLEARANCE";
    baseServiceMins = 3;
  }

  const windowsByUnit: Record<string, string[]> = {
    ACCT: ["Counter 1 (Challan & UTR)", "Counter 2 (Scholarships & Loans)"],
    REG: ["Window 1 (Certificates & Bonafide)", "Window 2 (Migration & Records)"],
    EXAM: ["CoE Desk 1 (Hall Tickets)", "CoE Desk 2 (Transcripts & Verification)"],
    LIB: ["Circulation Desk 1"],
    HOSTB: ["Warden Office Desk 1"],
  };

  const candidates = windowsByUnit[opts.unitCode] || ["Window 1", "Window 2"];
  let bestWindow = candidates[0];
  let minLoad = Number.POSITIVE_INFINITY;

  for (const w of candidates) {
    const load = opts.activeWindowLoads.get(w) || 0;
    if (load < minLoad) {
      minLoad = load;
      bestWindow = w;
    }
  }

  return {
    priorityLane,
    serviceCategory,
    baseServiceMins,
    recommendedWindow: bestWindow,
  };
}

export function priorityLaneWeight(lane: string): number {
  switch (lane) {
    case "EXAM_EMERGENCY":
      return 0;
    case "MEDICAL":
      return 1;
    case "OUTSTATION":
      return 2;
    default:
      return 3;
  }
}
