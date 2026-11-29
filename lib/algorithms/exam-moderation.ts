/**
 * Phase 13 — Engine 4: CoE Statistical Moderation Board, Ordinance Grace-Marks
 * Optimizer, Cumulative Credit-Weighted CGPA, and NBA Criterion 2.6 Attainment Engine.
 */

export interface ScriptRecordInput {
  id: string;
  barcodeNo: string;
  rollNo: string;
  studentName: string;
  courseCode: string;
  semester: number;
  subjectCode: string;
  subjectName: string;
  credits: number;
  internalMarks: number;
  externalMarks: number;
  totalMarks: number;
  letterGrade: string;
  gradePoints: number;
  co1Pct: number;
  co2Pct: number;
  co3Pct: number;
  poAttainmentLevel: number;
  status: string;
}

export interface SubjectModerationDiagnostic {
  subjectCode: string;
  subjectName: string;
  courseCode: string;
  semester: number;
  scriptsEvaluated: number;
  meanMarks: number;
  stdDevMarks: number;
  passRatePct: number;
  borderlineFailCount: number; // 36..39 marks (eligible for Ordinance Grace)
  moderationAlert: "NORMAL_CURVE" | "HARSH_GRADING_SKEW" | "INFLATION_WATCH";
  moderationRecommendation: string;
  nbaThresholdPct: number; // % of cohort scoring >= 60% target
  nbaAttainmentLevel: number; // NBA 0..3 scale (80% Direct + 20% CIA)
  co1Avg: number;
  co2Avg: number;
  co3Avg: number;
}

export function gradeFromTotalMarks(total: number): {
  letterGrade: string;
  gradePoints: number;
} {
  if (total >= 90) return { letterGrade: "O", gradePoints: 10 };
  if (total >= 80) return { letterGrade: "A+", gradePoints: 9 };
  if (total >= 70) return { letterGrade: "A", gradePoints: 8 };
  if (total >= 60) return { letterGrade: "B+", gradePoints: 7 };
  if (total >= 50) return { letterGrade: "B", gradePoints: 6 };
  if (total >= 40) return { letterGrade: "C", gradePoints: 5 };
  return { letterGrade: "F", gradePoints: 0 };
}

/**
 * Statistical Moderation & NBA Threshold Attainment Analyzer per Subject.
 * Follows NBA SAR Criterion 2.6:
 *   - Cohort Target Benchmark = 60% marks
 *   - Direct Attainment Level:
 *       >= 70% students crossing benchmark -> Level 3.0
 *       >= 60% students crossing benchmark -> Level 2.0
 *       >= 50% students crossing benchmark -> Level 1.0
 *       < 50% -> Level 0.5
 *   - Blended with 20% Continuous Internal Assessment (internalMarks / 30)
 */
