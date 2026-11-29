import { NextResponse } from "next/server";
import { getOpsViewer, canOpsUnit, unauthorized, forbidden } from "@/lib/ops-auth";
import { prisma } from "@/lib/prisma";
import { getUserMemberships } from "@/lib/units";
import { generateTicketNo, logRequestEvent } from "@/lib/requests";
import {
  getAllInstitutionCourses,
  getAllRoomBlueprints,
  getInstitutionProfile,
} from "@/lib/institution-registry";
import { notify } from "@/lib/notify";

export const dynamic = "force-dynamic";

/**
 * Self-initializing helper so even if a user only runs `npx prisma db push`
 * without re-running `npm run db:seed`, Phase 10 University Operations tables
 * are automatically populated with realistic university records.
 */
async function ensurePhase10Initialized() {
  try {
    // Always ensure Raghav Verma (Roll 2601020001, B.Tech CSE Sem 1 Group 1) exists for Group 1..10 & IRCTC demo
    const raghavExists = await prisma.noDuesClearance.findFirst({
      where: { rollNo: "2601020001" },
    }).catch(() => null);
    if (!raghavExists) {
      await prisma.noDuesClearance.create({
        data: {
          studentId: "raghav-cse-sem1-g1",
          rollNo: "2601020001",
          studentName: "Raghav Verma",
          branchCode: "CSE",
          semester: 1,
          section: "G1",
          groupNo: 1,
          term: "Odd 2026-27",
          accountsStatus: "CLEARED",
          libraryStatus: "CLEARED",
          hostelStatus: "CLEARED",
          labStatus: "CLEARED",
          proctorStatus: "CLEARED",
          examHall: "NB-101",
          examSeat: "R1-A (Window)",
          examDate: "26.10.2026",
          examSitting: "10:00 AM - 12:00 Noon",
          admitCardStatus: "UNLOCKED",
        },
      }).catch(() => {});
    }

    const count = await prisma.noDuesClearance.count();
    if (count > 1) return;

    const students = await prisma.studentProfile.findMany({
      include: { user: true, branch: true },
      orderBy: { rollNo: "asc" },
    });

    const presets: Record<
      string,
      {
        cgpa: number;
        backlogs: number;
        proctorName: string;
        proctorEmail: string;
        hostelName: string;
        hostelRoom: string;
        examHall: string;
        examSeat: string;
        accountsStatus: string;
        accountsNote?: string;
        libraryStatus: string;
        libraryNote?: string;
        hostelStatus: string;
        labStatus: string;
        proctorStatus: string;
        admitStatus: string;
      }
    > = {
      "2301020001": {
        cgpa: 8.74,
        backlogs: 0,
        proctorName: "Prof. I. Sheikh",
        proctorEmail: "cse.hod@campus.edu",
        hostelName: "Aryabhatta Boys Hostel",
        hostelRoom: "B-204",
        examHall: "NB-101",
        examSeat: "Seat A-14",
        accountsStatus: "CLEARED",
        libraryStatus: "CLEARED",
        hostelStatus: "CLEARED",
        labStatus: "CLEARED",
        proctorStatus: "CLEARED",
        admitStatus: "UNLOCKED",
      },
      "2301020002": {
        cgpa: 9.12,
        backlogs: 0,
        proctorName: "Prof. I. Sheikh",
        proctorEmail: "cse.hod@campus.edu",
        hostelName: "Day Scholar",
        hostelRoom: "N/A",
        examHall: "NB-101",
        examSeat: "Seat A-15",
        accountsStatus: "CLEARED",
        libraryStatus: "CLEARED",
        hostelStatus: "CLEARED",
        labStatus: "CLEARED",
        proctorStatus: "CLEARED",
        admitStatus: "UNLOCKED",
      },
      "2301020003": {
        cgpa: 6.45,
        backlogs: 2,
        proctorName: "Prof. I. Sheikh",
        proctorEmail: "cse.hod@campus.edu",
        hostelName: "Aryabhatta Boys Hostel",
        hostelRoom: "B-310",
        examHall: "ME-204 (Recta Hall)",
        examSeat: "Seat R-04",
        accountsStatus: "PENDING",
        accountsNote: "Odd Sem balance ₹18,500 overdue",
        libraryStatus: "HOLD",
        libraryNote: "Overdue book: Intro to Algorithms (CLRS)",
        hostelStatus: "CLEARED",
        labStatus: "CLEARED",
        proctorStatus: "PENDING",
        admitStatus: "LOCKED_DUES",
      },
      "2301040014": {
        cgpa: 8.38,
        backlogs: 0,
        proctorName: "Dr. R. Mehta",
        proctorEmail: "coe@campus.edu",
        hostelName: "Day Scholar",
        hostelRoom: "N/A",
        examHall: "CS-201",
        examSeat: "Seat B-08",
        accountsStatus: "CLEARED",
        libraryStatus: "CLEARED",
        hostelStatus: "CLEARED",
        labStatus: "CLEARED",
        proctorStatus: "CLEARED",
        admitStatus: "UNLOCKED",
      },
    };

    for (let i = 0; i < students.length; i++) {
      const sp = students[i];
      const meta = presets[sp.rollNo] || {
        cgpa: Number((7.8 + (i % 3) * 0.35).toFixed(2)),
        backlogs: i === 5 ? 1 : 0,
        proctorName: "Prof. I. Sheikh",
        proctorEmail: "cse.hod@campus.edu",
        hostelName: sp.isHosteller ? "Aryabhatta Boys Hostel" : "Day Scholar",
        hostelRoom: sp.isHosteller ? `C-10${i + 1}` : "N/A",
        examHall: i % 2 === 0 ? "NB-101" : "CS-201",
        examSeat: `Seat B-${10 + i}`,
        accountsStatus: "CLEARED",
        libraryStatus: "CLEARED",
        hostelStatus: "CLEARED",
        labStatus: "CLEARED",
        proctorStatus: "CLEARED",
        admitStatus: "UNLOCKED",
      };

      await prisma.studentProfile
        .update({
          where: { id: sp.id },
          data: {
            proctorName: meta.proctorName,
            proctorEmail: meta.proctorEmail,
            cgpa: meta.cgpa,
            activeBacklogs: meta.backlogs,
            hostelName: meta.hostelName,
            hostelRoom: meta.hostelRoom,
            examHall: meta.examHall,
            examSeat: meta.examSeat,
            examDate: "26.10.2026",
            examSitting: "1st Sitting (10:00 AM - 12:00 Noon)",
            admitCardIssued: meta.admitStatus === "UNLOCKED",
          },
        })
        .catch(() => {});

      await prisma.noDuesClearance
        .upsert({
          where: {
            rollNo_term: { rollNo: sp.rollNo, term: "Odd 2026-27" },
          },
          update: {},
          create: {
            studentId: sp.userId,
            rollNo: sp.rollNo,
            studentName: sp.user.name,
            branchCode: sp.branch.code,
            semester: sp.currentSemester,
            section: sp.section || "A",
            term: "Odd 2026-27",
            accountsStatus: meta.accountsStatus,
            accountsNote: meta.accountsNote ?? null,
            libraryStatus: meta.libraryStatus,
            libraryNote: meta.libraryNote ?? null,
            hostelStatus: meta.hostelStatus,
            labStatus: meta.labStatus,
            proctorStatus: meta.proctorStatus,
            examHall: meta.examHall,
            examSeat: meta.examSeat,
            examDate: "26.10.2026",
            examSitting: "1st Sitting (10:00 AM - 12:00 Noon)",
            admitCardStatus: meta.admitStatus,
          },
        })
        .catch(() => {});
    }

    const s1 = students.find((s) => s.rollNo === "2301020001") || students[0];
    const s3 = students.find((s) => s.rollNo === "2301020003") || students[1];

    if (s1) {
      await prisma.gatePassRequest
        .create({
          data: {
            passNo: "GP-2026-00101",
            studentId: s1.userId,
            rollNo: s1.rollNo,
            studentName: s1.user.name,
            branchCode: s1.branch.code,
            semester: s1.currentSemester,
            hostelName: "Aryabhatta Boys Hostel",
            hostelRoom: "B-204",
            passType: "OVERNIGHT_HOSTEL",
            reason:
              "Attending ACM ICPC Regional Hackathon & visiting family in Guwahati",
            destination: "Bhubaneswar Railway Station / Guwahati",
            fromDate: "2026-11-14",
            toDate: "2026-11-17",
            parentPhone: "+91-9864011223",
            proctorStatus: "APPROVED",
            proctorBy: "Prof. I. Sheikh (CSE Proctor)",
            proctorNote: "Attendance is 88% (>75%). Approved for hackathon.",
            wardenStatus: "APPROVED",
            wardenBy: "Chief Warden (HOSTB)",
            wardenNote: "Verified parent consent via phone. Out-pass issued.",
            securityQrCode: "CGU-GATEPASS-GP-2026-00101-VERIFIED",
          },
        })
        .catch(() => {});

      await prisma.officialCertificate
        .create({
          data: {
            certNo: "CGU/REG/BON/2026/001",
            studentId: s1.userId,
            rollNo: s1.rollNo,
            studentName: s1.user.name,
            branchCode: s1.branch.code,
            semester: s1.currentSemester,
            certType: "BONAFIDE",
            purpose:
              "National Scholarship Portal (NSP) & Education Loan Verification",
            status: "ISSUED",
            approvedBy: "Registrar (REG)",
            verifyCode: `CGU-BON-${s1.rollNo}-994A`,
          },
        })
        .catch(() => {});
    }

    if (s3) {
      await prisma.gatePassRequest
        .create({
          data: {
            passNo: "GP-2026-00102",
            studentId: s3.userId,
            rollNo: s3.rollNo,
            studentName: s3.user.name,
            branchCode: s3.branch.code,
            semester: s3.currentSemester,
            hostelName: "Aryabhatta Boys Hostel",
            hostelRoom: "B-310",
            passType: "MEDICAL_CONDONATION",
            reason:
              "Medical fever recovery & attendance condonation request (68% -> 75%)",
            destination: "Campus Health Centre / Hostel B-310",
            fromDate: "2026-11-10",
            toDate: "2026-11-12",
            parentPhone: "+91-9431022334",
            proctorStatus: "PENDING",
            wardenStatus: "PENDING",
          },
        })
        .catch(() => {});
    }

    const roomCount = await prisma.roomAllocation.count();
    if (roomCount === 0) {
      await prisma.roomAllocation.createMany({
        data: [
          {
            roomNo: "NB-101",
            building: "New Academic Block",
            capacity: 60,
            date: "26.10.2026",
            timeSlot: "10:00 AM - 12:00 Noon",
            purpose: "EXAM_SITTING",
            title: "Mid-Term Sitting Arrangement (CSE Sem 5 - MA203)",
            unitCode: "EXAM",
            bookedBy: "Dr. R. Mehta (CoE)",
            studentCount: 45,
          },
          {
            roomNo: "CS-201",
            building: "Computer Science Block",
            capacity: 50,
            date: "26.10.2026",
            timeSlot: "10:00 AM - 12:00 Noon",
            purpose: "EXAM_SITTING",
            title: "Mid-Term Sitting Arrangement (ECE/CSIT - CY201/CY202)",
            unitCode: "EXAM",
            bookedBy: "Dr. R. Mehta (CoE)",
            studentCount: 45,
          },
          {
            roomNo: "CS-201",
            building: "Computer Science Block",
            capacity: 50,
            date: "26.10.2026",
            timeSlot: "10:00 AM - 12:00 Noon",
            purpose: "RECTA_REMEDIAL",
            title: "CSE Recta / Backlog Extra Lab Session (CS30101)",
            unitCode: "CSE",
            bookedBy: "Prof. I. Sheikh (HoD CSE)",
            studentCount: 22,
          },
          {
            roomNo: "ME-204",
            building: "Mechanical Block",
            capacity: 40,
            date: "26.10.2026",
            timeSlot: "02:00 PM - 04:00 PM",
            purpose: "EXAM_SITTING",
            title: "2nd Sitting Backlog & Recta Examination",
            unitCode: "EXAM",
            bookedBy: "Dr. R. Mehta (CoE)",
            studentCount: 32,
          },
        ],
      });
    }

    const driveCount = await prisma.placementDrive.count();
    if (driveCount === 0) {
      await prisma.placementDrive.createMany({
        data: [
          {
            companyName: "TCS Digital & Prime",
            roleTitle: "Systems Engineer / Digital Innovator",
            packageCtc: "7.0 - 11.5 LPA",
            driveDate: "2026-11-22",
            venueRoom: "TNP Auditorium, Block C",
            minCgpa: 7.5,
            maxBacklogs: 0,
            minAttendance: 75,
            eligibleBranches: ["CSE", "AIML", "ECE"],
            eligibleSemester: 5,
            status: "OPEN",
            appliedRollNos: ["2301020001", "2301020002"],
          },
          {
            companyName: "Infosys Specialist Programmer",
            roleTitle: "Specialist Programmer (SP) & DSE",
            packageCtc: "9.5 LPA",
            driveDate: "2026-11-28",
            venueRoom: "Central Computer Centre (NB-101)",
            minCgpa: 7.0,
            maxBacklogs: 0,
            minAttendance: 75,
            eligibleBranches: ["CSE", "AIML", "ECE", "EEE"],
            eligibleSemester: 5,
            status: "OPEN",
            appliedRollNos: ["2301020001"],
          },
          {
            companyName: "Capgemini Exceller",
            roleTitle: "Software Analyst (All Branches)",
            packageCtc: "5.75 - 7.5 LPA",
            driveDate: "2026-12-04",
            venueRoom: "Placement Seminar Hall",
            minCgpa: 6.0,
            maxBacklogs: 2,
            minAttendance: 65,
            eligibleBranches: ["CSE", "AIML", "ECE", "EEE", "ME", "CE"],
            eligibleSemester: 5,
            status: "OPEN",
            appliedRollNos: ["2301020001", "2301020003"],
          },
        ],
      });
    }
  } catch (err) {
    console.warn("Phase 10 auto-init warning:", err);
  }
}

