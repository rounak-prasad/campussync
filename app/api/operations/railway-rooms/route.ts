import { NextResponse } from "next/server";
import { getOpsViewer, unauthorized, forbidden } from "@/lib/ops-auth";
import { prisma } from "@/lib/prisma";
import {
  ensureMasterTablesExist,
  getAllInstitutionCourses,
  getAllInstitutionSubjects,
  getAllRoomBlueprints,
  upsertRoomBlueprintRecord,
  deleteRoomBlueprintRecord,
} from "@/lib/institution-registry";

export const dynamic = "force-dynamic";

const DEFAULT_DAYS = [
  "MONDAY",
  "TUESDAY",
  "WEDNESDAY",
  "THURSDAY",
  "FRIDAY",
  "SATURDAY",
];

const DEFAULT_PERIODS = [
  "09:00 AM - 10:00 AM",
  "10:00 AM - 12:00 Noon",
  "02:00 PM - 04:00 PM",
];

interface SeatCell {
  benchNo: number;
  columnIndex: number;
  rowIndex: number;
  seatPos: string;
  seatCode: string;
  status: "CNF" | "VACANT_BUFFER";
  cohortLabel: string | null;
  subjectCode: string | null;
  rollNo: string | null;
  pnr: string | null;
}

const SEAT_LETTERS = ["A", "B", "C", "D", "E", "F", "G", "H"];

function buildCustomBenchSeatMap(opts: {
  roomNo: string;
  benchColumns: number;
  benchesPerColumn: number;
  seatsPerBench: number;
  courseA: string;
  subjectA: string;
  rollStartA: string;
  countA: number;
  courseB?: string | null;
  subjectB?: string | null;
  rollStartB?: string | null;
  countB?: number;
}): SeatCell[] {
  const seats: SeatCell[] = [];
  const totalBenches = Math.max(1, opts.benchColumns * opts.benchesPerColumn);
  const seatsPerBench = Math.min(8, Math.max(1, opts.seatsPerBench));

  const prefixA = opts.rollStartA.slice(0, -3) || "2601020";
  const startNumA = parseInt(opts.rollStartA.slice(-3) || "1", 10) || 1;

  const hasB = Boolean(opts.courseB && (opts.countB ?? 0) > 0);
  const prefixB = (opts.rollStartB || "2401040001").slice(0, -3) || "2401040";
  const startNumB =
    parseInt((opts.rollStartB || "2401040001").slice(-3) || "1", 10) || 1;

  let assignedA = 0;
  let assignedB = 0;

  for (let bench = 1; bench <= totalBenches; bench++) {
    const colIdx = ((bench - 1) % opts.benchColumns) + 1;
    const rowIdx = Math.floor((bench - 1) / opts.benchColumns) + 1;

    for (let sIdx = 0; sIdx < seatsPerBench; sIdx++) {
      const pos = SEAT_LETTERS[sIdx] || `S${sIdx + 1}`;
      const seatCode = `B${bench}-${pos}`;
      const isSlotA = seatsPerBench === 1 ? true : sIdx % 2 === 0;

      if (isSlotA) {
        if (assignedA < opts.countA) {
          assignedA++;
          const rollNo = `${prefixA}${String(startNumA + assignedA - 1).padStart(3, "0")}`;
          seats.push({
            benchNo: bench,
            columnIndex: colIdx,
            rowIndex: rowIdx,
            seatPos: pos,
            seatCode,
            status: "CNF",
            cohortLabel: opts.courseA,
            subjectCode: opts.subjectA,
            rollNo,
            pnr: `SEAT/${opts.roomNo}/${seatCode}`,
          });
        } else {
          seats.push({
            benchNo: bench,
            columnIndex: colIdx,
            rowIndex: rowIdx,
            seatPos: pos,
            seatCode,
            status: "VACANT_BUFFER",
            cohortLabel: null,
            subjectCode: null,
            rollNo: null,
            pnr: null,
          });
        }
      } else {
        if (hasB && assignedB < (opts.countB ?? 0)) {
          assignedB++;
          const rollNo = `${prefixB}${String(startNumB + assignedB - 1).padStart(3, "0")}`;
          seats.push({
            benchNo: bench,
            columnIndex: colIdx,
            rowIndex: rowIdx,
            seatPos: pos,
            seatCode,
            status: "CNF",
            cohortLabel: opts.courseB || "Cohort B",
            subjectCode: opts.subjectB || "EXAM-B",
            rollNo,
            pnr: `SEAT/${opts.roomNo}/${seatCode}`,
          });
        } else {
          seats.push({
            benchNo: bench,
            columnIndex: colIdx,
            rowIndex: rowIdx,
            seatPos: pos,
            seatCode,
            status: "VACANT_BUFFER",
            cohortLabel: null,
            subjectCode: null,
            rollNo: null,
            pnr: null,
          });
        }
      }
    }
  }

  return seats;
}

interface RawTimetableSlot {
  id: string;
  courseCode: string;
  courseName: string;
  semester: number;
  groupNo: number;
  studentCount: number;
  dayOfWeek: string;
  timeSlot: string;
  subjectCode: string;
  subjectName: string;
  facultyName: string;
  homeRoomNo: string;
  building: string;
  status: string;
  confirmedBy: string | null;
}

interface RawExamRequisition {
  id: string;
  pnrNo: string;
  eventTitle: string;
  eventType: string;
  examDate: string;
  dayOfWeek: string;
  timeSlot: string;
  roomNo: string;
  building: string;
  roomCapacity: number;
  bookedCourseA: string;
  bookedSubjectA: string;
  bookedRollStartA: string;
  bookedRollEndA: string;
  bookedCountA: number;
  bookedCourseB: string | null;
  bookedSubjectB: string | null;
  bookedRollStartB: string | null;
  bookedRollEndB: string | null;
  bookedCountB: number;
  displacedCourse: string | null;
  displacedSubject: string | null;
  displacedAction: string;
  shiftedToRoomNo: string | null;
  seatMapJson: SeatCell[];
  bookedBy: string;
}