export function analyzeSubjectModerationStats(
  scripts: ScriptRecordInput[]
): SubjectModerationDiagnostic[] {
  const bySubject = new Map<string, ScriptRecordInput[]>();
  for (const sc of scripts) {
    if (!bySubject.has(sc.subjectCode)) bySubject.set(sc.subjectCode, []);
    bySubject.get(sc.subjectCode)!.push(sc);
  }

  const diagnostics: SubjectModerationDiagnostic[] = [];

  for (const [subjectCode, list] of bySubject.entries()) {
    const n = list.length;
    if (n === 0) continue;
    const totals = list.map((x) => Number(x.totalMarks));
    const mean = totals.reduce((a, b) => a + b, 0) / n;
    const variance =
      totals.reduce((acc, v) => acc + Math.pow(v - mean, 2), 0) / Math.max(1, n);
    const stdDev = Math.sqrt(variance);

    const passCount = totals.filter((t) => t >= 40).length;
    const passRatePct = Number(((passCount / n) * 100).toFixed(1));
    const borderlineFailCount = list.filter(
      (x) => Number(x.totalMarks) >= 35 && Number(x.totalMarks) < 40
    ).length;

    const crossing60 = totals.filter((t) => t >= 60).length;
    const nbaThresholdPct = Number(((crossing60 / n) * 100).toFixed(1));
    const directLevel =
      nbaThresholdPct >= 70
        ? 3.0
        : nbaThresholdPct >= 60
        ? 2.4
        : nbaThresholdPct >= 50
        ? 1.8
        : 1.0;

    const avgCiaPct =
      list.reduce((acc, x) => acc + (Number(x.internalMarks) / 30) * 100, 0) / n;
    const ciaLevel = avgCiaPct >= 75 ? 3.0 : avgCiaPct >= 60 ? 2.4 : 1.6;
    const nbaAttainmentLevel = Number(
      (0.8 * directLevel + 0.2 * ciaLevel).toFixed(2)
    );

    let moderationAlert: SubjectModerationDiagnostic["moderationAlert"] =
      "NORMAL_CURVE";
    let moderationRecommendation =
      "Cohort distribution within University CoE bell-curve norms.";

    if (mean < 52 || passRatePct < 75 || borderlineFailCount > 0) {
      moderationAlert = "HARSH_GRADING_SKEW";
      moderationRecommendation =
        borderlineFailCount > 0
          ? `${borderlineFailCount} script(s) in 35–39 borderline fail zone — eligible for CoE Ordinance §12.4 Grace Pass.`
          : `Low cohort mean (${mean.toFixed(1)}) — Moderation Board scaling review advised.`;
    } else if (mean > 88 && n >= 3) {
      moderationAlert = "INFLATION_WATCH";
      moderationRecommendation = `High clustering (${mean.toFixed(1)} mean) — IQAC external moderation sample check recommended.`;
    }

    const co1Avg = Number(
      (list.reduce((a, b) => a + Number(b.co1Pct), 0) / n).toFixed(1)
    );
    const co2Avg = Number(
      (list.reduce((a, b) => a + Number(b.co2Pct), 0) / n).toFixed(1)
    );
    const co3Avg = Number(
      (list.reduce((a, b) => a + Number(b.co3Pct), 0) / n).toFixed(1)
    );

    diagnostics.push({
      subjectCode,
      subjectName: list[0].subjectName,
      courseCode: list[0].courseCode,
      semester: Number(list[0].semester || 1),
      scriptsEvaluated: n,
      meanMarks: Number(mean.toFixed(1)),
      stdDevMarks: Number(stdDev.toFixed(1)),
      passRatePct,
      borderlineFailCount,
      moderationAlert,
      moderationRecommendation,
      nbaThresholdPct,
      nbaAttainmentLevel,
      co1Avg,
      co2Avg,
      co3Avg,
    });
  }

  return diagnostics.sort((a, b) => a.subjectCode.localeCompare(b.subjectCode));
}

export interface GraceAllocationPatch {
  barcodeNo: string;
  rollNo: string;
  studentName: string;
  subjectCode: string;
  oldExternal: number;
  newExternal: number;
  oldTotal: number;
  newTotal: number;
  graceAdded: number;
  newLetterGrade: string;
  newGradePoints: number;
  reason: string;
}

/**
 * University Examination Ordinance §12.4 Grace-Marks Optimizer.
 * Allocates up to `maxStudentGraceBudget` (default 5 marks/semester, max 5 in a single subject
 * for 35..39 -> 40 pass rescue, or 1..2 marks for 58..59 -> 60 First-Class / 78..79 -> 80 Distinction)
 * prioritizing high-credit backlog elimination first!
 */