function computeAdmitCardStatus(c: {
  accountsStatus: string;
  libraryStatus: string;
  hostelStatus: string;
  labStatus: string;
  proctorStatus: string;
}): string {
  const allCleared =
    c.accountsStatus === "CLEARED" &&
    c.libraryStatus === "CLEARED" &&
    c.hostelStatus === "CLEARED" &&
    c.labStatus === "CLEARED" &&
    c.proctorStatus === "CLEARED";
  return allCleared ? "UNLOCKED" : "LOCKED_DUES";
}

export async function GET(req: Request) {
  const viewer = await getOpsViewer();
  if (!viewer) return unauthorized();

  await ensurePhase10Initialized();

  const url = new URL(req.url);
  const rollNoQuery = url.searchParams.get("rollNo")?.trim() || null;

  let memberships: {
    unitId: string;
    unitCode: string;
    unitName: string;
    unitType: string;
    role: string;
    title: string | null;
  }[] = [];

  // A student is pinned to their own roll number; staff may look one up.
  const studentRollNo: string | null = viewer.isStudent
    ? viewer.rollNo
    : rollNoQuery;

  if (!viewer.isStudent) {
    const mList = await getUserMemberships(viewer.id).catch(() => []);
    memberships = mList.map((m) => ({
      unitId: m.unitId,
      unitCode: m.unitCode,
      unitName: m.unitName,
      unitType: m.unitType,
      role: m.role,
      title: m.title,
    }));
  }

  const [
    clearancesRaw,
    profilesRaw,
    attendanceRaw,
    feesRaw,
    gatePassesRaw,
    roomAllocationsRaw,
    placementDrivesRaw,
    certificatesRaw,
    requestsRaw,
  ] = await Promise.all([
    prisma.noDuesClearance
      .findMany({
        orderBy: [{ semester: "desc" }, { rollNo: "asc" }],
      })
      .catch(() => []),
    prisma.studentProfile
      .findMany({
        include: {
          user: { select: { id: true, name: true, email: true } },
          branch: { select: { id: true, code: true, name: true } },
        },
      })
      .catch(() => []),
    prisma.attendanceSummary.findMany().catch(() => []),
    prisma.feeRecord.findMany().catch(() => []),
    prisma.gatePassRequest
      .findMany({
        orderBy: { createdAt: "desc" },
      })
      .catch(() => []),
    prisma.roomAllocation
      .findMany({
        orderBy: [{ date: "asc" }, { roomNo: "asc" }],
      })
      .catch(() => []),
    prisma.placementDrive
      .findMany({
        orderBy: { driveDate: "asc" },
      })
      .catch(() => []),
    prisma.officialCertificate
      .findMany({
        orderBy: { issuedAt: "desc" },
      })
      .catch(() => []),
    prisma.request
      .findMany({
        // Students see only their own dockets; staff see non-confidential
        // ones (confidential tickets stay behind the committee wall).
        where: viewer.isStudent
          ? { requesterId: viewer.id }
          : { isConfidential: false },
        orderBy: { createdAt: "desc" },
        take: 30,
        include: {
          type: true,
          ownerUnit: { select: { id: true, code: true, name: true } },
          requester: {
            select: {
              id: true,
              name: true,
              email: true,
              studentProfile: { select: { rollNo: true, branch: { select: { code: true } } } },
            },
          },
        },
      })
      .catch(() => []),
  ]);

  const profileByRoll = new Map(profilesRaw.map((p) => [p.rollNo, p]));
  const attByUser = new Map<string, number>();
  for (const a of attendanceRaw) {
    attByUser.set(a.studentId, a.percentage);
  }
  const feeByUser = new Map<string, { due: number; paid: number; status: string }>();
  for (const f of feesRaw) {
    feeByUser.set(f.studentId, {
      due: Math.max(0, f.amountDue - f.amountPaid),
      paid: f.amountPaid,
      status: f.status,
    });
  }

  const clearances = clearancesRaw.map((c) => {
    const prof = profileByRoll.get(c.rollNo);
    const attPct = attByUser.get(c.studentId) ?? 85;
    const feeInfo = feeByUser.get(c.studentId) ?? {
      due: 0,
      paid: 95000,
      status: "PAID",
    };
    return {
      ...c,
      cgpa: prof?.cgpa ?? 8.2,
      activeBacklogs: prof?.activeBacklogs ?? 0,
      proctorName: prof?.proctorName ?? "Prof. I. Sheikh",
      proctorEmail: prof?.proctorEmail ?? "cse.hod@campus.edu",
      hostelName: prof?.hostelName ?? "Aryabhatta Boys Hostel",
      hostelRoom: prof?.hostelRoom ?? "B-204",
      attendancePct: attPct,
      feeBalance: feeInfo.due,
      feeStatus: feeInfo.status,
      updatedAt: c.updatedAt.toISOString(),
    };
  });

  // Detect room double-booking conflicts (same roomNo + date + timeSlot)
  const roomGroups = new Map<string, typeof roomAllocationsRaw>();
  for (const r of roomAllocationsRaw) {
    const key = `${r.roomNo.replace(/[^A-Za-z0-9]/g, "").toUpperCase()}__${r.date.trim()}__${r.timeSlot.trim()}`;
    const list = roomGroups.get(key) || [];
    list.push(r);
    roomGroups.set(key, list);
  }

  const roomConflicts: {
    key: string;
    roomNo: string;
    date: string;
    timeSlot: string;
    allocations: typeof roomAllocationsRaw;
  }[] = [];

  for (const [key, list] of roomGroups.entries()) {
    if (list.length > 1) {
      roomConflicts.push({
        key,
        roomNo: list[0].roomNo,
        date: list[0].date,
        timeSlot: list[0].timeSlot,
        allocations: list,
      });
    }
  }

  // Enrich placement drives with eligible students from clearances
  const placementDrives = placementDrivesRaw.map((d) => {
    const eligibleStudents = clearances.filter(
      (s) =>
        s.cgpa >= d.minCgpa &&
        s.activeBacklogs <= d.maxBacklogs &&
        s.attendancePct >= d.minAttendance &&
        (d.eligibleBranches.length === 0 ||
          d.eligibleBranches.includes(s.branchCode))
    );
    return {
      ...d,
      eligibleCount: eligibleStudents.length,
      eligibleRollNos: eligibleStudents.map((s) => s.rollNo),
      createdAt: d.createdAt.toISOString(),
    };
  });

  // Statutory UGC e-Samadhaan view of tickets
  const ugcTickets = requestsRaw.map((r) => {
    const isRaggingOrIcc =
      r.type.code === "RAGGING" ||
      r.type.code === "HARASSMENT" ||
      r.isConfidential;
    const statutorySlaLabel = isRaggingOrIcc
      ? "24 Hours (UGC 24x7 Anti-Ragging / ICC Mandate)"
      : r.type.category === "Grievance"
      ? "20 Working Days (UGC Student Grievance Reg. 2023)"
      : `${r.type.slaHours} Hours (${Math.round(r.type.slaHours / 24)} Days)`;

    const isAnonymous = r.title.startsWith("[ANONYMOUS]");
    return {
      id: r.id,
      ticketNo: r.ticketNo,
      title: r.title,
      body: r.body,
      status: r.status,
      priority: r.priority,
      category: r.type.category,
      typeName: r.type.name,
      typeCode: r.type.code,
      ownerUnitCode: r.ownerUnit.code,
      ownerUnitName: r.ownerUnit.name,
      isConfidential: r.isConfidential,
      isAnonymous,
      requesterName: isAnonymous ? "Anonymous Student (Masked by UGC Shield)" : r.requester.name,
      requesterRollNo: isAnonymous
        ? "MASKED"
        : r.requester.studentProfile?.rollNo || "N/A",
      slaDueAt: r.slaDueAt.toISOString(),
      isEscalated: r.isEscalated,
      statutorySlaLabel,
      createdAt: r.createdAt.toISOString(),
    };
  });

  const myStudentClearance = studentRollNo
    ? clearances.find((c) => c.rollNo === studentRollNo) ||
      (viewer.isStudent ? null : clearances[0]) ||
      null
    : null;

  // Students never receive the records of other students.
  const ownOnly = <T extends { rollNo: string }>(rows: T[]): T[] =>
    viewer.isStudent ? rows.filter((r) => r.rollNo === studentRollNo) : rows;
  const ownRolls = (rolls: string[]): string[] =>
    viewer.isStudent ? rolls.filter((r) => r === studentRollNo) : rolls;

  const myGatePasses = studentRollNo
    ? gatePassesRaw.filter((g) => g.rollNo === studentRollNo)
    : gatePassesRaw;

  const myCertificates = studentRollNo
    ? certificatesRaw.filter((c) => c.rollNo === studentRollNo)
    : certificatesRaw;

  const [institutionProfile, institutionCourses, institutionRooms] =
    await Promise.all([
      getInstitutionProfile(),
      getAllInstitutionCourses(),
      getAllRoomBlueprints(),
    ]);

  return NextResponse.json({
    institutionProfile,
    institutionCourses,
    institutionRooms,
    viewer: {
      id: viewer.id,
      name: viewer.name || "",
      email: viewer.email || "",
      role: viewer.role,
      memberships,
      studentRollNo,
    },
    myStudentClearance,
    clearances: ownOnly(clearances),
    gatePasses: ownOnly(gatePassesRaw).map((g) => ({
      ...g,
      createdAt: g.createdAt.toISOString(),
    })),
    myGatePasses: myGatePasses.map((g) => ({
      ...g,
      createdAt: g.createdAt.toISOString(),
    })),
    roomAllocations: roomAllocationsRaw.map((r) => ({
      ...r,
      createdAt: r.createdAt.toISOString(),
    })),
    roomConflicts,
    placementDrives: placementDrives.map((d) => ({
      ...d,
      eligibleRollNos: ownRolls(d.eligibleRollNos),
      appliedRollNos: ownRolls(d.appliedRollNos),
    })),
    certificates: ownOnly(certificatesRaw).map((c) => ({
      ...c,
      issuedAt: c.issuedAt.toISOString(),
    })),
    myCertificates: myCertificates.map((c) => ({
      ...c,
      issuedAt: c.issuedAt.toISOString(),
    })),
    ugcTickets,
  });
}

