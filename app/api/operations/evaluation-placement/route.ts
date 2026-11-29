import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getOpsViewer, canOpsUnit, unauthorized, forbidden } from "@/lib/ops-auth";
import {
  ensureMasterTablesExist,
  getAllInstitutionCourses,
  getAllInstitutionSubjects,
  getAllRoomBlueprints,
} from "@/lib/institution-registry";
import {
  analyzeSubjectModerationStats,
  computeCumulativeTranscriptMetrics,
  optimizeOrdinanceGraceMarks,
} from "@/lib/algorithms/exam-moderation";

export const dynamic = "force-dynamic";

function computeGradeFromMarks(total: number): {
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

async function ensureEvaluationAndPlacementSeed() {
  await ensureMasterTablesExist();

  // 1. Seed ExamScriptEvaluation if empty
  const evalCountRows = await prisma.$queryRawUnsafe<{ count: bigint }[]>(
    `SELECT COUNT(*)::bigint as count FROM "ExamScriptEvaluation"`
  );
  if (Number(evalCountRows[0]?.count || 0) === 0) {
    const seedScripts = [
      {
        id: "eval-1",
        barcodeNo: "BC-COE-2026-8801",
        challanNo: "CHALLAN-COE-2026-101",
        rollNo: "2601020001",
        studentName: "Raghav Sharma",
        courseCode: "CSE",
        semester: 1,
        subjectCode: "CS101",
        subjectName: "Programming for Problem Solving (C)",
        credits: 4,
        internalMarks: 28,
        externalMarks: 64,
        totalMarks: 92,
        letterGrade: "O",
        gradePoints: 10,
        co1Pct: 92,
        co2Pct: 90,
        co3Pct: 94,
        poAttainmentLevel: 2.9,
        evaluatorName: "Prof. S. K. Nayak",
        status: "EVALUATED",
      },
      {
        id: "eval-2",
        barcodeNo: "BC-COE-2026-8802",
        challanNo: "CHALLAN-COE-2026-101",
        rollNo: "2601020001",
        studentName: "Raghav Sharma",
        courseCode: "CSE",
        semester: 1,
        subjectCode: "MA101",
        subjectName: "Engineering Mathematics - I",
        credits: 4,
        internalMarks: 26,
        externalMarks: 58,
        totalMarks: 84,
        letterGrade: "A+",
        gradePoints: 9,
        co1Pct: 85,
        co2Pct: 83,
        co3Pct: 86,
        poAttainmentLevel: 2.7,
        evaluatorName: "Dr. P. K. Tripathy",
        status: "EVALUATED",
      },
      {
        id: "eval-3",
        barcodeNo: "BC-COE-2026-8803",
        challanNo: "CHALLAN-COE-2026-101",
        rollNo: "2601020002",
        studentName: "Ananya Verma",
        courseCode: "CSE",
        semester: 1,
        subjectCode: "CS101",
        subjectName: "Programming for Problem Solving (C)",
        credits: 4,
        internalMarks: 27,
        externalMarks: 59,
        totalMarks: 86,
        letterGrade: "A+",
        gradePoints: 9,
        co1Pct: 88,
        co2Pct: 84,
        co3Pct: 87,
        poAttainmentLevel: 2.8,
        evaluatorName: "Prof. S. K. Nayak",
        status: "EVALUATED",
      },
      {
        id: "eval-4",
        barcodeNo: "BC-COE-2026-8804",
        challanNo: "CHALLAN-COE-2026-102",
        rollNo: "24CSE1001",
        studentName: "Aarav Mohanty",
        courseCode: "CSE",
        semester: 5,
        subjectCode: "CS301",
        subjectName: "Operating Systems & Kernel Design",
        credits: 4,
        internalMarks: 28,
        externalMarks: 63,
        totalMarks: 91,
        letterGrade: "O",
        gradePoints: 10,
        co1Pct: 91,
        co2Pct: 89,
        co3Pct: 93,
        poAttainmentLevel: 2.9,
        evaluatorName: "Dr. M. R. Senapati",
        status: "EVALUATED",
      },
      {
        id: "eval-5",
        barcodeNo: "BC-COE-2026-8805",
        challanNo: "CHALLAN-COE-2026-102",
        rollNo: "24CSE1002",
        studentName: "Priya Nair",
        courseCode: "CSE",
        semester: 5,
        subjectCode: "CS301",
        subjectName: "Operating Systems & Kernel Design",
        credits: 4,
        internalMarks: 24,
        externalMarks: 52,
        totalMarks: 76,
        letterGrade: "A",
        gradePoints: 8,
        co1Pct: 78,
        co2Pct: 75,
        co3Pct: 76,
        poAttainmentLevel: 2.5,
        evaluatorName: "Dr. M. R. Senapati",
        status: "EVALUATED",
      },
      {
        id: "eval-6",
        barcodeNo: "BC-COE-2026-8806",
        challanNo: "CHALLAN-COE-2026-103",
        rollNo: "24ECE1004",
        studentName: "Siddharth Das",
        courseCode: "ECE",
        semester: 5,
        subjectCode: "EC301",
        subjectName: "Digital Signal Processing",
        credits: 4,
        internalMarks: 27,
        externalMarks: 56,
        totalMarks: 83,
        letterGrade: "A+",
        gradePoints: 9,
        co1Pct: 84,
        co2Pct: 81,
        co3Pct: 85,
        poAttainmentLevel: 2.7,
        evaluatorName: "Prof. R. K. Mishra",
        status: "EVALUATED",
      },
    ];

    for (const s of seedScripts) {
      await prisma.$executeRawUnsafe(
        `INSERT INTO "ExamScriptEvaluation" ("id", "barcodeNo", "challanNo", "rollNo", "studentName", "courseCode", "semester", "subjectCode", "subjectName", "credits", "internalMarks", "externalMarks", "totalMarks", "letterGrade", "gradePoints", "co1Pct", "co2Pct", "co3Pct", "poAttainmentLevel", "evaluatorName", "status")
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20,$21)
         ON CONFLICT ("barcodeNo") DO NOTHING`,
        s.id,
        s.barcodeNo,
        s.challanNo,
        s.rollNo,
        s.studentName,
        s.courseCode,
        s.semester,
        s.subjectCode,
        s.subjectName,
        s.credits,
        s.internalMarks,
        s.externalMarks,
        s.totalMarks,
        s.letterGrade,
        s.gradePoints,
        s.co1Pct,
        s.co2Pct,
        s.co3Pct,
        s.poAttainmentLevel,
        s.evaluatorName,
        s.status
      );
    }
  }

  // 2. Seed StudentSemesterTranscript if empty
  const transCountRows = await prisma.$queryRawUnsafe<{ count: bigint }[]>(
    `SELECT COUNT(*)::bigint as count FROM "StudentSemesterTranscript"`
  );
  if (Number(transCountRows[0]?.count || 0) === 0) {
    const seedTranscripts = [
      {
        id: "tr-1",
        transcriptNo: "TR-CGU-2026-0001",
        rollNo: "2601020001",
        studentName: "Raghav Sharma",
        courseCode: "CSE",
        semester: 1,
        sgpa: 9.5,
        cgpa: 9.5,
        creditsEarned: 22,
        activeBacklogs: 0,
        abcAccountId: "ABC-9921-4401-8812",
        resultStatus: "PASS_FIRST_CLASS_DISTINCTION",
        publishedStatus: "PUBLISHED",
      },
      {
        id: "tr-2",
        transcriptNo: "TR-CGU-2026-0002",
        rollNo: "2601020002",
        studentName: "Ananya Verma",
        courseCode: "CSE",
        semester: 1,
        sgpa: 9.0,
        cgpa: 9.0,
        creditsEarned: 22,
        activeBacklogs: 0,
        abcAccountId: "ABC-9921-4401-8813",
        resultStatus: "PASS_FIRST_CLASS_DISTINCTION",
        publishedStatus: "PUBLISHED",
      },
      {
        id: "tr-3",
        transcriptNo: "TR-CGU-2026-0003",
        rollNo: "24CSE1001",
        studentName: "Aarav Mohanty",
        courseCode: "CSE",
        semester: 5,
        sgpa: 9.1,
        cgpa: 8.92,
        creditsEarned: 110,
        activeBacklogs: 0,
        abcAccountId: "ABC-8810-3319-1001",
        resultStatus: "PASS_FIRST_CLASS_DISTINCTION",
        publishedStatus: "PUBLISHED",
      },
      {
        id: "tr-4",
        transcriptNo: "TR-CGU-2026-0004",
        rollNo: "24CSE1002",
        studentName: "Priya Nair",
        courseCode: "CSE",
        semester: 5,
        sgpa: 8.0,
        cgpa: 7.84,
        creditsEarned: 106,
        activeBacklogs: 0,
        abcAccountId: "ABC-8810-3319-1002",
        resultStatus: "PASS_FIRST_CLASS",
        publishedStatus: "PUBLISHED",
      },
      {
        id: "tr-5",
        transcriptNo: "TR-CGU-2026-0005",
        rollNo: "24ECE1004",
        studentName: "Siddharth Das",
        courseCode: "ECE",
        semester: 5,
        sgpa: 8.6,
        cgpa: 8.38,
        creditsEarned: 108,
        activeBacklogs: 0,
        abcAccountId: "ABC-8810-3319-1004",
        resultStatus: "PASS_FIRST_CLASS_DISTINCTION",
        publishedStatus: "PUBLISHED",
      },
    ];

    for (const t of seedTranscripts) {
      await prisma.$executeRawUnsafe(
        `INSERT INTO "StudentSemesterTranscript" ("id", "transcriptNo", "rollNo", "studentName", "courseCode", "semester", "sgpa", "cgpa", "creditsEarned", "activeBacklogs", "abcAccountId", "resultStatus", "publishedStatus")
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13)
         ON CONFLICT ("transcriptNo") DO NOTHING`,
        t.id,
        t.transcriptNo,
        t.rollNo,
        t.studentName,
        t.courseCode,
        t.semester,
        t.sgpa,
        t.cgpa,
        t.creditsEarned,
        t.activeBacklogs,
        t.abcAccountId,
        t.resultStatus,
        t.publishedStatus
      );
    }
  }

  // 3. Seed PlacementDriveHub & PlacementShortlistRecord if empty
  const driveCountRows = await prisma.$queryRawUnsafe<{ count: bigint }[]>(
    `SELECT COUNT(*)::bigint as count FROM "PlacementDriveHub"`
  );
  if (Number(driveCountRows[0]?.count || 0) === 0) {
    const seedDrives = [
      {
        id: "tp-drive-1",
        driveCode: "TNP-2026-TCS-PRIME",
        companyName: "TCS Digital & Prime",
        roleTitle: "Systems Engineer (Prime Cohort)",
        packageLpa: 11.5,
        driveDate: "2026-11-24",
        venueRoom: "CS-101",
        minCgpa: 7.5,
        maxBacklogs: 0,
        minAttendancePct: 75.0,
        requireNoDuesClear: true,
        eligibleCourses: "CSE,AIML,ECE,IT,EEE",
        shortlistedCount: 3,
        offeredCount: 1,
        status: "SHORTLIST_PUBLISHED",
      },
      {
        id: "tp-drive-2",
        driveCode: "TNP-2026-INFY-SP",
        companyName: "Infosys Specialist Programmer",
        roleTitle: "Specialist Programmer (L2)",
        packageLpa: 9.5,
        driveDate: "2026-11-28",
        venueRoom: "NB-101",
        minCgpa: 7.0,
        maxBacklogs: 0,
        minAttendancePct: 75.0,
        requireNoDuesClear: false,
        eligibleCourses: "CSE,AIML,ECE,ME,CE",
        shortlistedCount: 4,
        offeredCount: 1,
        status: "SHORTLIST_PUBLISHED",
      },
    ];

    for (const d of seedDrives) {
      await prisma.$executeRawUnsafe(
        `INSERT INTO "PlacementDriveHub" ("id", "driveCode", "companyName", "roleTitle", "packageLpa", "driveDate", "venueRoom", "minCgpa", "maxBacklogs", "minAttendancePct", "requireNoDuesClear", "eligibleCourses", "shortlistedCount", "offeredCount", "status")
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15)
         ON CONFLICT ("driveCode") DO NOTHING`,
        d.id,
        d.driveCode,
        d.companyName,
        d.roleTitle,
        d.packageLpa,
        d.driveDate,
        d.venueRoom,
        d.minCgpa,
        d.maxBacklogs,
        d.minAttendancePct,
        d.requireNoDuesClear,
        d.eligibleCourses,
        d.shortlistedCount,
        d.offeredCount,
        d.status
      );
    }

    const seedShortlists = [
      {
        id: "sl-1",
        driveCode: "TNP-2026-TCS-PRIME",
        companyName: "TCS Digital & Prime",
        roleTitle: "Systems Engineer (Prime Cohort)",
        packageLpa: 11.5,
        rollNo: "24CSE1001",
        studentName: "Aarav Mohanty",
        courseCode: "CSE",
        semester: 5,
        cgpa: 8.92,
        backlogs: 0,
        attendancePct: 91.5,
        noDuesClear: true,
        roundStatus: "OFFERED",
        offerRefNo: "OFFER-TCS-2026-901",
      },
      {
        id: "sl-2",
        driveCode: "TNP-2026-TCS-PRIME",
        companyName: "TCS Digital & Prime",
        roleTitle: "Systems Engineer (Prime Cohort)",
        packageLpa: 11.5,
        rollNo: "24ECE1004",
        studentName: "Siddharth Das",
        courseCode: "ECE",
        semester: 5,
        cgpa: 8.38,
        backlogs: 0,
        attendancePct: 86.0,
        noDuesClear: true,
        roundStatus: "TECHNICAL_INTERVIEW",
        offerRefNo: null,
      },
      {
        id: "sl-3",
        driveCode: "TNP-2026-TCS-PRIME",
        companyName: "TCS Digital & Prime",
        roleTitle: "Systems Engineer (Prime Cohort)",
        packageLpa: 11.5,
        rollNo: "2601020001",
        studentName: "Raghav Sharma",
        courseCode: "CSE",
        semester: 1,
        cgpa: 9.5,
        backlogs: 0,
        attendancePct: 94.0,
        noDuesClear: true,
        roundStatus: "SHORTLISTED",
        offerRefNo: null,
      },
    ];

    for (const sl of seedShortlists) {
      await prisma.$executeRawUnsafe(
        `INSERT INTO "PlacementShortlistRecord" ("id", "driveCode", "companyName", "roleTitle", "packageLpa", "rollNo", "studentName", "courseCode", "semester", "cgpa", "backlogs", "attendancePct", "noDuesClear", "roundStatus", "offerRefNo")
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15)
         ON CONFLICT ("id") DO NOTHING`,
        sl.id,
        sl.driveCode,
        sl.companyName,
        sl.roleTitle,
        sl.packageLpa,
        sl.rollNo,
        sl.studentName,
        sl.courseCode,
        sl.semester,
        sl.cgpa,
        sl.backlogs,
        sl.attendancePct,
        sl.noDuesClear,
        sl.roundStatus,
        sl.offerRefNo
      );
    }
  }
}

/**
 * No-dues rows joined with each student's academics. CGPA, backlogs and the
 * proctor live on StudentProfile and attendance on AttendanceSummary; they are
 * not columns of NoDuesClearance.
 */
async function loadClearancesWithAcademics() {
  const [clearances, profiles, attendance] = await Promise.all([
    prisma.noDuesClearance.findMany({ orderBy: { rollNo: "asc" } }).catch(() => []),
    prisma.studentProfile
      .findMany({
        select: {
          rollNo: true,
          userId: true,
          cgpa: true,
          activeBacklogs: true,
          proctorName: true,
        },
      })
      .catch(() => []),
    prisma.attendanceSummary
      .findMany({
        select: { studentId: true, percentage: true },
        orderBy: { syncedAt: "asc" }, // latest sync wins below
      })
      .catch(() => []),
  ]);
  const profileByRoll = new Map(profiles.map((p) => [p.rollNo.toUpperCase(), p]));
  const attendanceByUser = new Map(attendance.map((a) => [a.studentId, a.percentage]));

  return clearances.map((c) => {
    const profile = profileByRoll.get(c.rollNo.toUpperCase());
    return {
      ...c,
      cgpa: profile?.cgpa ?? null,
      activeBacklogs: profile?.activeBacklogs ?? null,
      proctorName: profile?.proctorName ?? null,
      attendancePct:
        attendanceByUser.get(profile?.userId ?? c.studentId) ?? null,
    };
  });
}

export async function GET(req: Request) {
  const viewer = await getOpsViewer();
  if (!viewer) return unauthorized();

  await ensureEvaluationAndPlacementSeed();
  const { searchParams } = new URL(req.url);
  // A student only ever sees their own results, whatever the query says.
  const rollNoFilter = viewer.isStudent
    ? viewer.rollNo ?? "__no-profile__"
    : searchParams.get("rollNo")?.trim();

  const [
    evaluations,
    transcripts,
    placementDrives,
    shortlists,
    challans,
    clearances,
    rooms,
    courses,
    subjects,
    timetableSlots,
    examRequisitions,
  ] = await Promise.all([
    prisma.$queryRawUnsafe<any[]>(
      `SELECT * FROM "ExamScriptEvaluation" ORDER BY "updatedAt" DESC, "barcodeNo" ASC`
    ),
    prisma.$queryRawUnsafe<any[]>(
      `SELECT * FROM "StudentSemesterTranscript" ORDER BY "semester" DESC, "cgpa" DESC`
    ),
    prisma.$queryRawUnsafe<any[]>(
      `SELECT * FROM "PlacementDriveHub" ORDER BY "createdAt" DESC`
    ),
    prisma.$queryRawUnsafe<any[]>(
      `SELECT * FROM "PlacementShortlistRecord" ORDER BY "packageLpa" DESC, "cgpa" DESC`
    ),
    prisma.$queryRawUnsafe<any[]>(
      `SELECT * FROM "ExamHallBundleChallan" ORDER BY "submittedAt" DESC`
    ),
    loadClearancesWithAcademics(),
    getAllRoomBlueprints(),
    getAllInstitutionCourses(),
    getAllInstitutionSubjects(),
    prisma.$queryRawUnsafe<any[]>(
      `SELECT * FROM "GroupTimetableSlot" ORDER BY "courseCode" ASC, "groupNo" ASC`
    ),
    prisma.$queryRawUnsafe<any[]>(
      `SELECT * FROM "ExamRoomRequisition" ORDER BY "createdAt" DESC`
    ),
  ]);

  // Build 360-degree Student & Room Omnisearch Directory for Ctrl+K in TopNav!
  const studentOmni = clearances.map((c) => {
    const tr = transcripts.find(
      (t) => t.rollNo.toUpperCase() === c.rollNo.toUpperCase()
    );
    const myOffers = shortlists.filter(
      (s) => s.rollNo.toUpperCase() === c.rollNo.toUpperCase()
    );
    return {
      type: "STUDENT" as const,
      id: c.rollNo,
      title: `${c.rollNo} — ${c.studentName}`,
      subtitle: `${c.branchCode} · Sem ${c.semester} (${c.section || "G1"}) · Proctor: ${c.proctorName ?? "—"}`,
      rollNo: c.rollNo,
      studentName: c.studentName,
      courseCode: c.branchCode,
      semester: c.semester,
      section: c.section || "G1",
      attendancePct: c.attendancePct,
      cgpa: tr?.cgpa ?? c.cgpa ?? 8.2,
      sgpa: tr?.sgpa ?? c.cgpa ?? 8.2,
      abcAccountId: tr?.abcAccountId ?? `ABC-9921-${c.rollNo.slice(-4)}`,
      accountsStatus: c.accountsStatus,
      libraryStatus: c.libraryStatus,
      proctorStatus: c.proctorStatus,
      admitCardStatus: c.admitCardStatus,
      examHall: c.examHall,
      examSeat: c.examSeat,
      placementStatus:
        myOffers.find((o) => o.roundStatus === "OFFERED")?.companyName ||
        (myOffers.length > 0 ? `Shortlisted (${myOffers.length})` : "Eligible"),
    };
  });

  const roomOmni = rooms.map((r) => {
    const activeClasses = timetableSlots.filter((t) => t.homeRoomNo === r.roomNo);
    const activeExams = examRequisitions.filter((e) => e.roomNo === r.roomNo);
    return {
      type: "ROOM" as const,
      id: r.roomNo,
      title: `Room ${r.roomNo} (${r.building})`,
      subtitle: `${r.floor} · ${r.totalBenches} Benches × ${r.seatsPerBench} Seats = ${r.totalCapacity} Cap`,
      roomNo: r.roomNo,
      building: r.building,
      capacity: r.totalCapacity,
      benches: r.totalBenches,
      activeClassesCount: activeClasses.length,
      activeExamPnr: activeExams[0]?.pnrNo || null,
      activeExamTitle: activeExams[0]?.eventTitle || null,
    };
  });

  // Compute CoE Statistical Moderation & NBA Criterion 2.6 Threshold Attainment per Subject
  const moderationDiagnostics = analyzeSubjectModerationStats(evaluations);
  const modBySubj = new Map(
    moderationDiagnostics.map((m) => [m.subjectCode, m])
  );

  const obeSummaryMap = new Map<
    string,
    {
      subjectCode: string;
      subjectName: string;
      courseCode: string;
      semester: number;
      scriptsEvaluated: number;
      avgTotalMarks: number;
      co1Avg: number;
      co2Avg: number;
      co3Avg: number;
      poLevelAvg: number;
      passRatePct?: number;
      stdDevMarks?: number;
      borderlineFailCount?: number;
      moderationAlert?: string;
      moderationRecommendation?: string;
      nbaThresholdPct?: number;
    }
  >();

  for (const ev of evaluations) {
    const key = ev.subjectCode;
    const mod = modBySubj.get(key);
    const cur = obeSummaryMap.get(key) || {
      subjectCode: ev.subjectCode,
      subjectName: ev.subjectName,
      courseCode: ev.courseCode,
      semester: Number(ev.semester || 1),
      scriptsEvaluated: 0,
      avgTotalMarks: 0,
      co1Avg: 0,
      co2Avg: 0,
      co3Avg: 0,
      poLevelAvg: mod?.nbaAttainmentLevel ?? 0,
      passRatePct: mod?.passRatePct ?? 100,
      stdDevMarks: mod?.stdDevMarks ?? 0,
      borderlineFailCount: mod?.borderlineFailCount ?? 0,
      moderationAlert: mod?.moderationAlert ?? "NORMAL_CURVE",
      moderationRecommendation: mod?.moderationRecommendation ?? "",
      nbaThresholdPct: mod?.nbaThresholdPct ?? 100,
    };
    const n = cur.scriptsEvaluated + 1;
    cur.avgTotalMarks = Number(
      ((cur.avgTotalMarks * cur.scriptsEvaluated + Number(ev.totalMarks)) / n).toFixed(1)
    );
    cur.co1Avg = Number(
      ((cur.co1Avg * cur.scriptsEvaluated + Number(ev.co1Pct)) / n).toFixed(1)
    );
    cur.co2Avg = Number(
      ((cur.co2Avg * cur.scriptsEvaluated + Number(ev.co2Pct)) / n).toFixed(1)
    );
    cur.co3Avg = Number(
      ((cur.co3Avg * cur.scriptsEvaluated + Number(ev.co3Pct)) / n).toFixed(1)
    );
    cur.poLevelAvg = mod?.nbaAttainmentLevel ?? Number(
      ((cur.poLevelAvg * cur.scriptsEvaluated + Number(ev.poAttainmentLevel)) / n).toFixed(2)
    );
    cur.scriptsEvaluated = n;
    obeSummaryMap.set(key, cur);
  }

  return NextResponse.json({
    evaluations: rollNoFilter
      ? evaluations.filter(
          (e) => e.rollNo.toUpperCase() === rollNoFilter.toUpperCase()
        )
      : evaluations,
    transcripts: rollNoFilter
      ? transcripts.filter(
          (t) => t.rollNo.toUpperCase() === rollNoFilter.toUpperCase()
        )
      : transcripts,
    obeSummary: Array.from(obeSummaryMap.values()),
    moderationDiagnostics: viewer.isStudent ? [] : moderationDiagnostics,
    placementDrives,
    shortlists: rollNoFilter
      ? shortlists.filter(
          (s) => s.rollNo.toUpperCase() === rollNoFilter.toUpperCase()
        )
      : shortlists,
    challans: viewer.isStudent ? [] : challans,
    courses,
    subjects,
    rooms,
    omniDirectory: {
      // The cross-student directory is a staff tool.
      students: viewer.isStudent ? [] : studentOmni,
      rooms: roomOmni,
    },
  });
}

export async function POST(req: Request) {
  const viewer = await getOpsViewer();
  if (!viewer) return unauthorized();
  if (viewer.isStudent) return forbidden();

  await ensureEvaluationAndPlacementSeed();
  const body = await req.json().catch(() => ({}));
  const action = String(body.action || "");

  // 1. Generate / Sync Anonymous Barcode Scripts from Sealed Exam Hall Bundle Challans
  if (action === "SYNC_BARCODES_FROM_CHALLAN") {
    if (!canOpsUnit(viewer, { codes: ["EXAM", "REG"], types: ["ACADEMIC"] })) {
      return forbidden("Only Examination Cell or Academic Evaluators can sync barcode bundles.");
    }
    const challanNo = String(body.challanNo || "CHALLAN-COE-2026-101").trim();
    const courseCode = String(body.courseCode || "CSE").trim().toUpperCase();
    const semester = Number(body.semester || 1);
    const subjectCode = String(body.subjectCode || "CS102").trim().toUpperCase();
    const subjectName = String(
      body.subjectName || "Data Structures & Algorithms"
    ).trim();
    const evaluatorName = String(
      body.evaluatorName || "Prof. S. K. Nayak"
    ).trim();

    const clearances = await prisma.noDuesClearance
      .findMany({
        where: { branchCode: courseCode },
        take: 8,
      })
      .catch(() => []);

    const targetStudents =
      clearances.length > 0
        ? clearances
        : [
            {
              rollNo: "2601020001",
              studentName: "Raghav Sharma",
              branchCode: courseCode,
              semester,
            },
            {
              rollNo: "2601020002",
              studentName: "Ananya Verma",
              branchCode: courseCode,
              semester,
            },
          ];

    let createdCount = 0;
    for (let i = 0; i < targetStudents.length; i++) {
      const stu = targetStudents[i];
      const barcodeNo = `BC-${subjectCode}-${stu.rollNo.slice(-4)}-${100 + i}`;
      const internalMarks = 24 + (i % 6);
      const externalMarks = 52 + ((i * 5) % 16);
      const totalMarks = internalMarks + externalMarks;
      const { letterGrade, gradePoints } = computeGradeFromMarks(totalMarks);
      const co1Pct = Math.min(98, totalMarks + 2);
      const co2Pct = Math.max(60, totalMarks - 3);
      const co3Pct = Math.min(96, totalMarks + 1);
      const poAttainmentLevel = Number(((gradePoints / 10) * 3).toFixed(2));

      await prisma.$executeRawUnsafe(
        `INSERT INTO "ExamScriptEvaluation" ("id", "barcodeNo", "challanNo", "rollNo", "studentName", "courseCode", "semester", "subjectCode", "subjectName", "credits", "internalMarks", "externalMarks", "totalMarks", "letterGrade", "gradePoints", "co1Pct", "co2Pct", "co3Pct", "poAttainmentLevel", "evaluatorName", "status")
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,4,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,'EVALUATED')
         ON CONFLICT ("barcodeNo") DO NOTHING`,
        `eval-${Date.now().toString(36)}-${i}`,
        barcodeNo,
        challanNo,
        stu.rollNo,
        stu.studentName,
        stu.branchCode,
        stu.semester,
        subjectCode,
        subjectName,
        internalMarks,
        externalMarks,
        totalMarks,
        letterGrade,
        gradePoints,
        co1Pct,
        co2Pct,
        co3Pct,
        poAttainmentLevel,
        evaluatorName
      );
      createdCount++;
    }

    return NextResponse.json({
      message: `Generated & synced ${createdCount} anonymous barcode scripts from ${challanNo}.`,
      createdCount,
    });
  }

  // 2. Save / Update Marks for a Barcode Script & Auto-Recalculate Student SGPA/CGPA
  if (action === "SAVE_SCRIPT_MARKS") {
    if (!canOpsUnit(viewer, { codes: ["EXAM"], types: ["ACADEMIC"] })) {
      return forbidden("Only Examination Cell or Faculty Evaluators can enter script marks.");
    }
    const barcodeNo = String(body.barcodeNo || "").trim();
    const internalMarks = Math.min(30, Math.max(0, Number(body.internalMarks || 25)));
    const externalMarks = Math.min(70, Math.max(0, Number(body.externalMarks || 55)));
    const totalMarks = internalMarks + externalMarks;
    const { letterGrade, gradePoints } = computeGradeFromMarks(totalMarks);
    const co1Pct = Math.min(100, Math.round((totalMarks / 100) * 102));
    const co2Pct = Math.min(100, Math.round((totalMarks / 100) * 98));
    const co3Pct = Math.min(100, Math.round((totalMarks / 100) * 100));
    const poAttainmentLevel = Number(((gradePoints / 10) * 3).toFixed(2));

    await prisma.$executeRawUnsafe(
      `UPDATE "ExamScriptEvaluation"
       SET "internalMarks" = $1,
           "externalMarks" = $2,
           "totalMarks" = $3,
           "letterGrade" = $4,
           "gradePoints" = $5,
           "co1Pct" = $6,
           "co2Pct" = $7,
           "co3Pct" = $8,
           "poAttainmentLevel" = $9,
           "status" = 'EVALUATED',
           "updatedAt" = CURRENT_TIMESTAMP
       WHERE "barcodeNo" = $10`,
      internalMarks,
      externalMarks,
      totalMarks,
      letterGrade,
      gradePoints,
      co1Pct,
      co2Pct,
      co3Pct,
      poAttainmentLevel,
      barcodeNo
    );

    // Recalculate true Multi-Semester Credit-Weighted SGPA & Cumulative CGPA
    const rows = await prisma.$queryRawUnsafe<any[]>(
      `SELECT * FROM "ExamScriptEvaluation" WHERE "barcodeNo" = $1 LIMIT 1`,
      barcodeNo
    );
    if (rows[0]) {
      const rollNo = rows[0].rollNo;
      const [studentScripts, existingProfile] = await Promise.all([
        prisma.$queryRawUnsafe<any[]>(
          `SELECT * FROM "ExamScriptEvaluation" WHERE "rollNo" = $1`,
          rollNo
        ),
        prisma.studentProfile
          .findUnique({ where: { rollNo }, select: { cgpa: true, activeBacklogs: true } })
          .catch(() => null),
      ]);

      const calc = computeCumulativeTranscriptMetrics({
        semester: Number(rows[0].semester || 1),
        priorCgpa: existingProfile?.cgpa ?? null,
        priorBacklogs: existingProfile?.activeBacklogs ?? null,
        currentScripts: studentScripts.map((sc) => ({
          credits: Number(sc.credits || 4),
          gradePoints: Number(sc.gradePoints || 0),
          letterGrade: String(sc.letterGrade || "B"),
        })),
      });

      await prisma.$executeRawUnsafe(
        `INSERT INTO "StudentSemesterTranscript" ("id", "transcriptNo", "rollNo", "studentName", "courseCode", "semester", "sgpa", "cgpa", "creditsEarned", "activeBacklogs", "abcAccountId", "resultStatus", "publishedStatus", "updatedAt")
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, 'PUBLISHED', CURRENT_TIMESTAMP)
         ON CONFLICT ("transcriptNo") DO UPDATE SET
           "sgpa" = EXCLUDED."sgpa",
           "cgpa" = EXCLUDED."cgpa",
           "creditsEarned" = EXCLUDED."creditsEarned",
           "activeBacklogs" = EXCLUDED."activeBacklogs",
           "resultStatus" = EXCLUDED."resultStatus",
           "updatedAt" = CURRENT_TIMESTAMP`,
        `tr-${rollNo.toLowerCase()}`,
        `TR-CGU-2026-${rollNo.slice(-4)}`,
        rollNo,
        rows[0].studentName,
        rows[0].courseCode,
        Number(rows[0].semester || 1),
        calc.sgpa,
        calc.cgpa,
        calc.creditsEarned,
        calc.activeBacklogs,
        `ABC-9921-4401-${rollNo.slice(-4)}`,
        calc.resultStatus
      );

      await prisma.studentProfile
        .updateMany({
          where: { rollNo },
          data: { cgpa: calc.cgpa, activeBacklogs: calc.activeBacklogs },
        })
        .catch(() => {});
    }

    return NextResponse.json({
      message: `Updated ${barcodeNo}: ${totalMarks}/100 (${letterGrade}, ${gradePoints} GP) & recalculated credit-weighted SGPA/CGPA.`,
    });
  }

  // 2b. CoE Examination Ordinance §12.4 Moderation & Borderline Grace-Marks Pass
  if (action === "RUN_ORDINANCE_MODERATION") {
    if (!canOpsUnit(viewer, { codes: ["EXAM", "REG"] })) {
      return forbidden("Only Controller of Examinations (EXAM) or Registrar can execute Ordinance Moderation.");
    }
    const allScripts = await prisma.$queryRawUnsafe<any[]>(
      `SELECT * FROM "ExamScriptEvaluation"`
    );
    const patches = optimizeOrdinanceGraceMarks(allScripts, Number(body.maxGraceBudget || 5));

    const affectedRolls = new Set<string>();
    for (const p of patches) {
      const poAttainmentLevel = Number(((p.newGradePoints / 10) * 3).toFixed(2));
      await prisma.$executeRawUnsafe(
        `UPDATE "ExamScriptEvaluation"
         SET "externalMarks" = $1,
             "totalMarks" = $2,
             "letterGrade" = $3,
             "gradePoints" = $4,
             "poAttainmentLevel" = $5,
             "status" = $6,
             "updatedAt" = CURRENT_TIMESTAMP
         WHERE "barcodeNo" = $7`,
        p.newExternal,
        p.newTotal,
        p.newLetterGrade,
        p.newGradePoints,
        poAttainmentLevel,
        `GRACE_APPLIED (+${p.graceAdded})`,
        p.barcodeNo
      );
      affectedRolls.add(p.rollNo);
    }

    for (const rollNo of affectedRolls) {
      const [stuScripts, existingProfile] = await Promise.all([
        prisma.$queryRawUnsafe<any[]>(
          `SELECT * FROM "ExamScriptEvaluation" WHERE "rollNo" = $1`,
          rollNo
        ),
        prisma.studentProfile
          .findUnique({ where: { rollNo }, select: { cgpa: true, activeBacklogs: true } })
          .catch(() => null),
      ]);
      if (!stuScripts[0]) continue;
      const calc = computeCumulativeTranscriptMetrics({
        semester: Number(stuScripts[0].semester || 1),
        priorCgpa: existingProfile?.cgpa ?? null,
        priorBacklogs: existingProfile?.activeBacklogs ?? null,
        currentScripts: stuScripts.map((sc) => ({
          credits: Number(sc.credits || 4),
          gradePoints: Number(sc.gradePoints || 0),
          letterGrade: String(sc.letterGrade || "B"),
        })),
      });
      await prisma.$executeRawUnsafe(
        `INSERT INTO "StudentSemesterTranscript" ("id", "transcriptNo", "rollNo", "studentName", "courseCode", "semester", "sgpa", "cgpa", "creditsEarned", "activeBacklogs", "abcAccountId", "resultStatus", "publishedStatus", "updatedAt")
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, 'PUBLISHED', CURRENT_TIMESTAMP)
         ON CONFLICT ("transcriptNo") DO UPDATE SET
           "sgpa" = EXCLUDED."sgpa",
           "cgpa" = EXCLUDED."cgpa",
           "creditsEarned" = EXCLUDED."creditsEarned",
           "activeBacklogs" = EXCLUDED."activeBacklogs",
           "resultStatus" = EXCLUDED."resultStatus",
           "updatedAt" = CURRENT_TIMESTAMP`,
        `tr-${rollNo.toLowerCase()}`,
        `TR-CGU-2026-${rollNo.slice(-4)}`,
        rollNo,
        stuScripts[0].studentName,
        stuScripts[0].courseCode,
        Number(stuScripts[0].semester || 1),
        calc.sgpa,
        calc.cgpa,
        calc.creditsEarned,
        calc.activeBacklogs,
        `ABC-9921-4401-${rollNo.slice(-4)}`,
        calc.resultStatus
      );
      await prisma.studentProfile
        .updateMany({
          where: { rollNo },
          data: { cgpa: calc.cgpa, activeBacklogs: calc.activeBacklogs },
        })
        .catch(() => {});
    }

    return NextResponse.json({
      patchesApplied: patches.length,
      patches,
      message:
        patches.length > 0
          ? `CoE Ordinance §12.4 Moderation applied to ${patches.length} borderline script(s) across ${affectedRolls.size} student(s); transcripts recalculated.`
          : `Audited ${allScripts.length} evaluated scripts — 0 unmoderated borderline (35–39 or division-edge) scripts pending grace.`,
    });
  }

  // 3. Create T&P Placement Drive & 1-Click Auto-Shortlist Eligible Students
  if (
    action === "CREATE_PLACEMENT_DRIVE_AND_SHORTLIST" ||
    action === "RUN_AUTO_SHORTLIST"
  ) {
    if (!canOpsUnit(viewer, { codes: ["TNP", "EXAM", "REG"], types: ["ACADEMIC"] })) {
      return forbidden("Only Training & Placement (TNP), Registrar, or Academic Heads can publish placement shortlists.");
    }
    let driveCode = String(body.driveCode || "").trim().toUpperCase();
    let companyName = String(body.companyName || "Microsoft India R&D").trim();
    let roleTitle = String(body.roleTitle || "Software Engineer (SDE-1)").trim();
    let packageLpa = Number(body.packageLpa || 18.0);
    let driveDate = String(body.driveDate || "2026-12-05").trim();
    let venueRoom = String(body.venueRoom || "CS-101").trim();
    let minCgpa = Number(body.minCgpa || 7.5);
    let maxBacklogs = Number(body.maxBacklogs ?? 0);
    let minAttendancePct = Number(body.minAttendancePct || 75.0);
    let requireNoDuesClear = Boolean(body.requireNoDuesClear ?? true);
    let eligibleCourses = String(
      body.eligibleCourses || "CSE,AIML,ECE,IT"
    )
      .trim()
      .toUpperCase();

    if (action === "RUN_AUTO_SHORTLIST" && driveCode) {
      const existing = await prisma.$queryRawUnsafe<any[]>(
        `SELECT * FROM "PlacementDriveHub" WHERE "driveCode" = $1 LIMIT 1`,
        driveCode
      );
      if (existing[0]) {
        const d = existing[0];
        companyName = d.companyName;
        roleTitle = d.roleTitle;
        packageLpa = Number(d.packageLpa);
        driveDate = d.driveDate;
        venueRoom = d.venueRoom;
        minCgpa = Number(d.minCgpa);
        maxBacklogs = Number(d.maxBacklogs);
        minAttendancePct = Number(d.minAttendancePct);
        requireNoDuesClear = Boolean(d.requireNoDuesClear);
        eligibleCourses = d.eligibleCourses;
      }
    } else {
      driveCode =
        driveCode ||
        `TNP-2026-${companyName
          .replace(/[^A-Za-z0-9]/g, "")
          .slice(0, 6)
          .toUpperCase()}-${Math.floor(100 + Math.random() * 899)}`;
      await prisma.$executeRawUnsafe(
        `INSERT INTO "PlacementDriveHub" ("id", "driveCode", "companyName", "roleTitle", "packageLpa", "driveDate", "venueRoom", "minCgpa", "maxBacklogs", "minAttendancePct", "requireNoDuesClear", "eligibleCourses", "status")
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,'SHORTLIST_PUBLISHED')
         ON CONFLICT ("driveCode") DO UPDATE SET
           "minCgpa" = EXCLUDED."minCgpa",
           "maxBacklogs" = EXCLUDED."maxBacklogs",
           "minAttendancePct" = EXCLUDED."minAttendancePct",
           "requireNoDuesClear" = EXCLUDED."requireNoDuesClear",
           "eligibleCourses" = EXCLUDED."eligibleCourses"`,
        `tp-${Date.now().toString(36)}`,
        driveCode,
        companyName,
        roleTitle,
        packageLpa,
        driveDate,
        venueRoom,
        minCgpa,
        maxBacklogs,
        minAttendancePct,
        requireNoDuesClear,
        eligibleCourses
      );
    }

    const allowedBranches = eligibleCourses
      .split(",")
      .map((b) => b.trim().toUpperCase())
      .filter(Boolean);

    const [clearances, transcripts] = await Promise.all([
      loadClearancesWithAcademics(),
      prisma.$queryRawUnsafe<any[]>(`SELECT * FROM "StudentSemesterTranscript"`),
    ]);

    let shortlistedCount = 0;
    for (const c of clearances) {
      const tr = transcripts.find(
        (t) => t.rollNo.toUpperCase() === c.rollNo.toUpperCase()
      );
      const stuCgpa = Number(tr?.cgpa ?? c.cgpa ?? 8.0);
      const stuBacklogs = Number(tr?.activeBacklogs ?? c.activeBacklogs ?? 0);
      const stuAtt = Number(c.attendancePct ?? 85.0);
      const isNoDuesOk =
        c.accountsStatus === "CLEARED" &&
        c.libraryStatus === "CLEARED" &&
        c.proctorStatus === "CLEARED";

      const branchOk =
        allowedBranches.length === 0 ||
        allowedBranches.includes(c.branchCode.toUpperCase());
      const cgpaOk = stuCgpa >= minCgpa;
      const backlogOk = stuBacklogs <= maxBacklogs;
      const attOk = stuAtt >= minAttendancePct;
      const duesOk = !requireNoDuesClear || isNoDuesOk;

      if (branchOk && cgpaOk && backlogOk && attOk && duesOk) {
        const recId = `sl-${driveCode.toLowerCase()}-${c.rollNo.toLowerCase()}`;
        await prisma.$executeRawUnsafe(
          `INSERT INTO "PlacementShortlistRecord" ("id", "driveCode", "companyName", "roleTitle", "packageLpa", "rollNo", "studentName", "courseCode", "semester", "cgpa", "backlogs", "attendancePct", "noDuesClear", "roundStatus")
           VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,'SHORTLISTED')
           ON CONFLICT ("id") DO UPDATE SET
             "cgpa" = EXCLUDED."cgpa",
             "attendancePct" = EXCLUDED."attendancePct",
             "noDuesClear" = EXCLUDED."noDuesClear"`,
          recId,
          driveCode,
          companyName,
          roleTitle,
          packageLpa,
          c.rollNo,
          c.studentName,
          c.branchCode,
          c.semester,
          stuCgpa,
          stuBacklogs,
          stuAtt,
          isNoDuesOk
        );
        shortlistedCount++;
      }
    }

    await prisma.$executeRawUnsafe(
      `UPDATE "PlacementDriveHub" SET "shortlistedCount" = $1, "status" = 'SHORTLIST_PUBLISHED' WHERE "driveCode" = $2`,
      shortlistedCount,
      driveCode
    );

    // Keep PlacementDrive (Operations & Student Portal) synced so there is zero split-brain!
    const existingMainDrive = await prisma.placementDrive
      .findFirst({ where: { companyName, roleTitle } })
      .catch(() => null);
    if (!existingMainDrive) {
      await prisma.placementDrive
        .create({
          data: {
            companyName,
            roleTitle,
            packageCtc: `${packageLpa} LPA`,
            driveDate,
            venueRoom,
            minCgpa,
            maxBacklogs,
            minAttendance: minAttendancePct,
            eligibleBranches: allowedBranches,
            eligibleSemester: 5,
            status: "OPEN",
            appliedRollNos: [],
          },
        })
        .catch(() => {});
    }

    return NextResponse.json({
      message: `Auto-Shortlisted ${shortlistedCount} eligible students for ${companyName} (${driveCode}) based on live CGPA, Attendance & No-Dues records.`,
      driveCode,
      shortlistedCount,
    });
  }

  // 4. Advance Candidate Round / Issue Offer Letter in T&P Cell
  if (action === "UPDATE_PLACEMENT_ROUND") {
    const id = String(body.id || "").trim();
    const roundStatus = String(body.roundStatus || "OFFERED").trim();
    const offerRefNo =
      roundStatus === "OFFERED"
        ? `OFFER-CGU-2026-${Math.floor(1000 + Math.random() * 8999)}`
        : null;

    await prisma.$executeRawUnsafe(
      `UPDATE "PlacementShortlistRecord"
       SET "roundStatus" = $1,
           "offerRefNo" = COALESCE($2, "offerRefNo"),
           "updatedAt" = CURRENT_TIMESTAMP
       WHERE "id" = $3`,
      roundStatus,
      offerRefNo,
      id
    );

    const rec = await prisma.$queryRawUnsafe<any[]>(
      `SELECT * FROM "PlacementShortlistRecord" WHERE "id" = $1 LIMIT 1`,
      id
    );
    if (rec[0]) {
      const offeredRows = await prisma.$queryRawUnsafe<{ count: bigint }[]>(
        `SELECT COUNT(*)::bigint as count FROM "PlacementShortlistRecord" WHERE "driveCode" = $1 AND "roundStatus" = 'OFFERED'`,
        rec[0].driveCode
      );
      await prisma.$executeRawUnsafe(
        `UPDATE "PlacementDriveHub" SET "offeredCount" = $1 WHERE "driveCode" = $2`,
        Number(offeredRows[0]?.count || 0),
        rec[0].driveCode
      );
    }

    return NextResponse.json({
      message: `Candidate status updated to ${roundStatus}${
        offerRefNo ? ` (${offerRefNo})` : ""
      }.`,
      offerRefNo,
    });
  }

  return NextResponse.json({ error: "Unknown action" }, { status: 400 });
}
