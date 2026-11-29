import { NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import { prisma } from "@/lib/prisma";
import { getOpsViewer, unauthorized, forbidden } from "@/lib/ops-auth";
import {
  ensureMasterTablesExist,
  getAllInstitutionCourses,
  getAllInstitutionSubjects,
  getAllRoomBlueprints,
  getInstitutionProfile,
  upsertInstitutionCourseRecord,
  upsertRoomBlueprintRecord,
  deleteRoomBlueprintRecord,
  addInstitutionSubjectRecord,
} from "@/lib/institution-registry";
import type { UnitType } from "@prisma/client";

export const dynamic = "force-dynamic";

// Master-data actions that create accounts, units or courses, or change the
// institution profile: platform configuration, so SUPER_ADMIN only. Rooms and
// subject mappings stay open to any signed-in staff member.
const ADMIN_ACTIONS = new Set([
  "updateProfile",
  "upsertCourse",
  "bulkImportCourses",
  "deleteCourse",
  "upsertUnit",
  "addStudent",
  "bulkImportStudents",
  "deleteRoom",
  "deleteSubject",
]);

export async function GET() {
  const viewer = await getOpsViewer();
  if (!viewer) return unauthorized();
  if (viewer.isStudent) return forbidden();

  await ensureMasterTablesExist();

  const [profile, courses, rooms, subjects, units, students] = await Promise.all([
    getInstitutionProfile(),
    getAllInstitutionCourses(),
    getAllRoomBlueprints(),
    getAllInstitutionSubjects(),
    prisma.unit
      .findMany({
        where: { isActive: true },
        orderBy: [{ type: "asc" }, { code: "asc" }],
      })
      .catch(() => []),
    prisma.studentProfile
      .findMany({
        include: {
          user: { select: { id: true, name: true, email: true } },
          branch: { select: { id: true, code: true, name: true } },
        },
        orderBy: [{ currentSemester: "asc" }, { rollNo: "asc" }],
      })
      .catch(() => []),
  ]);

  const buildings = Array.from(
    new Set([
      ...rooms.map((r) => r.building),
      ...courses.map((c) => c.defaultBuilding),
    ])
  )
    .filter(Boolean)
    .sort();

  return NextResponse.json({
    profile,
    courses,
    rooms,
    buildings,
    subjects,
    units: units.map((u) => ({
      id: u.id,
      code: u.code,
      name: u.name,
      type: u.type,
      location: u.location,
      email: u.email,
      phone: u.phone,
    })),
    students: students.map((s) => ({
      id: s.id,
      userId: s.userId,
      rollNo: s.rollNo,
      name: s.user.name,
      email: s.user.email,
      courseCode: s.branch.code,
      courseName: s.branch.name,
      semester: s.currentSemester,
      section: s.section || "G1",
      batchYear: s.batchYear,
      isHosteller: s.isHosteller,
      homeState: s.homeState,
    })),
  });
}

export async function POST(req: Request) {
  const viewer = await getOpsViewer();
  if (!viewer) return unauthorized();
  if (viewer.isStudent) return forbidden();

  await ensureMasterTablesExist();
  const body = await req.json().catch(() => ({}));
  const action = String(body.action || "");

  if (ADMIN_ACTIONS.has(action) && viewer.role !== "SUPER_ADMIN") {
    return forbidden("Only a platform administrator can change this.");
  }

  // 1. Update Institution Profile
  if (action === "updateProfile") {
    const universityName = String(
      body.universityName || "C.V. Raman Global University"
    ).trim();
    const shortCode = String(body.shortCode || "CGU").trim().toUpperCase();
    const academicYear = String(body.academicYear || "2026-27").trim();
    const activeTerm = String(body.activeTerm || "Odd Semester 2026-27").trim();
    const cityState = String(body.cityState || "Bhubaneswar, Odisha").trim();
    const defaultGroupSize = Number(body.defaultGroupSize || 60);
    const defaultGroupsPerSem = Number(body.defaultGroupsPerSem || 10);

    await prisma.$executeRawUnsafe(
      `INSERT INTO "InstitutionProfile" ("id", "universityName", "shortCode", "academicYear", "activeTerm", "cityState", "defaultGroupSize", "defaultGroupsPerSem", "updatedAt")
       VALUES ('inst-default', $1, $2, $3, $4, $5, $6, $7, CURRENT_TIMESTAMP)
       ON CONFLICT ("id") DO UPDATE SET
         "universityName" = EXCLUDED."universityName",
         "shortCode" = EXCLUDED."shortCode",
         "academicYear" = EXCLUDED."academicYear",
         "activeTerm" = EXCLUDED."activeTerm",
         "cityState" = EXCLUDED."cityState",
         "defaultGroupSize" = EXCLUDED."defaultGroupSize",
         "defaultGroupsPerSem" = EXCLUDED."defaultGroupsPerSem",
         "updatedAt" = CURRENT_TIMESTAMP`,
      universityName,
      shortCode,
      academicYear,
      activeTerm,
      cityState,
      defaultGroupSize,
      defaultGroupsPerSem
    );

    const profile = await getInstitutionProfile();
    return NextResponse.json({ profile });
  }

  // 2. Add or Update a Course / Branch (syncs with Unit table too)
  if (action === "upsertCourse") {
    const code = String(body.code || "").trim().toUpperCase();
    const name = String(body.name || "").trim();
    if (!code || !name) {
      return NextResponse.json(
        { error: "Course Code and Course Name are required." },
        { status: 400 }
      );
    }
    const course = await upsertInstitutionCourseRecord({
      code,
      name,
      degree: body.degree,
      schoolName: body.schoolName,
      totalSemesters: body.totalSemesters,
      groupsPerSemester: body.groupsPerSemester,
      defaultBuilding: body.defaultBuilding,
      homeRoomPrefix: body.homeRoomPrefix,
    });
    return NextResponse.json({ course });
  }

  // 3. Bulk Import Courses from Paste (Code, Full Name, Degree, Semesters, GroupsPerSem, Building)
  if (action === "bulkImportCourses") {
    const rawText = String(body.rawText || "").trim();
    const lines = rawText
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean);

    let imported = 0;
    for (const line of lines) {
      const cols = line.includes("\t")
        ? line.split("\t").map((c) => c.trim())
        : line.split(",").map((c) => c.trim());
      if (!cols[0] || cols[0].toUpperCase() === "CODE") continue;
      await upsertInstitutionCourseRecord({
        code: cols[0],
        name: cols[1] || `Program - ${cols[0]}`,
        degree: cols[2] || "B.Tech",
        totalSemesters: Number(cols[3] || 8),
        groupsPerSemester: Number(cols[4] || 4),
        defaultBuilding: cols[5] || "New Academic Block",
      });
      imported++;
    }
    return NextResponse.json({ imported });
  }

  // 4. Delete Course
  if (action === "deleteCourse") {
    const code = String(body.code || "").trim().toUpperCase();
    await prisma.$executeRawUnsafe(
      `DELETE FROM "InstitutionCourse" WHERE "code" = $1`,
      code
    );
    return NextResponse.json({ deleted: code });
  }

  // 5. Add or Update Single Room & Bench Blueprint
  if (action === "upsertRoom") {
    const roomNo = String(body.roomNo || "").trim().toUpperCase();
    if (!roomNo) {
      return NextResponse.json(
        { error: "Room number is required." },
        { status: 400 }
      );
    }
    const room = await upsertRoomBlueprintRecord({
      roomNo,
      building: String(body.building || "New Academic Block"),
      floor: String(body.floor || "1st Floor"),
      roomType: String(body.roomType || "LECTURE_HALL"),
      benchColumns: Number(body.benchColumns || 3),
      benchesPerColumn: Number(body.benchesPerColumn || 5),
      seatsPerBench: Number(body.seatsPerBench || 4),
      notes: body.notes ? String(body.notes) : null,
    });
    return NextResponse.json({ room });
  }

  // 6. Bulk Generate Range of Rooms (e.g. AG-101 to AG-110)
  if (action === "bulkGenerateRooms") {
    const prefix = String(body.prefix || "NB-").trim().toUpperCase();
    const startNum = Number(body.startNum || 101);
    const endNum = Math.min(startNum + 50, Number(body.endNum || 110));
    const building = String(body.building || "New Academic Block").trim();
    const floor = String(body.floor || "1st Floor").trim();
    const roomType = String(body.roomType || "LECTURE_HALL").trim();
    const benchColumns = Number(body.benchColumns || 3);
    const benchesPerColumn = Number(body.benchesPerColumn || 5);
    const seatsPerBench = Number(body.seatsPerBench || 4);

    let createdCount = 0;
    for (let n = startNum; n <= endNum; n++) {
      const roomNo = `${prefix}${n}`;
      await upsertRoomBlueprintRecord({
        roomNo,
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

  // 6b. Bulk Import Rooms from CSV/TSV Paste (RoomNo, Building, Floor, RoomType, BenchCols, BenchesPerCol, SeatsPerBench)
  if (action === "bulkImportRooms") {
    const rawText = String(body.rawText || "").trim();
    const lines = rawText.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
    let imported = 0;
    for (const line of lines) {
      const cols = line.includes("\t")
        ? line.split("\t").map((c) => c.trim())
        : line.split(",").map((c) => c.trim());
      if (!cols[0] || cols[0].toUpperCase().includes("ROOM")) continue;
      await upsertRoomBlueprintRecord({
        roomNo: cols[0],
        building: cols[1] || "New Academic Block",
        floor: cols[2] || "1st Floor",
        roomType: cols[3] || "LECTURE_HALL",
        benchColumns: Number(cols[4] || 3),
        benchesPerColumn: Number(cols[5] || 5),
        seatsPerBench: Number(cols[6] || 4),
        notes: cols[7] || null,
      });
      imported++;
    }
    return NextResponse.json({ imported });
  }

  // 8b. Bulk Import Subjects from CSV/TSV Paste (CourseCode, Semester, SubjectCode, SubjectName, FacultyName)
  if (action === "bulkImportSubjects") {
    const rawText = String(body.rawText || "").trim();
    const lines = rawText.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
    let imported = 0;
    for (const line of lines) {
      const cols = line.includes("\t")
        ? line.split("\t").map((c) => c.trim())
        : line.split(",").map((c) => c.trim());
      if (!cols[0] || cols[0].toUpperCase().includes("COURSE")) continue;
      await addInstitutionSubjectRecord({
        courseCode: cols[0] || "CSE",
        semester: Number(cols[1] || 1),
        subjectCode: cols[2] || `SUB${100 + imported}`,
        subjectName: cols[3] || "University Course Subject",
        facultyName: cols[4] || "Department Faculty",
      });
      imported++;
    }
    return NextResponse.json({ imported });
  }

  // 7. Delete Room
  if (action === "deleteRoom") {
    const roomNo = String(body.roomNo || "").trim().toUpperCase();
    await deleteRoomBlueprintRecord(roomNo);
    return NextResponse.json({ deleted: roomNo });
  }

  // 8. Add or Delete Subject & Faculty Mapping
  if (action === "addSubject") {
    const subj = await addInstitutionSubjectRecord({
      courseCode: String(body.courseCode || "CSE"),
      semester: Number(body.semester || 1),
      subjectCode: String(body.subjectCode || "CS101"),
      subjectName: String(body.subjectName || "New Course Subject"),
      facultyName: String(body.facultyName || "Department Faculty"),
    });
    return NextResponse.json({ subject: subj });
  }

  if (action === "deleteSubject") {
    const id = String(body.id || "");
    await prisma.$executeRawUnsafe(
      `DELETE FROM "InstitutionSubject" WHERE "id" = $1`,
      id
    );
    return NextResponse.json({ deleted: id });
  }

  // 9. Add or Update Administrative / Support / Statutory Unit
  if (action === "upsertUnit") {
    const code = String(body.code || "").trim().toUpperCase();
    const name = String(body.name || "").trim();
    const type = (body.type || "ADMIN_OFFICE") as UnitType;
    const location = body.location ? String(body.location).trim() : null;
    const email = body.email ? String(body.email).trim() : null;

    if (!code || !name) {
      return NextResponse.json(
        { error: "Unit Code and Name are required." },
        { status: 400 }
      );
    }

    const unit = await prisma.unit.upsert({
      where: { code },
      update: { name, type, location, email },
      create: { code, name, type, location, email },
    });
    return NextResponse.json({ unit });
  }

  // 10. Add Single Student or Bulk Import Students into Master Roster
  if (action === "addStudent" || action === "bulkImportStudents") {
    const rows: {
      rollNo: string;
      name: string;
      courseCode: string;
      semester: number;
      groupNo: number;
      email?: string;
      isHosteller?: boolean;
    }[] = [];

    if (action === "addStudent") {
      rows.push({
        rollNo: String(body.rollNo || "").trim(),
        name: String(body.name || "").trim(),
        courseCode: String(body.courseCode || "CSE").trim().toUpperCase(),
        semester: Number(body.semester || 1),
        groupNo: Number(body.groupNo || 1),
        email: body.email ? String(body.email).trim() : undefined,
        isHosteller: Boolean(body.isHosteller),
      });
    } else {
      const rawText = String(body.rawText || "").trim();
      for (const line of rawText.split(/\r?\n/).map((l) => l.trim()).filter(Boolean)) {
        const cols = line.includes("\t")
          ? line.split("\t").map((c) => c.trim())
          : line.split(",").map((c) => c.trim());
        if (!cols[0] || cols[0].toUpperCase().includes("ROLL")) continue;
        rows.push({
          rollNo: cols[0],
          name: cols[1] || `Student ${cols[0]}`,
          courseCode: (cols[2] || "CSE").toUpperCase(),
          semester: Number(cols[3] || 1),
          groupNo: Number(cols[4] || 1),
          email: cols[5] || `${cols[0].toLowerCase()}@campus.edu`,
          isHosteller: (cols[6] || "").toLowerCase() === "true" || (cols[6] || "").toLowerCase() === "yes",
        });
      }
    }

    const hash = bcrypt.hashSync("Student@1234", 10);
    let importedCount = 0;

    for (const r of rows) {
      if (!r.rollNo || !r.name) continue;
      // Ensure the branch unit exists
      let branchUnit = await prisma.unit.findUnique({
        where: { code: r.courseCode },
      });
      if (!branchUnit) {
        branchUnit = await prisma.unit.create({
          data: {
            code: r.courseCode,
            name: `Program - ${r.courseCode}`,
            type: "ACADEMIC",
          },
        });
      }
      await upsertInstitutionCourseRecord({
        code: r.courseCode,
        name: branchUnit.name,
      });

      const email = (r.email || `${r.rollNo.toLowerCase()}@campus.edu`).toLowerCase();
      let user = await prisma.user.findUnique({ where: { email } });
      if (!user) {
        user = await prisma.user.create({
          data: {
            name: r.name,
            email,
            password: hash,
            role: "STUDENT",
            mustChangePassword: true, // created with the shared default password
          },
        });
      }

      await prisma.studentProfile
        .upsert({
          where: { rollNo: r.rollNo },
          update: {
            branchUnitId: branchUnit.id,
            currentSemester: r.semester,
            section: `G${r.groupNo}`,
            isHosteller: Boolean(r.isHosteller),
          },
          create: {
            userId: user.id,
            rollNo: r.rollNo,
            branchUnitId: branchUnit.id,
            batchYear: 2026 - Math.floor((r.semester - 1) / 2),
            currentSemester: r.semester,
            section: `G${r.groupNo}`,
            isHosteller: Boolean(r.isHosteller),
            homeState: "Odisha",
          },
        })
        .catch(() => {});

      await prisma.noDuesClearance
        .upsert({
          where: {
            rollNo_term: { rollNo: r.rollNo, term: "Odd 2026-27" },
          },
          update: {
            studentName: r.name,
            branchCode: r.courseCode,
            semester: r.semester,
            section: `G${r.groupNo}`,
          },
          create: {
            studentId: user.id,
            rollNo: r.rollNo,
            studentName: r.name,
            branchCode: r.courseCode,
            semester: r.semester,
            section: `G${r.groupNo}`,
            term: "Odd 2026-27",
            accountsStatus: "CLEARED",
            libraryStatus: "CLEARED",
            hostelStatus: "CLEARED",
            labStatus: "CLEARED",
            proctorStatus: "CLEARED",
            examHall: `NB-${100 + ((r.groupNo - 1) % 10) + 1}`,
            examSeat: `B${(importedCount % 15) + 1}-A`,
            examDate: "26.10.2026",
            examSitting: "10:00 AM - 12:00 Noon",
            admitCardStatus: "UNLOCKED",
          },
        })
        .catch(() => {});

      importedCount++;
    }

    return NextResponse.json({ importedCount });
  }

  return NextResponse.json({ error: "Unknown action" }, { status: 400 });
}