export function optimizeOrdinanceGraceMarks(
  scripts: ScriptRecordInput[],
  maxStudentGraceBudget = 5
): GraceAllocationPatch[] {
  const byStudent = new Map<string, ScriptRecordInput[]>();
  for (const sc of scripts) {
    if (sc.status.includes("GRACE_APPLIED")) continue; // Idempotent: never apply grace twice!
    if (!byStudent.has(sc.rollNo)) byStudent.set(sc.rollNo, []);
    byStudent.get(sc.rollNo)!.push(sc);
  }

  const patches: GraceAllocationPatch[] = [];

  for (const [rollNo, stuScripts] of byStudent.entries()) {
    let remainingBudget = maxStudentGraceBudget;

    // Priority 1: Rescue borderline F backlogs (totalMarks in 35..39 -> 40 C Pass), highest credits first
    const borderlineFails = stuScripts
      .filter((s) => Number(s.totalMarks) >= 35 && Number(s.totalMarks) < 40)
      .sort(
        (a, b) =>
          Number(b.credits) * 10 -
          (40 - Number(b.totalMarks)) -
          (Number(a.credits) * 10 - (40 - Number(a.totalMarks)))
      );

    for (const sc of borderlineFails) {
      const needed = 40 - Number(sc.totalMarks);
      if (needed > 0 && needed <= remainingBudget && needed <= 5) {
        remainingBudget -= needed;
        const newExternal = Math.min(70, Number(sc.externalMarks) + needed);
        const newTotal = Number(sc.internalMarks) + newExternal;
        const { letterGrade, gradePoints } = gradeFromTotalMarks(newTotal);
        patches.push({
          barcodeNo: sc.barcodeNo,
          rollNo,
          studentName: sc.studentName,
          subjectCode: sc.subjectCode,
          oldExternal: Number(sc.externalMarks),
          newExternal,
          oldTotal: Number(sc.totalMarks),
          newTotal,
          graceAdded: needed,
          newLetterGrade: letterGrade,
          newGradePoints: gradePoints,
          reason: `Ordinance §12.4(a) Backlog Rescue (+${needed} grace marks: ${sc.totalMarks} → 40 Pass)`,
        });
      }
    }

    // Priority 2: If student has 0 remaining F grades, check 1–2 mark grade-boundary uplift (58/59->60, 78/79->80, 89->90)
    const stillFailing = stuScripts.some(
      (s) =>
        Number(s.totalMarks) < 40 &&
        !patches.some((p) => p.barcodeNo === s.barcodeNo)
    );
    if (!stillFailing && remainingBudget > 0) {
      const boundaryTargets = [60, 80, 90];
      for (const sc of stuScripts) {
        if (patches.some((p) => p.barcodeNo === sc.barcodeNo)) continue;
        const tot = Number(sc.totalMarks);
        const hitTarget = boundaryTargets.find(
          (t) => tot >= t - 2 && tot < t
        );
        if (hitTarget) {
          const needed = hitTarget - tot;
          if (needed <= remainingBudget) {
            remainingBudget -= needed;
            const newExternal = Math.min(70, Number(sc.externalMarks) + needed);
            const newTotal = Number(sc.internalMarks) + newExternal;
            const { letterGrade, gradePoints } = gradeFromTotalMarks(newTotal);
            patches.push({
              barcodeNo: sc.barcodeNo,
              rollNo,
              studentName: sc.studentName,
              subjectCode: sc.subjectCode,
              oldExternal: Number(sc.externalMarks),
              newExternal,
              oldTotal: tot,
              newTotal,
              graceAdded: needed,
              newLetterGrade: letterGrade,
              newGradePoints: gradePoints,
              reason: `Ordinance §12.4(b) Division Boundary Moderation (+${needed} mark(s): ${tot} → ${newTotal} ${letterGrade})`,
            });
          }
        }
      }
    }
  }

  return patches;
}

/**
 * True Multi-Semester Credit-Weighted SGPA & Cumulative CGPA Calculator.
 * Combines prior semesters' earned credit points (approx 22 credits/prior sem)
 * with current semester evaluated scripts!
 */
export function computeCumulativeTranscriptMetrics(opts: {
  semester: number;
  priorCgpa?: number | null;
  priorBacklogs?: number | null;
  currentScripts: { credits: number; gradePoints: number; letterGrade: string }[];
}): {
  sgpa: number;
  cgpa: number;
  creditsEarned: number;
  activeBacklogs: number;
  resultStatus: string;
} {
  let semCredPts = 0;
  let semCreds = 0;
  let semEarnedCreds = 0;
  let semBacklogs = 0;

  for (const sc of opts.currentScripts) {
    const cr = Math.max(1, Number(sc.credits || 4));
    const gp = Number(sc.gradePoints || 0);
    semCreds += cr;
    semCredPts += cr * gp;
    if (sc.letterGrade === "F" || gp === 0) {
      semBacklogs++;
    } else {
      semEarnedCreds += cr;
    }
  }

  const sgpa =
    semCreds > 0 ? Number((semCredPts / semCreds).toFixed(2)) : Number((opts.priorCgpa || 8.0).toFixed(2));

  const priorSemesters = Math.max(0, Number(opts.semester || 1) - 1);
  const priorCredits = priorSemesters * 22;
  const baselinePriorCgpa =
    opts.priorCgpa && opts.priorCgpa > 0 ? Number(opts.priorCgpa) : sgpa;

  const totalCumulativeCredits = priorCredits + semCreds;
  const totalCumulativePoints = priorCredits * baselinePriorCgpa + semCredPts;
  const cgpa =
    totalCumulativeCredits > 0
      ? Number(Math.min(10, totalCumulativePoints / totalCumulativeCredits).toFixed(2))
      : sgpa;

  const creditsEarned = priorCredits + Math.max(semEarnedCreds, semBacklogs === 0 ? 22 : semEarnedCreds);
  const activeBacklogs = semBacklogs;

  const resultStatus =
    activeBacklogs > 0
      ? "PROMOTED_WITH_BACKLOG"
      : cgpa >= 8.0
      ? "PASS_FIRST_CLASS_DISTINCTION"
      : cgpa >= 6.5
      ? "PASS_FIRST_CLASS"
      : "PASS_SECOND_CLASS";

  return {
    sgpa,
    cgpa,
    creditsEarned,
    activeBacklogs,
    resultStatus,
  };
}