const STUDENT_ACTIONS = new Set([
  "requestClearanceReview",
  "createGatePass",
  "applyPlacementDrive",
  "requestCertificate",
  "submitUgcGrievance",
  "escalateToOmbudsperson",
]);

export async function POST(req: Request) {
  const viewer = await getOpsViewer();
  if (!viewer) return unauthorized();

  await ensurePhase10Initialized();
  const body = await req.json().catch(() => ({}));
  const action = String(body.action || "");

  // Students get a small self-service allowlist, always acting as themselves:
  // the roll number comes from their own profile, never from the request body.
  if (viewer.isStudent) {
    if (!STUDENT_ACTIONS.has(action)) return forbidden();
    if (!viewer.rollNo) {
      return forbidden("Your account has no student profile yet.");
    }
    body.rollNo = viewer.rollNo;
  }

  const actorName = viewer.name || viewer.email || "University Member";

  // 1. Update single student's No-Dues Clearance or Exam Hall/Seat
  if (action === "updateClearance") {
    const id = String(body.id || "");
    const existing = await prisma.noDuesClearance.findUnique({ where: { id } });
    if (!existing) {
      return NextResponse.json({ error: "Clearance record not found" }, { status: 404 });
    }

    // Enforce department-level RBAC per clearance column (Oversight always allowed)
    if (!viewer.isOversight) {
      if (body.accountsStatus !== undefined && !canOpsUnit(viewer, { codes: ["ACCT"] })) {
        return forbidden("Only Accounts & Finance (ACCT) can update fee clearance.");
      }
      if (body.libraryStatus !== undefined && !canOpsUnit(viewer, { codes: ["LIB"] })) {
        return forbidden("Only Library (LIB) can update library clearance.");
      }
      if (body.hostelStatus !== undefined && !canOpsUnit(viewer, { codes: ["HOSTB", "HOSTG"], types: ["SUPPORT_SERVICE"] })) {
        return forbidden("Only Hostel Wardens can update hostel clearance.");
      }
      if (body.labStatus !== undefined && !canOpsUnit(viewer, { types: ["ACADEMIC"] })) {
        return forbidden("Only Academic Department / Lab staff can update lab clearance.");
      }
      if (body.proctorStatus !== undefined && !canOpsUnit(viewer, { types: ["ACADEMIC"], codes: ["EXAM", "REG"] })) {
        return forbidden("Only Faculty Proctors, HoDs, or Exam Cell can update proctor status.");
      }
    }

    const updatedFields = {
      accountsStatus: body.accountsStatus ?? existing.accountsStatus,
      accountsNote:
        body.accountsNote !== undefined ? body.accountsNote : existing.accountsNote,
      libraryStatus: body.libraryStatus ?? existing.libraryStatus,
      libraryNote:
        body.libraryNote !== undefined ? body.libraryNote : existing.libraryNote,
      hostelStatus: body.hostelStatus ?? existing.hostelStatus,
      hostelNote:
        body.hostelNote !== undefined ? body.hostelNote : existing.hostelNote,
      labStatus: body.labStatus ?? existing.labStatus,
      labNote: body.labNote !== undefined ? body.labNote : existing.labNote,
      proctorStatus: body.proctorStatus ?? existing.proctorStatus,
      proctorNote:
        body.proctorNote !== undefined ? body.proctorNote : existing.proctorNote,
      examHall: body.examHall ?? existing.examHall,
      examSeat: body.examSeat ?? existing.examSeat,
      examDate: body.examDate ?? existing.examDate,
      examSitting: body.examSitting ?? existing.examSitting,
    };

    const computedAdmit =
      body.admitCardStatus === "PROVISIONAL"
        ? "PROVISIONAL"
        : computeAdmitCardStatus(updatedFields);

    const updated = await prisma.noDuesClearance.update({
      where: { id },
      data: {
        ...updatedFields,
        admitCardStatus: computedAdmit,
        reviewRequested: false,
        updatedBy: actorName,
      },
    });

    await prisma.studentProfile
      .update({
        where: { rollNo: existing.rollNo },
        data: {
          examHall: updated.examHall,
          examSeat: updated.examSeat,
          examDate: updated.examDate,
          examSitting: updated.examSitting,
          admitCardIssued:
            computedAdmit === "UNLOCKED" || computedAdmit === "PROVISIONAL",
        },
      })
      .catch(() => {});

    return NextResponse.json({ clearance: updated });
  }

  // 2. 1-Click Bulk Clear a department across all (or filtered) students
  if (action === "bulkClearDepartment") {
    const departmentField = String(body.departmentField || "libraryStatus");
    const allowedFields = [
      "accountsStatus",
      "libraryStatus",
      "hostelStatus",
      "labStatus",
      "proctorStatus",
    ];
    if (!allowedFields.includes(departmentField)) {
      return NextResponse.json({ error: "Invalid department field" }, { status: 400 });
    }

    const fieldUnitCheck: Record<string, boolean> = {
      accountsStatus: canOpsUnit(viewer, { codes: ["ACCT"] }),
      libraryStatus: canOpsUnit(viewer, { codes: ["LIB"] }),
      hostelStatus: canOpsUnit(viewer, { codes: ["HOSTB", "HOSTG"], types: ["SUPPORT_SERVICE"] }),
      labStatus: canOpsUnit(viewer, { types: ["ACADEMIC"] }),
      proctorStatus: canOpsUnit(viewer, { types: ["ACADEMIC"], codes: ["EXAM", "REG"] }),
    };
    if (!fieldUnitCheck[departmentField]) {
      return forbidden("You can only bulk-clear dues belonging to your own department.");
    }

    const branchCode = body.branchCode && body.branchCode !== "ALL" ? String(body.branchCode) : undefined;
    const allRows = await prisma.noDuesClearance.findMany({
      where: branchCode ? { branchCode } : {},
    });

    for (const row of allRows) {
      const nextState = {
        accountsStatus:
          departmentField === "accountsStatus" ? "CLEARED" : row.accountsStatus,
        libraryStatus:
          departmentField === "libraryStatus" ? "CLEARED" : row.libraryStatus,
        hostelStatus:
          departmentField === "hostelStatus" ? "CLEARED" : row.hostelStatus,
        labStatus: departmentField === "labStatus" ? "CLEARED" : row.labStatus,
        proctorStatus:
          departmentField === "proctorStatus" ? "CLEARED" : row.proctorStatus,
      };
      const admit = computeAdmitCardStatus(nextState);
      await prisma.noDuesClearance.update({
        where: { id: row.id },
        data: {
          ...nextState,
          admitCardStatus: admit,
          updatedBy: actorName,
        },
      });
    }

    return NextResponse.json({ clearedCount: allRows.length });
  }

  // 3. Student requests clearance review on their No-Dues card
  if (action === "requestClearanceReview") {
    const rollNo = String(body.rollNo || "2301020001");
    const note = String(body.note || "Cleared pending dues; requesting verification for Admit Card unlock.");
    const updated = await prisma.noDuesClearance.updateMany({
      where: { rollNo },
      data: {
        reviewRequested: true,
        reviewNote: note,
      },
    });
    return NextResponse.json({ ok: true, count: updated.count });
  }

  // 4. Sync No-Dues Matrix to Collaborative Inter-Department Airtable
  if (action === "syncNoDuesToAirtable") {
    const rowsData = await prisma.noDuesClearance.findMany({
      orderBy: { rollNo: "asc" },
    });
    const units = await prisma.unit.findMany({ where: { isActive: true } });
    const examUnit = units.find((u) => u.code === "EXAM") || units[0];
    const adminUser = await prisma.user.findUnique({ where: { id: viewer.id } });

    if (!adminUser) {
      return NextResponse.json({ error: "No user found" }, { status: 400 });
    }

    const columns = [
      { id: "col-roll", name: "Roll No", type: "text" },
      { id: "col-name", name: "Student Name", type: "text" },
      { id: "col-branch", name: "Branch", type: "select", options: ["CSE", "AIML", "ECE", "EEE", "ME"] },
      { id: "col-sem", name: "Semester", type: "text" },
      { id: "col-acct", name: "Accounts (ACCT)", type: "select", options: ["CLEARED", "PENDING", "HOLD"] },
      { id: "col-lib", name: "Library (LIB)", type: "select", options: ["CLEARED", "PENDING", "HOLD"] },
      { id: "col-hostel", name: "Hostel", type: "select", options: ["CLEARED", "PENDING", "HOLD"] },
      { id: "col-lab", name: "Dept Labs", type: "select", options: ["CLEARED", "PENDING", "HOLD"] },
      { id: "col-proctor", name: "Proctor", type: "select", options: ["CLEARED", "PENDING", "HOLD"] },
      { id: "col-hall", name: "Exam Hall & Seat", type: "text" },
      { id: "col-admit", name: "Admit Card Unlocked", type: "checkbox" },
    ];

    const airtableRows = rowsData.map((r, idx) => ({
      id: `nd-${idx + 1}`,
      cells: {
        "col-roll": r.rollNo,
        "col-name": r.studentName,
        "col-branch": r.branchCode,
        "col-sem": `Sem ${r.semester}`,
        "col-acct": r.accountsStatus,
        "col-lib": r.libraryStatus,
        "col-hostel": r.hostelStatus,
        "col-lab": r.labStatus,
        "col-proctor": r.proctorStatus,
        "col-hall": `${r.examHall} (${r.examSeat})`,
        "col-admit": r.admitCardStatus === "UNLOCKED" || r.admitCardStatus === "PROVISIONAL",
      },
    }));

    const table = await prisma.sharedDataTable.create({
      data: {
        title: "Odd Sem 2026-27 — Live Multi-Dept No-Dues & Admit Card Clearance Sheet",
        subtitle: "Synced from University Operations Hub · Collaborative across EXAM, ACCT, LIB, HOSTB & CSE",
        ownerUnitId: examUnit?.id ?? null,
        createdById: adminUser.id,
        lastEditedById: adminUser.id,
        lastEditedByName: actorName,
        lastEditedUnitCode: "EXAM",
        columns,
        rows: airtableRows,
        groupByColId: "col-branch",
        subGroupByColId: "col-acct",
        sortColId: "col-roll",
        sortDir: "asc",
        isInstitutionWide: true,
        editLogs: {
          create: {
            actorId: adminUser.id,
            actorName,
            unitCode: "EXAM",
            summary: `Synced ${airtableRows.length} student No-Dues & Hall Ticket records to Inter-Department Airtable`,
            version: 1,
          },
        },
      },
    });

    return NextResponse.json({ tableId: table.id, title: table.title });
  }

  // 5. Student creates a Leave / Hostel Out-Pass / Medical Condonation request
  if (action === "createGatePass") {
    const rollNo = String(body.rollNo || "2301020001").trim();
    const student = await prisma.studentProfile.findUnique({
      where: { rollNo },
      include: { user: true, branch: true },
    });

    const passNo = `GP-2026-${String(Math.floor(10000 + Math.random() * 89999))}`;
    const created = await prisma.gatePassRequest.create({
      data: {
        passNo,
        studentId: student?.userId || viewer.id,
        rollNo,
        studentName: student?.user.name || String(body.studentName || "Aarav Sharma"),
        branchCode: student?.branch.code || "CSE",
        semester: student?.currentSemester || 5,
        hostelName: student?.hostelName || String(body.hostelName || "Aryabhatta Boys Hostel"),
        hostelRoom: student?.hostelRoom || String(body.hostelRoom || "B-204"),
        passType: String(body.passType || "OVERNIGHT_HOSTEL"),
        reason: String(body.reason || "Family visit / Medical appointment"),
        destination: String(body.destination || "Bhubaneswar"),
        fromDate: String(body.fromDate || "2026-11-15"),
        toDate: String(body.toDate || "2026-11-17"),
        parentPhone: String(body.parentPhone || "+91-9864011223"),
        proctorStatus: "PENDING",
        wardenStatus: "PENDING",
      },
    });

    return NextResponse.json({ gatePass: created }, { status: 201 });
  }

  // 6. Proctor or Hostel Warden approves/rejects a Gate-Pass
  if (action === "decideGatePass") {
    const id = String(body.id || "");
    const stage = String(body.stage || "PROCTOR"); // "PROCTOR" | "WARDEN" | "BOTH"
    const decision = body.decision === "REJECTED" ? "REJECTED" : "APPROVED";
    const note = String(body.note || "").trim();

    if (stage === "BOTH" && !viewer.isOversight) {
      return forbidden("Dual Proctor + Warden override requires Leadership or Super Admin authority.");
    }
    if (stage === "PROCTOR" && !canOpsUnit(viewer, { types: ["ACADEMIC"], codes: ["REG"] })) {
      return forbidden("Only Faculty Proctors or Academic Heads can sign the Proctor stage.");
    }
    if (stage === "WARDEN" && !canOpsUnit(viewer, { codes: ["HOSTB", "HOSTG"], types: ["SUPPORT_SERVICE"] })) {
      return forbidden("Only Hostel Wardens can sign the Warden stage.");
    }

    const current = await prisma.gatePassRequest.findUnique({ where: { id } });
    if (!current) {
      return NextResponse.json({ error: "Gate-pass not found" }, { status: 404 });
    }

    const nextProctorStatus =
      stage === "PROCTOR" || stage === "BOTH" ? decision : current.proctorStatus;
    const nextWardenStatus =
      stage === "WARDEN" || stage === "BOTH" ? decision : current.wardenStatus;

    const qrCode =
      nextProctorStatus === "APPROVED" && nextWardenStatus === "APPROVED"
        ? `CGU-GATEPASS-${current.passNo}-VERIFIED`
        : null;

    const updated = await prisma.gatePassRequest.update({
      where: { id },
      data: {
        proctorStatus: nextProctorStatus,
        proctorBy:
          stage === "PROCTOR" || stage === "BOTH" ? actorName : current.proctorBy,
        proctorNote:
          stage === "PROCTOR" || stage === "BOTH"
            ? note || "Approved by Faculty Proctor"
            : current.proctorNote,
        wardenStatus: nextWardenStatus,
        wardenBy:
          stage === "WARDEN" || stage === "BOTH" ? actorName : current.wardenBy,
        wardenNote:
          stage === "WARDEN" || stage === "BOTH"
            ? note || "Approved by Hostel Warden"
            : current.wardenNote,
        securityQrCode: qrCode,
      },
    });

    return NextResponse.json({ gatePass: updated });
  }

  // 7. Create or Reassign a Campus Room Allocation (Conflict Guard)
  if (action === "createRoomAllocation") {
    const roomNo = String(body.roomNo || "").trim().toUpperCase();
    const date = String(body.date || "26.10.2026").trim();
    const timeSlot = String(body.timeSlot || "10:00 AM - 12:00 Noon").trim();

    if (!roomNo) {
      return NextResponse.json({ error: "Room number is required" }, { status: 400 });
    }

    const [existingConflict, examConflict] = await Promise.all([
      prisma.roomAllocation.findFirst({
        where: { roomNo, date, timeSlot },
      }),
      prisma.examRoomRequisition
        .findFirst({
          where: { roomNo, examDate: date, timeSlot },
        })
        .catch(() => null),
    ]);

    if ((existingConflict || examConflict) && !body.allowOverride) {
      const reason = examConflict
        ? `SmartSeat Exam Conflict! ${roomNo} is requisitioned under ${examConflict.pnrNo} (${examConflict.eventTitle}) on ${date} (${timeSlot}).`
        : `Room Conflict Detected! ${roomNo} is already booked on ${date} (${timeSlot}) by ${existingConflict!.unitCode} for "${existingConflict!.title}".`;
      return NextResponse.json(
        {
          conflict: true,
          error: reason,
          existingAllocation: existingConflict ?? examConflict,
        },
        { status: 409 }
      );
    }

    const created = await prisma.roomAllocation.create({
      data: {
        roomNo,
        building: String(body.building || "Academic Block"),
        capacity: Number(body.capacity || 60),
        date,
        timeSlot,
        purpose: String(body.purpose || "EXAM_SITTING"),
        title: String(body.title || "Department Session"),
        unitCode: String(body.unitCode || "EXAM"),
        bookedBy: actorName,
        studentCount: Number(body.studentCount || 30),
      },
    });

    return NextResponse.json({ allocation: created }, { status: 201 });
  }

  if (action === "resolveRoomConflict") {
    const id = String(body.id || "");
    const newRoomNo = String(body.newRoomNo || "NB-205").trim().toUpperCase();
    const newTimeSlot = body.newTimeSlot ? String(body.newTimeSlot).trim() : undefined;

    const updated = await prisma.roomAllocation.update({
      where: { id },
      data: {
        roomNo: newRoomNo,
        ...(newTimeSlot ? { timeSlot: newTimeSlot } : {}),
      },
    });
    return NextResponse.json({ allocation: updated });
  }

  // 8. Placement Drive: Create, Apply, or Export Shortlist to Airtable Studio
  if (action === "createPlacementDrive") {
    if (!canOpsUnit(viewer, { codes: ["TNP", "REG"], types: ["ACADEMIC"] })) {
      return forbidden("Only Training & Placement (TNP), Registrar, or Academic Heads can create placement drives.");
    }
    const companyName = String(body.companyName || "New Recruiting Partner").trim();
    const roleTitle = String(body.roleTitle || "Software Development Engineer").trim();
    const packageCtc = String(body.packageCtc || "8.0 LPA").trim();
    const driveDate = String(body.driveDate || "2026-12-10").trim();
    const venueRoom = String(body.venueRoom || "TNP Auditorium").trim();
    const minCgpa = Number(body.minCgpa || 7.0);
    const maxBacklogs = Number(body.maxBacklogs ?? 0);
    const minAttendance = Number(body.minAttendance || 75);
    const eligibleBranches = Array.isArray(body.eligibleBranches)
      ? body.eligibleBranches
      : ["CSE", "AIML", "ECE"];

    const created = await prisma.placementDrive.create({
      data: {
        companyName,
        roleTitle,
        packageCtc,
        driveDate,
        venueRoom,
        minCgpa,
        maxBacklogs,
        minAttendance,
        eligibleBranches,
        eligibleSemester: Number(body.eligibleSemester || 5),
        status: "OPEN",
        appliedRollNos: [],
      },
    });

    // Sync into PlacementDriveHub so Results & Placement Hub sees the same drive!
    const parsedLpa = parseFloat(packageCtc.replace(/[^0-9.]/g, "")) || 8.0;
    const driveCode = `TNP-2026-${companyName.replace(/[^A-Za-z0-9]/g, "").slice(0, 6).toUpperCase()}-${created.id.slice(-3).toUpperCase()}`;
    await prisma.$executeRawUnsafe(
      `INSERT INTO "PlacementDriveHub" ("id", "driveCode", "companyName", "roleTitle", "packageLpa", "driveDate", "venueRoom", "minCgpa", "maxBacklogs", "minAttendancePct", "requireNoDuesClear", "eligibleCourses", "status")
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,true,$11,'OPEN_FOR_SHORTLIST')
       ON CONFLICT ("driveCode") DO NOTHING`,
      `tp-${created.id.slice(-8)}`,
      driveCode,
      companyName,
      roleTitle,
      parsedLpa,
      driveDate,
      venueRoom,
      minCgpa,
      maxBacklogs,
      minAttendance,
      eligibleBranches.join(",")
    ).catch(() => {});

    return NextResponse.json({ drive: created }, { status: 201 });
  }

  if (action === "applyPlacementDrive") {
    const driveId = String(body.driveId || "");
    const rollNo = String(body.rollNo || "2301020001");
    const drive = await prisma.placementDrive.findUnique({ where: { id: driveId } });
    if (!drive) {
      return NextResponse.json({ error: "Drive not found" }, { status: 404 });
    }
    const nextApplied = Array.from(new Set([...drive.appliedRollNos, rollNo]));
    const updated = await prisma.placementDrive.update({
      where: { id: driveId },
      data: { appliedRollNos: nextApplied },
    });
    return NextResponse.json({ drive: updated });
  }

  if (action === "exportPlacementToAirtable") {
    const driveId = String(body.driveId || "");
    const drive = await prisma.placementDrive.findUnique({ where: { id: driveId } });
    if (!drive) {
      return NextResponse.json({ error: "Drive not found" }, { status: 404 });
    }

    const profiles = await prisma.studentProfile.findMany({
      include: { user: true, branch: true },
      orderBy: { rollNo: "asc" },
    });
    const attList = await prisma.attendanceSummary.findMany();
    const attMap = new Map(attList.map((a) => [a.studentId, a.percentage]));

    const eligible = profiles.filter((p) => {
      const att = attMap.get(p.userId) ?? 85;
      return (
        p.cgpa >= drive.minCgpa &&
        p.activeBacklogs <= drive.maxBacklogs &&
        att >= drive.minAttendance &&
        (drive.eligibleBranches.length === 0 ||
          drive.eligibleBranches.includes(p.branch.code))
      );
    });

    const units = await prisma.unit.findMany({ where: { isActive: true } });
    const tnpUnit = units.find((u) => u.code === "TNP") || units[0];
    const adminUser = await prisma.user.findUnique({ where: { id: viewer.id } });

    if (!adminUser) {
      return NextResponse.json({ error: "No user found" }, { status: 400 });
    }

    const columns = [
      { id: "col-roll", name: "Roll No", type: "text" },
      { id: "col-name", name: "Student Name", type: "text" },
      { id: "col-branch", name: "Branch", type: "select", options: ["CSE", "AIML", "ECE", "EEE", "ME"] },
      { id: "col-cgpa", name: "CGPA", type: "number" },
      { id: "col-backlogs", name: "Active Backlogs", type: "number" },
      { id: "col-att", name: "Attendance %", type: "number" },
      { id: "col-applied", name: "Applied Status", type: "select", options: ["Applied", "Eligible - Invited", "Shortlisted Round 1"] },
      { id: "col-panel", name: "Interview Panel Room", type: "text" },
    ];

    const rows = eligible.map((p, idx) => ({
      id: `tnp-${idx + 1}`,
      cells: {
        "col-roll": p.rollNo,
        "col-name": p.user.name,
        "col-branch": p.branch.code,
        "col-cgpa": p.cgpa,
        "col-backlogs": p.activeBacklogs,
        "col-att": attMap.get(p.userId) ?? 85,
        "col-applied": drive.appliedRollNos.includes(p.rollNo)
          ? "Applied"
          : "Eligible - Invited",
        "col-panel": drive.venueRoom,
      },
    }));

    const table = await prisma.sharedDataTable.create({
      data: {
        title: `[TNP Shortlist] ${drive.companyName} (${drive.packageCtc}) — Eligible Cohort`,
        subtitle: `Filter: CGPA >= ${drive.minCgpa}, Backlogs <= ${drive.maxBacklogs}, Attendance >= ${drive.minAttendance}%`,
        ownerUnitId: tnpUnit?.id ?? null,
        createdById: adminUser.id,
        lastEditedById: adminUser.id,
        lastEditedByName: actorName,
        lastEditedUnitCode: "TNP",
        columns,
        rows,
        groupByColId: "col-branch",
        subGroupByColId: "col-applied",
        sortColId: "col-cgpa",
        sortDir: "desc",
        isInstitutionWide: true,
        editLogs: {
          create: {
            actorId: adminUser.id,
            actorName,
            unitCode: "TNP",
            summary: `Shortlisted ${rows.length} eligible students for ${drive.companyName} and published to departments`,
            version: 1,
          },
        },
      },
    });

    return NextResponse.json({
      tableId: table.id,
      title: table.title,
      shortlistedCount: rows.length,
    });
  }

  // 9. Request or Issue Official Certificate (Smart Auto-Issue for cleared routine certs; Registrar Sign-off for Migration/Character or pending dues)
  if (action === "requestCertificate") {
    const rollNo = String(body.rollNo || "2301020001");
    const certType = String(body.certType || "BONAFIDE").toUpperCase();
    const purpose = String(
      body.purpose || "Internship / Scholarship / Bank Loan Verification"
    );
    const [sp, nd] = await Promise.all([
      prisma.studentProfile.findUnique({
        where: { rollNo },
        include: { user: true, branch: true },
      }),
      prisma.noDuesClearance.findFirst({ where: { rollNo } }),
    ]);

    const allCleared =
      !!nd &&
      nd.accountsStatus === "CLEARED" &&
      nd.libraryStatus === "CLEARED" &&
      nd.hostelStatus === "CLEARED" &&
      nd.labStatus === "CLEARED" &&
      nd.proctorStatus === "CLEARED";

    const isRoutineCert = certType === "BONAFIDE" || certType === "INTERNSHIP_NOC";
    const canAutoIssue =
      (!viewer.isStudent && canOpsUnit(viewer, { codes: ["REG", "EXAM"] })) ||
      (isRoutineCert && allCleared);

    const seq = Math.floor(100 + Math.random() * 899);
    const certNo = `CGU/REG/${certType.slice(0, 3)}/2026/${seq}`;
    const verifyCode = `CGU-${certType.slice(0, 3)}-${rollNo}-${seq}`;

    const cert = await prisma.officialCertificate.create({
      data: {
        certNo,
        studentId: sp?.userId || viewer.id,
        rollNo,
        studentName: sp?.user.name || nd?.studentName || "Aarav Sharma",
        branchCode: sp?.branch.code || nd?.branchCode || "CSE",
        semester: sp?.currentSemester || nd?.semester || 5,
        certType,
        purpose,
        status: canAutoIssue ? "ISSUED" : "PENDING",
        approvedBy: canAutoIssue
          ? viewer.isStudent
            ? "Registrar Autopilot (5/5 No-Dues Cleared)"
            : `${actorName} (Registrar / Records)`
          : null,
        verifyCode,
      },
    });

    return NextResponse.json(
      {
        certificate: cert,
        autoIssued: canAutoIssue,
        reason: canAutoIssue
          ? "Issued immediately via verified No-Dues clearance."
          : "Queued for 1-click Registrar sign-off (Migration/Character certificate or pending dues).",
      },
      { status: 201 }
    );
  }

  if (action === "decideCertificate") {
    if (!canOpsUnit(viewer, { codes: ["REG", "EXAM"] })) {
      return forbidden("Only Registrar (REG), Exam Cell (EXAM), or Leadership can release official certificates.");
    }
    const id = String(body.id || "");
    const decision = body.decision === "REJECTED" ? "REJECTED" : "ISSUED";
    const existing = await prisma.officialCertificate.findUnique({ where: { id } });
    if (!existing) {
      return NextResponse.json({ error: "Certificate request not found" }, { status: 404 });
    }
    const updated = await prisma.officialCertificate.update({
      where: { id },
      data: {
        status: decision,
        approvedBy: `${actorName} (${decision === "ISSUED" ? "Approved" : "Declined"})`,
      },
    });
    if (existing.studentId) {
      await notify(
        existing.studentId,
        {
          title:
            decision === "ISSUED"
              ? `Official ${existing.certType} Certificate Issued (${existing.certNo})`
              : `Certificate Request ${existing.certNo} Declined`,
          body:
            decision === "ISSUED"
              ? `Your QR-verified ${existing.certType} certificate has been signed by ${actorName}. View & print on /student.`
              : `Your ${existing.certType} request could not be issued. Please check your No-Dues status.`,
          url: "/student",
        },
        "HIGH"
      ).catch(() => {});
    }
    return NextResponse.json({ certificate: updated });
  }

  // 10. UGC e-Samadhaan Statutory Grievance / Anonymous Anti-Ragging & Ombudsperson Appeal
  if (action === "submitUgcGrievance") {
    const categoryCode = String(body.categoryCode || "GRIEVANCE"); // "RAGGING" | "HARASSMENT" | "GRIEVANCE"
    const isAnonymous = Boolean(body.isAnonymous);
    const titleInput = String(body.title || "Statutory Grievance Submission").trim();
    const bodyInput = String(body.body || "").trim();
    const rollNo = String(body.rollNo || "2301020001");

    const reqType =
      (await prisma.requestType.findUnique({ where: { code: categoryCode } })) ||
      (await prisma.requestType.findFirst());

    const sp = await prisma.studentProfile.findUnique({
      where: { rollNo },
      include: { user: true },
    });
    const requesterId = viewer.id;

    if (!reqType || !requesterId) {
      return NextResponse.json(
        { error: "Request catalog not initialized" },
        { status: 400 }
      );
    }

    const slaHours =
      categoryCode === "RAGGING" || categoryCode === "HARASSMENT"
        ? 24
        : 20 * 24; // 20 working days per UGC e-Samadhaan

    const created = await prisma.$transaction(async (tx) => {
      const ticketNo = await generateTicketNo(tx);
      const finalTitle = isAnonymous ? `[ANONYMOUS] ${titleInput}` : titleInput;
      const reqRow = await tx.request.create({
        data: {
          ticketNo,
          typeId: reqType.id,
          requesterId,
          ownerUnitId: reqType.ownerUnitId,
          status: "SUBMITTED",
          priority:
            categoryCode === "RAGGING" || categoryCode === "HARASSMENT"
              ? "URGENT"
              : "HIGH",
          title: finalTitle,
          body: bodyInput,
          isConfidential:
            isAnonymous ||
            reqType.isConfidential ||
            categoryCode === "RAGGING" ||
            categoryCode === "HARASSMENT",
          slaDueAt: new Date(Date.now() + slaHours * 3600 * 1000),
        },
      });

      await logRequestEvent(tx, reqRow.id, {
        type: "CREATED",
        message: isAnonymous
          ? `Filed via UGC e-Samadhaan Anonymous Whistleblower Shield (Identity masked from department clerks; routed to Statutory Committee with ${slaHours}h SLA).`
          : `Filed under UGC Student Grievance Redressal Regulations (${slaHours}h statutory SLA).`,
        actorName: isAnonymous ? "Anonymous Student" : actorName,
        visibility: "PUBLIC",
      });

      return reqRow;
    });

    return NextResponse.json({ ticket: created }, { status: 201 });
  }

  if (action === "escalateToOmbudsperson") {
    const requestId = String(body.requestId || "");
    const reason = String(
      body.reason ||
        "Escalated to Student Grievance Redressal Committee (SGRC) & University Ombudsperson under UGC Regulations 2023."
    );
    const reqRow = await prisma.request.findUnique({ where: { id: requestId } });
    // A student may only escalate their own ticket.
    if (!reqRow || (viewer.isStudent && reqRow.requesterId !== viewer.id)) {
      return NextResponse.json({ error: "Ticket not found" }, { status: 404 });
    }

    const updated = await prisma.request.update({
      where: { id: requestId },
      data: {
        isEscalated: true,
        escalatedAt: new Date(),
        priority: "URGENT",
      },
    });

    await logRequestEvent(prisma, requestId, {
      type: "ESCALATED",
      message: `⚖️ APPELLATE ESCALATION TO OMBUDSPERSON & SGRC: ${reason}`,
      actorName,
      visibility: "PUBLIC",
    });

    await notify(
      reqRow.requesterId,
      {
        title: `Ticket ${reqRow.ticketNo} Escalated to University Ombudsperson`,
        body: reason,
        url: `/student/requests/${reqRow.id}`,
      },
      "HIGH"
    ).catch(() => {});

    return NextResponse.json({ ticket: updated });
  }

  return NextResponse.json({ error: "Unknown action" }, { status: 400 });
}