async function ensureSmartSeatSeeded() {
  await ensureMasterTablesExist();
  try {
    const slotCountRes = await prisma.$queryRawUnsafe<{ count: bigint }[]>(
      `SELECT COUNT(*)::bigint as count FROM "GroupTimetableSlot"`
    );
    if (Number(slotCountRes[0]?.count || 0) > 0) return;

    const allSubjs = await getAllInstitutionSubjects();
    const cse1Pool = allSubjs.filter(
      (s) => s.courseCode === "CSE" && s.semester === 1
    );

    // Seed CSE Sem 1 Groups 1..10
    for (let g = 1; g <= 10; g++) {
      const homeRoom = `NB-${100 + g}`;
      await prisma.$executeRawUnsafe(
        `INSERT INTO "GroupTimetableConfig" ("id", "courseCode", "courseName", "semester", "groupNo", "homeRoomNo", "daysJson", "periodsJson", "status", "updatedBy")
         VALUES ($1, 'CSE', 'B.Tech - Computer Science & Engineering', 1, $2, $3, $4::jsonb, $5::jsonb, 'CONFIRMED', 'Prof. I. Sheikh (HoD CSE)')
         ON CONFLICT ("courseCode", "semester", "groupNo") DO NOTHING`,
        `cfg-cse-1-${g}`,
        g,
        homeRoom,
        JSON.stringify(DEFAULT_DAYS),
        JSON.stringify(DEFAULT_PERIODS)
      );

      for (let dIdx = 0; dIdx < DEFAULT_DAYS.length; dIdx++) {
        const day = DEFAULT_DAYS[dIdx];
        for (let sIdx = 0; sIdx < DEFAULT_PERIODS.length; sIdx++) {
          const slot = DEFAULT_PERIODS[sIdx];
          const subj =
            cse1Pool[(g + dIdx * 2 + sIdx) % Math.max(1, cse1Pool.length)] || {
              subjectCode: "CS101",
              subjectName: "Programming for Problem Solving",
              facultyName: "Prof. R. K. Sharma",
            };
          await prisma.$executeRawUnsafe(
            `INSERT INTO "GroupTimetableSlot" ("id", "courseCode", "courseName", "semester", "groupNo", "studentCount", "dayOfWeek", "timeSlot", "subjectCode", "subjectName", "facultyName", "homeRoomNo", "building", "status", "confirmedBy")
             VALUES ($1, 'CSE', 'B.Tech - Computer Science & Engineering', 1, $2, 60, $3, $4, $5, $6, $7, $8, 'New Academic Block', 'CONFIRMED', 'Prof. I. Sheikh')`,
            `slot-cse-1-${g}-${dIdx}-${sIdx}`,
            g,
            day,
            slot,
            subj.subjectCode,
            subj.subjectName,
            subj.facultyName,
            homeRoom
          );
        }
      }
    }

    // Seed initial Exam Room Allocations
    const seatMap1 = buildCustomBenchSeatMap({
      roomNo: "NB-101",
      benchColumns: 3,
      benchesPerColumn: 5,
      seatsPerBench: 4,
      courseA: "B.Tech CSE · Sem 1 · Group 1",
      subjectA: "CS101",
      rollStartA: "2601020001",
      countA: 30,
      courseB: "B.Tech ECE · Sem 3 · Group 1",
      subjectB: "EC201",
      rollStartB: "2401040001",
      countB: 30,
    });

    await prisma.$executeRawUnsafe(
      `INSERT INTO "ExamRoomRequisition" (
        "id", "pnrNo", "eventTitle", "eventType", "examDate", "dayOfWeek", "timeSlot",
        "roomNo", "building", "roomCapacity",
        "bookedCourseA", "bookedSubjectA", "bookedRollStartA", "bookedRollEndA", "bookedCountA",
        "bookedCourseB", "bookedSubjectB", "bookedRollStartB", "bookedRollEndB", "bookedCountB",
        "displacedCourse", "displacedSubject", "displacedAction", "shiftedToRoomNo", "seatMapJson", "bookedBy"
      ) VALUES (
        'req-init-nb101', 'ALLOC-EXAM-2610-NB101', 'Odd Semester Mid-Term Examination (1st Sitting)', 'EXAM',
        '26.10.2026', 'MONDAY', '10:00 AM - 12:00 Noon', 'NB-101', 'New Academic Block', 60,
        'B.Tech CSE · Sem 1 · Group 1', 'CS101 - Programming in C', '2601020001', '2601020030', 30,
        'B.Tech ECE · Sem 3 · Group 1', 'EC201 - Signals & Systems', '2401040001', '2401040030', 30,
        'B.Tech - CSE · Sem 1 · Group 1 (Regular Class)', 'MA101 — Engineering Calculus (Dr. S. Pattnaik)',
        'SHIFTED_TO_VACANT', 'BS-001', $1::jsonb, 'Dr. R. Mehta (Controller of Examinations)'
      ) ON CONFLICT ("pnrNo") DO NOTHING`,
      JSON.stringify(seatMap1)
    );
  } catch (err) {
    console.warn("ensureSmartSeatSeeded warning:", err);
  }
}

export async function GET(req: Request) {
  const viewer = await getOpsViewer();
  if (!viewer) return unauthorized();

  await ensureSmartSeatSeeded();

  const url = new URL(req.url);
  const courseCode = (url.searchParams.get("courseCode") || "CSE").toUpperCase();
  const semester = Number(url.searchParams.get("semester") || "1");
  const groupNo = Number(url.searchParams.get("groupNo") || "1");
  const queryDate = url.searchParams.get("date") || "26.10.2026";
  const queryDay = url.searchParams.get("dayOfWeek") || "MONDAY";
  const querySlot = url.searchParams.get("timeSlot") || "10:00 AM - 12:00 Noon";
  // A student can only look up their own seat ticket.
  const studentRollNo = viewer.isStudent
    ? viewer.rollNo ?? ""
    : url.searchParams.get("rollNo") || "2601020001";

  const [
    blueprints,
    institutionCourses,
    institutionSubjects,
    allTimetableSlots,
    groupConfigs,
    requisitions,
  ] = await Promise.all([
    getAllRoomBlueprints(),
    getAllInstitutionCourses(),
    getAllInstitutionSubjects(),
    prisma.$queryRawUnsafe<RawTimetableSlot[]>(
      `SELECT * FROM "GroupTimetableSlot" ORDER BY "courseCode" ASC, "semester" ASC, "groupNo" ASC`
    ),
    prisma.$queryRawUnsafe<
      {
        courseCode: string;
        semester: number;
        groupNo: number;
        homeRoomNo: string;
        daysJson: string[];
        periodsJson: string[];
      }[]
    >(
      `SELECT "courseCode", "semester", "groupNo", "homeRoomNo", "daysJson", "periodsJson"
       FROM "GroupTimetableConfig"
       WHERE "courseCode" = $1 AND "semester" = $2 AND "groupNo" = $3 LIMIT 1`,
      courseCode,
      semester,
      groupNo
    ),
    prisma.$queryRawUnsafe<RawExamRequisition[]>(
      `SELECT * FROM "ExamRoomRequisition" ORDER BY "createdAt" DESC`
    ),
  ]);

  const groupConfig = groupConfigs[0] || null;
  const matchedCourseMeta = institutionCourses.find(
    (c) => c.code === courseCode
  );

  // Build cohorts summary across all institution courses
  const cohortSummaryMap = new Map<
    string,
    {
      courseCode: string;
      courseName: string;
      semester: number;
      groups: number[];
      status: string;
      confirmedBy: string | null;
    }
  >();

  for (const c of institutionCourses) {
    const groupsArr = Array.from(
      { length: Math.max(1, c.groupsPerSemester) },
      (_, i) => i + 1
    );
    cohortSummaryMap.set(`${c.code}_${semester}`, {
      courseCode: c.code,
      courseName: c.name,
      semester,
      groups: groupsArr,
      status: "CONFIRMED",
      confirmedBy: "Institution Master Registry",
    });
  }

  for (const s of allTimetableSlots) {
    const key = `${s.courseCode}_${s.semester}`;
    const existing = cohortSummaryMap.get(key) || {
      courseCode: s.courseCode,
      courseName: s.courseName,
      semester: s.semester,
      groups: [],
      status: s.status,
      confirmedBy: s.confirmedBy,
    };
    if (!existing.groups.includes(s.groupNo)) {
      existing.groups.push(s.groupNo);
    }
    cohortSummaryMap.set(key, existing);
  }

  const rawGroupSlots = allTimetableSlots.filter(
    (s) =>
      s.courseCode === courseCode &&
      Number(s.semester) === semester &&
      Number(s.groupNo) === groupNo
  );

  const activeDays =
    Array.isArray(groupConfig?.daysJson) && groupConfig.daysJson.length > 0
      ? groupConfig.daysJson
      : DEFAULT_DAYS;

  const activePeriods =
    Array.isArray(groupConfig?.periodsJson) && groupConfig.periodsJson.length > 0
      ? groupConfig.periodsJson
      : DEFAULT_PERIODS;

  const groupTimetable = rawGroupSlots.map((slot) => {
    const reqMatch = requisitions.find(
      (r) =>
        r.roomNo === slot.homeRoomNo &&
        r.dayOfWeek === slot.dayOfWeek &&
        r.timeSlot === slot.timeSlot
    );
    return {
      ...slot,
      liveOverride: reqMatch
        ? {
            pnrNo: reqMatch.pnrNo,
            eventTitle: reqMatch.eventTitle,
            examDate: reqMatch.examDate,
            action: reqMatch.displacedAction,
            shiftedToRoomNo: reqMatch.shiftedToRoomNo,
            examOccupant: `${reqMatch.bookedCourseA} (${reqMatch.bookedSubjectA})`,
          }
        : null,
    };
  });

  // Room Availability Matrix from CampusRoomBlueprint database
  const slotsAtQueryTime = allTimetableSlots.filter(
    (s) => s.dayOfWeek === queryDay && s.timeSlot === querySlot
  );
  const reqsAtQueryTime = requisitions.filter(
    (r) => r.examDate === queryDate && r.timeSlot === querySlot
  );

  const shiftedTargetMap = new Map<string, RawExamRequisition>();
  for (const r of reqsAtQueryTime) {
    if (r.displacedAction === "SHIFTED_TO_VACANT" && r.shiftedToRoomNo) {
      shiftedTargetMap.set(r.shiftedToRoomNo, r);
    }
  }

  const roomAvailabilityMatrix = blueprints.map((bp) => {
    const regularSlot = slotsAtQueryTime.find(
      (s) => s.homeRoomNo === bp.roomNo
    );
    const examReq = reqsAtQueryTime.find((r) => r.roomNo === bp.roomNo);
    const shiftedIn = shiftedTargetMap.get(bp.roomNo);

    let railwayStatus:
      | "VACANT_AVAILABLE"
      | "OCCUPIED_REGULAR_CLASS"
      | "REQUISITIONED_FOR_EXAM"
      | "RESERVED_FOR_SHIFTED_CLASS" = "VACANT_AVAILABLE";

    if (examReq) {
      railwayStatus = "REQUISITIONED_FOR_EXAM";
    } else if (shiftedIn) {
      railwayStatus = "RESERVED_FOR_SHIFTED_CLASS";
    } else if (regularSlot) {
      railwayStatus = "OCCUPIED_REGULAR_CLASS";
    }

    return {
      id: bp.id,
      roomNo: bp.roomNo,
      building: bp.building,
      floor: bp.floor,
      roomType: bp.roomType,
      benchColumns: bp.benchColumns,
      benchesPerColumn: bp.benchesPerColumn,
      benches: bp.totalBenches,
      seatsPerBench: bp.seatsPerBench,
      capacity: bp.totalCapacity,
      defaultRole: bp.notes || `${bp.roomType}`,
      railwayStatus,
      regularClass: regularSlot
        ? {
            courseCode: regularSlot.courseCode,
            courseName: regularSlot.courseName,
            semester: Number(regularSlot.semester),
            groupNo: Number(regularSlot.groupNo),
            subjectCode: regularSlot.subjectCode,
            subjectName: regularSlot.subjectName,
            facultyName: regularSlot.facultyName,
            timetableStatus: regularSlot.status,
          }
        : null,
      examRequisition: examReq || null,
      shiftedClassFrom: shiftedIn
        ? {
            fromRoomNo: shiftedIn.roomNo,
            displacedCourse: shiftedIn.displacedCourse,
            displacedSubject: shiftedIn.displacedSubject,
            examPnr: shiftedIn.pnrNo,
          }
        : null,
    };
  });

  // Lookup personal Exam Seat Reservation for `studentRollNo`
  let studentSeatTicket: {
    rollNo: string;
    pnr: string;
    eventTitle: string;
    examDate: string;
    dayOfWeek: string;
    timeSlot: string;
    roomNo: string;
    building: string;
    benchNo: number;
    seatPos: string;
    seatCode: string;
    cohortLabel: string;
    subjectCode: string;
    seatMap: SeatCell[];
  } | null = null;

  for (const r of requisitions) {
    const map = Array.isArray(r.seatMapJson) ? r.seatMapJson : [];
    const foundSeat = map.find((cell) => cell.rollNo === studentRollNo);
    if (foundSeat) {
      studentSeatTicket = {
        rollNo: studentRollNo,
        pnr: foundSeat.pnr || r.pnrNo,
        eventTitle: r.eventTitle,
        examDate: r.examDate,
        dayOfWeek: r.dayOfWeek,
        timeSlot: r.timeSlot,
        roomNo: r.roomNo,
        building: r.building,
        benchNo: foundSeat.benchNo,
        seatPos: foundSeat.seatPos,
        seatCode: foundSeat.seatCode,
        cohortLabel: foundSeat.cohortLabel || r.bookedCourseA,
        subjectCode: foundSeat.subjectCode || r.bookedSubjectA,
        seatMap: map,
      };
      break;
    }
  }

  const distinctBuildings = Array.from(
    new Set([
      ...blueprints.map((b) => b.building),
      ...institutionCourses.map((c) => c.defaultBuilding),
    ])
  )
    .filter(Boolean)
    .sort();

  return NextResponse.json({
    blueprints,
    institutionCourses,
    institutionSubjects,
    distinctBuildings,
    matchedCourseMeta: matchedCourseMeta || null,
    cohorts: Array.from(cohortSummaryMap.values()).map((c) => ({
      ...c,
      groups: c.groups.sort((a, b) => a - b),
    })),
    selectedCohort: { courseCode, semester, groupNo },
    groupTimetable,
    activeDays,
    activePeriods,
    roomAvailabilityMatrix,
    requisitions,
    studentSeatTicket,
    daysOfWeek: activeDays,
    timeSlots: activePeriods,
  });
}

export async function POST(req: Request) {
  const viewer = await getOpsViewer();
  if (!viewer) return unauthorized();
  if (viewer.isStudent) return forbidden();

  await ensureSmartSeatSeeded();
  const actorName = viewer.name || viewer.email || "Academic Coordinator";

  const body = await req.json().catch(() => ({}));
  const action = String(body.action || "");

  // 1. Add or Update a Campus Room & Custom Bench Blueprint (Self-Healing SQL!)
  if (action === "upsertRoomBlueprint") {
    const roomNo = String(body.roomNo || "").trim().toUpperCase();
    if (!roomNo) {
      return NextResponse.json(
        { error: "Room number is required" },
        { status: 400 }
      );
    }

    const blueprint = await upsertRoomBlueprintRecord({
      roomNo,
      building: String(body.building || "New Academic Block"),
      floor: String(body.floor || "1st Floor"),
      roomType: String(body.roomType || "LECTURE_HALL"),
      benchColumns: Number(body.benchColumns || 3),
      benchesPerColumn: Number(body.benchesPerColumn || 5),
      seatsPerBench: Number(body.seatsPerBench || 4),
      notes: body.notes ? String(body.notes) : null,
    });

    // Also update any existing ExamRoomRequisition in this room so its seatMap reflects the new bench design!
    const existingReqs = await prisma.$queryRawUnsafe<RawExamRequisition[]>(
      `SELECT * FROM "ExamRoomRequisition" WHERE "roomNo" = $1`,
      roomNo
    );
    for (const r of existingReqs) {
      const updatedMap = buildCustomBenchSeatMap({
        roomNo,
        benchColumns: blueprint.benchColumns,
        benchesPerColumn: blueprint.benchesPerColumn,
        seatsPerBench: blueprint.seatsPerBench,
        courseA: r.bookedCourseA,
        subjectA: r.bookedSubjectA.split(" ")[0] || "EXAM-A",
        rollStartA: r.bookedRollStartA,
        countA: Number(r.bookedCountA),
        courseB: r.bookedCourseB,
        subjectB: r.bookedSubjectB?.split(" ")[0] || "EXAM-B",
        rollStartB: r.bookedRollStartB,
        countB: Number(r.bookedCountB),
      });
      await prisma.$executeRawUnsafe(
        `UPDATE "ExamRoomRequisition"
         SET "building" = $1, "roomCapacity" = $2, "seatMapJson" = $3::jsonb
         WHERE "id" = $4`,
        blueprint.building,
        blueprint.totalCapacity,
        JSON.stringify(updatedMap),
        r.id
      );
    }

    return NextResponse.json({ blueprint });
  }

  // 1b. Bulk Generate Range of Rooms (e.g. CV-101 to CV-110)
  if (action === "bulkGenerateRooms") {
    const prefix = String(body.prefix || "NB-").trim().toUpperCase();
    const startNum = Number(body.startNum || 111);
    const endNum = Math.min(startNum + 40, Number(body.endNum || 115));
    const building = String(body.building || "New Academic Block").trim();
    const floor = String(body.floor || "1st Floor").trim();
    const roomType = String(body.roomType || "LECTURE_HALL").trim();
    const benchColumns = Number(body.benchColumns || 3);
    const benchesPerColumn = Number(body.benchesPerColumn || 5);
    const seatsPerBench = Number(body.seatsPerBench || 4);

    let createdCount = 0;
    for (let n = startNum; n <= endNum; n++) {
      await upsertRoomBlueprintRecord({
        roomNo: `${prefix}${n}`,
        building,
        floor,
        roomType,
        benchColumns,
        benchesPerColumn,
        seatsPerBench,
        notes: `${building} · ${floor}`,
      });
      createdCount++;
    }
    return NextResponse.json({ createdCount });
  }

  // 2. Delete a Room Blueprint
  if (action === "deleteRoomBlueprint") {
    const roomNo = String(body.roomNo || "").trim().toUpperCase();
    await deleteRoomBlueprintRecord(roomNo);
    return NextResponse.json({ deleted: roomNo });
  }

  // 3. Save Dynamic Group Timetable (Custom Rows/Days, Extra Period Columns, & Inline Cell Edits)
  if (action === "saveDynamicTimetable") {
    const courseCode = String(body.courseCode || "CSE").toUpperCase();
    const allCourses = await getAllInstitutionCourses();
    const courseMeta = allCourses.find((c) => c.code === courseCode);
    const courseName =
      courseMeta?.name || String(body.courseName || `Program - ${courseCode}`);
    const semester = Number(body.semester || 1);
    const groupNo = Number(body.groupNo || 1);
    const homeRoomNo = String(body.homeRoomNo || `NB-${100 + groupNo}`)
      .trim()
      .toUpperCase();

    const days: string[] = Array.isArray(body.days)
      ? body.days.map((d: string) => String(d).trim()).filter(Boolean)
      : DEFAULT_DAYS;
    const periods: string[] = Array.isArray(body.periods)
      ? body.periods.map((p: string) => String(p).trim()).filter(Boolean)
      : DEFAULT_PERIODS;

    const cells: {
      dayOfWeek: string;
      timeSlot: string;
      subjectCode: string;
      subjectName: string;
      facultyName: string;
      homeRoomNo: string;
    }[] = Array.isArray(body.cells) ? body.cells : [];

    const blueprints = await getAllRoomBlueprints();
    const bp = blueprints.find((b) => b.roomNo === homeRoomNo);

    const cfgId = `cfg-${courseCode.toLowerCase()}-${semester}-${groupNo}`;
    await prisma.$executeRawUnsafe(
      `INSERT INTO "GroupTimetableConfig" ("id", "courseCode", "courseName", "semester", "groupNo", "homeRoomNo", "daysJson", "periodsJson", "status", "updatedBy", "updatedAt")
       VALUES ($1, $2, $3, $4, $5, $6, $7::jsonb, $8::jsonb, 'CONFIRMED', $9, CURRENT_TIMESTAMP)
       ON CONFLICT ("courseCode", "semester", "groupNo") DO UPDATE SET
         "courseName" = EXCLUDED."courseName",
         "homeRoomNo" = EXCLUDED."homeRoomNo",
         "daysJson" = EXCLUDED."daysJson",
         "periodsJson" = EXCLUDED."periodsJson",
         "status" = 'CONFIRMED',
         "updatedBy" = EXCLUDED."updatedBy",
         "updatedAt" = CURRENT_TIMESTAMP`,
      cfgId,
      courseCode,
      courseName,
      semester,
      groupNo,
      homeRoomNo,
      JSON.stringify(days),
      JSON.stringify(periods),
      actorName
    );

    await prisma.$executeRawUnsafe(
      `DELETE FROM "GroupTimetableSlot" WHERE "courseCode" = $1 AND "semester" = $2 AND "groupNo" = $3`,
      courseCode,
      semester,
      groupNo
    );

    let savedSlots = 0;
    for (let i = 0; i < cells.length; i++) {
      const c = cells[i];
      if (!c.subjectCode?.trim() && !c.subjectName?.trim()) continue;
      const slotId = `slot-${courseCode.toLowerCase()}-${semester}-${groupNo}-${i}-${Date.now().toString(36)}`;
      await prisma.$executeRawUnsafe(
        `INSERT INTO "GroupTimetableSlot" ("id", "courseCode", "courseName", "semester", "groupNo", "studentCount", "dayOfWeek", "timeSlot", "subjectCode", "subjectName", "facultyName", "homeRoomNo", "building", "status", "confirmedBy", "confirmedAt")
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, 'CONFIRMED', $14, CURRENT_TIMESTAMP)`,
        slotId,
        courseCode,
        courseName,
        semester,
        groupNo,
        bp?.totalCapacity || 60,
        String(c.dayOfWeek).trim(),
        String(c.timeSlot).trim(),
        String(c.subjectCode || "SUBJ").trim(),
        String(c.subjectName || "Course Lecture").trim(),
        String(c.facultyName || "Department Faculty").trim(),
        String(c.homeRoomNo || homeRoomNo).trim().toUpperCase(),
        bp?.building || "Academic Block",
        actorName
      );
      savedSlots++;
    }

    return NextResponse.json({
      savedSlots,
      daysCount: days.length,
      periodsCount: periods.length,
    });
  }

  // 4. Generate All Group Timetables (Group 1 .. Group N) at once for ANY Course in the Institution DB
  if (action === "generateAllGroupsTimetable") {
    const courseCode = String(body.courseCode || "CSE").toUpperCase();
    const allCourses = await getAllInstitutionCourses();
    const courseMeta = allCourses.find((c) => c.code === courseCode);
    const courseName =
      courseMeta?.name || String(body.courseName || `Program - ${courseCode}`);
    const semester = Number(body.semester || 1);
    const groupCount = Math.min(
      20,
      Math.max(
        1,
        Number(body.groupCount || courseMeta?.groupsPerSemester || 10)
      )
    );

    const customPeriods: string[] =
      Array.isArray(body.periods) && body.periods.length > 0
        ? body.periods
        : DEFAULT_PERIODS;
    const customDays: string[] =
      Array.isArray(body.days) && body.days.length > 0
        ? body.days
        : DEFAULT_DAYS;

    const [blueprints, allSubjects] = await Promise.all([
      getAllRoomBlueprints(),
      getAllInstitutionSubjects(),
    ]);

    const courseSubjects = allSubjects.filter(
      (s) => s.courseCode === courseCode && Number(s.semester) === semester
    );
    const fallbackSubjects = allSubjects.filter(
      (s) => s.courseCode === courseCode
    );
    const pool =
      courseSubjects.length > 0
        ? courseSubjects
        : fallbackSubjects.length > 0
        ? fallbackSubjects
        : [
            {
              subjectCode: `${courseCode}101`,
              subjectName: `Core ${courseCode} Theory I`,
              facultyName: `Prof. ${courseCode} Faculty 1`,
            },
            {
              subjectCode: `${courseCode}102`,
              subjectName: `Core ${courseCode} Theory II`,
              facultyName: `Prof. ${courseCode} Faculty 2`,
            },
            {
              subjectCode: `${courseCode}103`,
              subjectName: `Applied ${courseCode} Systems`,
              facultyName: `Dr. ${courseCode} Faculty 3`,
            },
            {
              subjectCode: `${courseCode}191`,
              subjectName: `${courseCode} Practical Lab`,
              facultyName: `Prof. ${courseCode} Lab Coord`,
            },
          ];

    await prisma.$executeRawUnsafe(
      `DELETE FROM "GroupTimetableSlot" WHERE "courseCode" = $1 AND "semester" = $2`,
      courseCode,
      semester
    );

    let generatedSlots = 0;
    for (let g = 1; g <= groupCount; g++) {
      const matchedBp =
        blueprints.find((b) => b.roomNo === `NB-${100 + g}`) ||
        blueprints[(g - 1) % Math.max(1, blueprints.length)];
      const homeRoom = matchedBp?.roomNo || `NB-${100 + g}`;

      await prisma.$executeRawUnsafe(
        `INSERT INTO "GroupTimetableConfig" ("id", "courseCode", "courseName", "semester", "groupNo", "homeRoomNo", "daysJson", "periodsJson", "status", "updatedBy", "updatedAt")
         VALUES ($1, $2, $3, $4, $5, $6, $7::jsonb, $8::jsonb, 'CONFIRMED', $9, CURRENT_TIMESTAMP)
         ON CONFLICT ("courseCode", "semester", "groupNo") DO UPDATE SET
           "courseName" = EXCLUDED."courseName",
           "homeRoomNo" = EXCLUDED."homeRoomNo",
           "daysJson" = EXCLUDED."daysJson",
           "periodsJson" = EXCLUDED."periodsJson",
           "status" = 'CONFIRMED',
           "updatedBy" = EXCLUDED."updatedBy",
           "updatedAt" = CURRENT_TIMESTAMP`,
        `cfg-${courseCode.toLowerCase()}-${semester}-${g}`,
        courseCode,
        courseName,
        semester,
        g,
        homeRoom,
        JSON.stringify(customDays),
        JSON.stringify(customPeriods),
        actorName
      );

      for (let dIdx = 0; dIdx < customDays.length; dIdx++) {
        const day = customDays[dIdx];
        for (let sIdx = 0; sIdx < customPeriods.length; sIdx++) {
          const slot = customPeriods[sIdx];
          const subj = pool[(g + dIdx * 2 + sIdx) % pool.length];
          await prisma.$executeRawUnsafe(
            `INSERT INTO "GroupTimetableSlot" ("id", "courseCode", "courseName", "semester", "groupNo", "studentCount", "dayOfWeek", "timeSlot", "subjectCode", "subjectName", "facultyName", "homeRoomNo", "building", "status", "confirmedBy", "confirmedAt")
             VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, 'CONFIRMED', $14, CURRENT_TIMESTAMP)`,
            `slot-${courseCode.toLowerCase()}-${semester}-${g}-${dIdx}-${sIdx}-${Date.now().toString(36)}`,
            courseCode,
            courseName,
            semester,
            g,
            matchedBp?.totalCapacity || 60,
            day,
            slot,
            subj.subjectCode,
            subj.subjectName,
            subj.facultyName,
            homeRoom,
            matchedBp?.building || "New Academic Block",
            actorName
          );
          generatedSlots++;
        }
      }
    }

    return NextResponse.json({
      generatedSlots,
      groupCount,
      courseCode,
      semester,
      status: "CONFIRMED",
    });
  }

  // 5. Execute Exam/Event Room Allocation + Automatic Displaced Class Vacant-Room Shift
  if (action === "executeExamBooking") {
    const eventTitle = String(
      body.eventTitle || "University Mid-Term Examination"
    ).trim();
    const eventType = String(body.eventType || "EXAM");
    const examDate = String(body.examDate || "26.10.2026").trim();
    const dayOfWeek = String(body.dayOfWeek || "MONDAY").toUpperCase();
    const timeSlot = String(body.timeSlot || "10:00 AM - 12:00 Noon").trim();
    const roomNo = String(body.roomNo || "NB-103").trim().toUpperCase();

    const blueprints = await getAllRoomBlueprints();
    const roomBp = blueprints.find((b) => b.roomNo === roomNo);
    const benchColumns = roomBp?.benchColumns || 3;
    const benchesPerColumn = roomBp?.benchesPerColumn || 5;
    const seatsPerBench = roomBp?.seatsPerBench || 4;
    const roomCapacity =
      roomBp?.totalCapacity || benchColumns * benchesPerColumn * seatsPerBench;

    const bookedCourseA = String(
      body.bookedCourseA || "B.Tech CSE · Sem 1 · Group 3"
    );
    const bookedSubjectA = String(
      body.bookedSubjectA || "CS101 - Programming in C"
    );
    const bookedRollStartA = String(body.bookedRollStartA || "2601020121");
    const bookedCountA = Math.min(
      roomCapacity,
      Math.max(1, Number(body.bookedCountA || 30))
    );

    const bookedCourseB = body.bookedCourseB
      ? String(body.bookedCourseB).trim()
      : null;
    const bookedSubjectB = body.bookedSubjectB
      ? String(body.bookedSubjectB).trim()
      : null;
    const bookedRollStartB = body.bookedRollStartB
      ? String(body.bookedRollStartB).trim()
      : null;
    const bookedCountB = bookedCourseB
      ? Math.min(roomCapacity, Math.max(0, Number(body.bookedCountB || 30)))
      : 0;

    const displacedAction =
      body.displacedAction === "CANCELLED_CLASS"
        ? "CANCELLED_CLASS"
        : "SHIFTED_TO_VACANT";

    const regRows = await prisma.$queryRawUnsafe<RawTimetableSlot[]>(
      `SELECT * FROM "GroupTimetableSlot" WHERE "homeRoomNo" = $1 AND "dayOfWeek" = $2 AND "timeSlot" = $3 LIMIT 1`,
      roomNo,
      dayOfWeek,
      timeSlot
    );
    const regularSlot = regRows[0] || null;

    let shiftedToRoomNo: string | null = null;
    if (regularSlot && displacedAction === "SHIFTED_TO_VACANT") {
      const [occupiedRegular, occupiedExams] = await Promise.all([
        prisma.$queryRawUnsafe<{ homeRoomNo: string }[]>(
          `SELECT "homeRoomNo" FROM "GroupTimetableSlot" WHERE "dayOfWeek" = $1 AND "timeSlot" = $2`,
          dayOfWeek,
          timeSlot
        ),
        prisma.$queryRawUnsafe<
          { roomNo: string; shiftedToRoomNo: string | null }[]
        >(
          `SELECT "roomNo", "shiftedToRoomNo" FROM "ExamRoomRequisition" WHERE "examDate" = $1 AND "timeSlot" = $2`,
          examDate,
          timeSlot
        ),
      ]);

      const busyRooms = new Set<string>([roomNo]);
      for (const r of occupiedRegular) busyRooms.add(r.homeRoomNo);
      for (const e of occupiedExams) {
        busyRooms.add(e.roomNo);
        if (e.shiftedToRoomNo) busyRooms.add(e.shiftedToRoomNo);
      }

      const vacantCandidate = blueprints.find(
        (c) => !busyRooms.has(c.roomNo)
      );
      shiftedToRoomNo = body.preferredVacantRoom
        ? String(body.preferredVacantRoom)
        : vacantCandidate?.roomNo || "BS-004";
    }

    const seatMap = buildCustomBenchSeatMap({
      roomNo,
      benchColumns,
      benchesPerColumn,
      seatsPerBench,
      courseA: bookedCourseA,
      subjectA: bookedSubjectA.split(" ")[0] || "EXAM-A",
      rollStartA: bookedRollStartA,
      countA: bookedCountA,
      courseB: bookedCourseB,
      subjectB: bookedSubjectB?.split(" ")[0] || "EXAM-B",
      rollStartB: bookedRollStartB,
      countB: bookedCountB,
    });

    const prefixA = bookedRollStartA.slice(0, -3) || "2601020";
    const startNumA = parseInt(bookedRollStartA.slice(-3) || "1", 10) || 1;
    const bookedRollEndA = `${prefixA}${String(startNumA + bookedCountA - 1).padStart(3, "0")}`;

    let bookedRollEndB: string | null = null;
    if (bookedCourseB && bookedRollStartB && bookedCountB > 0) {
      const prefixB = bookedRollStartB.slice(0, -3) || "2401040";
      const startNumB = parseInt(bookedRollStartB.slice(-3) || "1", 10) || 1;
      bookedRollEndB = `${prefixB}${String(startNumB + bookedCountB - 1).padStart(3, "0")}`;
    }

    const allocRef = `ALLOC-${eventType.slice(0, 4)}-${examDate.replace(/\./g, "").slice(0, 4)}-${roomNo.replace(/[^A-Z0-9]/g, "")}-${Math.floor(10 + Math.random() * 89)}`;
    const reqId = `req-${Date.now().toString(36)}`;

    await prisma.$executeRawUnsafe(
      `DELETE FROM "ExamRoomRequisition" WHERE "roomNo" = $1 AND "examDate" = $2 AND "timeSlot" = $3`,
      roomNo,
      examDate,
      timeSlot
    );

    const dispCourse = regularSlot
      ? `${regularSlot.courseName} · Sem ${regularSlot.semester} · Group ${regularSlot.groupNo}`
      : null;
    const dispSubj = regularSlot
      ? `${regularSlot.subjectCode} — ${regularSlot.subjectName} (${regularSlot.facultyName})`
      : null;
    const finalDispAction = regularSlot ? displacedAction : "NONE";

    await prisma.$executeRawUnsafe(
      `INSERT INTO "ExamRoomRequisition" (
        "id", "pnrNo", "eventTitle", "eventType", "examDate", "dayOfWeek", "timeSlot",
        "roomNo", "building", "roomCapacity",
        "bookedCourseA", "bookedSubjectA", "bookedRollStartA", "bookedRollEndA", "bookedCountA",
        "bookedCourseB", "bookedSubjectB", "bookedRollStartB", "bookedRollEndB", "bookedCountB",
        "displacedCourse", "displacedSubject", "displacedAction", "shiftedToRoomNo", "seatMapJson", "bookedBy"
      ) VALUES (
        $1, $2, $3, $4, $5, $6, $7, $8, $9, $10,
        $11, $12, $13, $14, $15,
        $16, $17, $18, $19, $20,
        $21, $22, $23, $24, $25::jsonb, $26
      )`,
      reqId,
      allocRef,
      eventTitle,
      eventType,
      examDate,
      dayOfWeek,
      timeSlot,
      roomNo,
      roomBp?.building || "New Academic Block",
      roomCapacity,
      bookedCourseA,
      bookedSubjectA,
      bookedRollStartA,
      bookedRollEndA,
      bookedCountA,
      bookedCourseB,
      bookedSubjectB,
      bookedRollStartB,
      bookedRollEndB,
      bookedCountB,
      dispCourse,
      dispSubj,
      finalDispAction,
      shiftedToRoomNo,
      JSON.stringify(seatMap),
      actorName
    );

    const createdRows = await prisma.$queryRawUnsafe<RawExamRequisition[]>(
      `SELECT * FROM "ExamRoomRequisition" WHERE "id" = $1 LIMIT 1`,
      reqId
    );
    return NextResponse.json({ requisition: createdRows[0] }, { status: 201 });
  }

  // 6. Toggle a displaced regular class between SHIFTED_TO_VACANT and CANCELLED_CLASS
  if (action === "toggleDisplacedAction") {
    const id = String(body.id || "");
    const rows = await prisma.$queryRawUnsafe<RawExamRequisition[]>(
      `SELECT * FROM "ExamRoomRequisition" WHERE "id" = $1 LIMIT 1`,
      id
    );
    const existing = rows[0];
    if (!existing) {
      return NextResponse.json({ error: "Not found" }, { status: 404 });
    }

    const nextAction =
      existing.displacedAction === "SHIFTED_TO_VACANT"
        ? "CANCELLED_CLASS"
        : "SHIFTED_TO_VACANT";
    const nextShiftedRoom =
      nextAction === "SHIFTED_TO_VACANT"
        ? existing.shiftedToRoomNo || "BS-003"
        : null;

    await prisma.$executeRawUnsafe(
      `UPDATE "ExamRoomRequisition" SET "displacedAction" = $1, "shiftedToRoomNo" = $2 WHERE "id" = $3`,
      nextAction,
      nextShiftedRoom,
      id
    );

    return NextResponse.json({
      requisition: {
        ...existing,
        displacedAction: nextAction,
        shiftedToRoomNo: nextShiftedRoom,
      },
    });
  }

  // 7. Sync SmartSeat Exam Sitting & Room Shift Chart to Inter-Department Airtable Studio
  if (action === "syncRailwayToAirtable") {
    const reqs = await prisma.$queryRawUnsafe<RawExamRequisition[]>(
      `SELECT * FROM "ExamRoomRequisition" ORDER BY "createdAt" DESC`
    );
    const adminUser = await prisma.user.findUnique({ where: { id: viewer.id } });
    const examUnit = await prisma.unit.findFirst({ where: { code: "EXAM" } });

    if (!adminUser) {
      return NextResponse.json({ error: "No user found" }, { status: 400 });
    }

    const columns = [
      { id: "col-ref", name: "Allocation Ref", type: "text" },
      { id: "col-room", name: "Room & Capacity", type: "text" },
      { id: "col-date", name: "Date & Period", type: "text" },
      { id: "col-cohort-a", name: "Primary Cohort (Odd Bench Seats)", type: "text" },
      { id: "col-rolls-a", name: "Roll Range 1", type: "text" },
      { id: "col-cohort-b", name: "Interleaved Cohort (Even Bench Seats)", type: "text" },
      { id: "col-displaced", name: "Displaced Regular Class", type: "text" },
      { id: "col-resolution", name: "Regular Class Handling", type: "select", options: ["Shifted to Vacant Room", "Regular Class Cancelled", "No Regular Class"] },
      { id: "col-newroom", name: "Shifted Vacant Room", type: "text" },
    ];

    const rows = reqs.map((r, i) => ({
      id: `ss-${i + 1}`,
      cells: {
        "col-ref": r.pnrNo,
        "col-room": `${r.roomNo} (${r.roomCapacity} Seats)`,
        "col-date": `${r.examDate} · ${r.timeSlot}`,
        "col-cohort-a": `${r.bookedCourseA} (${r.bookedSubjectA})`,
        "col-rolls-a": `${r.bookedRollStartA} – ${r.bookedRollEndA} (${r.bookedCountA})`,
        "col-cohort-b": r.bookedCourseB
          ? `${r.bookedCourseB} (${r.bookedRollStartB}–${r.bookedRollEndB})`
          : "Anti-Cheating Vacant Buffer",
        "col-displaced": r.displacedCourse
          ? `${r.displacedCourse} (${r.displacedSubject})`
          : "None",
        "col-resolution":
          r.displacedAction === "SHIFTED_TO_VACANT"
            ? "Shifted to Vacant Room"
            : r.displacedAction === "CANCELLED_CLASS"
            ? "Regular Class Cancelled"
            : "No Regular Class",
        "col-newroom": r.shiftedToRoomNo || "—",
      },
    }));

    const table = await prisma.sharedDataTable.create({
      data: {
        title: "SmartSeat Exam Room Allocation, Bench Chart & Displaced Class Shift Ledger",
        subtitle: "Auto-published from SmartSeat & ChronoGrid Studio · Shared with All Academic Departments",
        ownerUnitId: examUnit?.id ?? null,
        createdById: adminUser.id,
        lastEditedById: adminUser.id,
        lastEditedByName: actorName,
        lastEditedUnitCode: "EXAM",
        columns,
        rows,
        groupByColId: "col-resolution",
        subGroupByColId: "col-room",
        sortColId: "col-room",
        sortDir: "asc",
        isInstitutionWide: true,
        editLogs: {
          create: {
            actorId: adminUser.id,
            actorName,
            unitCode: "EXAM",
            summary: `Published ${rows.length} SmartSeat Exam Room Charts & Regular-Class Vacant Room Shifts`,
            version: 1,
          },
        },
      },
    });

    return NextResponse.json({ tableId: table.id, title: table.title });
  }

  return NextResponse.json({ error: "Unknown action" }, { status: 400 });
}
