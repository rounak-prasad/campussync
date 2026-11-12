import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import {
  generateUniqueJoinCode,
  syncCohortStudentsToClassroom,
} from "@/lib/classroom";

export const dynamic = "force-dynamic";

export async function GET() {
  const session = await auth();
  if (!session?.user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const userId = session.user.id;
  const role = session.user.role;

  // If signed-in user is a STUDENT, auto-enroll them into any active classroom
  // that matches their StudentProfile (branchUnitId + currentSemester) if not already enrolled.
  let studentProfile: {
    rollNo: string;
    branchUnitId: string;
    currentSemester: number;
    section: string | null;
  } | null = null;

  if (role === "STUDENT") {
    studentProfile = await prisma.studentProfile.findUnique({
      where: { userId },
      select: {
        rollNo: true,
        branchUnitId: true,
        currentSemester: true,
        section: true,
      },
    });

    if (studentProfile) {
      const matchingClassrooms = await prisma.classroom.findMany({
        where: {
          isArchived: false,
          unitId: studentProfile.branchUnitId,
          OR: [
            { semester: studentProfile.currentSemester },
            { semester: null },
          ],
        },
        select: { id: true, section: true },
      });

      const eligibleIds = matchingClassrooms
        .filter(
          (c) =>
            !c.section ||
            !studentProfile?.section ||
            c.section.toLowerCase().includes(studentProfile.section.toLowerCase())
        )
        .map((c) => c.id);

      if (eligibleIds.length > 0) {
        await prisma.classroomEnrollment.createMany({
          data: eligibleIds.map((classroomId) => ({
            classroomId,
            userId,
            role: "STUDENT",
          })),
          skipDuplicates: true,
        });
      }
    }
  }

  const [classrooms, academicUnits] = await Promise.all([
    prisma.classroom.findMany({
      where:
        role === "STUDENT"
          ? {
              isArchived: false,
              enrollments: { some: { userId } },
            }
          : {
              isArchived: false,
            },
      orderBy: { updatedAt: "desc" },
      include: {
        unit: { select: { id: true, name: true, code: true } },
        createdBy: { select: { id: true, name: true, email: true } },
        _count: {
          select: {
            enrollments: true,
            items: true,
          },
        },
        enrollments: {
          where: { userId },
          select: { role: true },
        },
        items: {
          where: {
            type: { in: ["ASSIGNMENT", "QUIZ_ASSIGNMENT", "QUESTION"] },
          },
          orderBy: { dueDate: "asc" },
          select: {
            id: true,
            title: true,
            type: true,
            dueDate: true,
            points: true,
            submissions:
              role === "STUDENT"
                ? {
                    where: { studentId: userId },
                    select: {
                      id: true,
                      status: true,
                      grade: true,
                      isLate: true,
                      turnedInAt: true,
                    },
                  }
                : {
                    select: {
                      id: true,
                      status: true,
                    },
                  },
          },
        },
      },
    }),
    prisma.unit.findMany({
      where: { type: "ACADEMIC", isActive: true },
      orderBy: { name: "asc" },
      select: { id: true, name: true, code: true },
    }),
  ]);

  const formatted = classrooms.map((c) => {
    const myEnrollmentRole =
      c.enrollments[0]?.role ??
      (c.createdById === userId || role === "SUPER_ADMIN" || role === "LEADERSHIP"
        ? "TEACHER"
        : null);

    return {
      id: c.id,
      name: c.name,
      subjectCode: c.subjectCode,
      section: c.section,
      room: c.room,
      semester: c.semester,
      description: c.description,
      joinCode: c.joinCode,
      bannerTheme: c.bannerTheme,
      unit: c.unit,
      createdBy: c.createdBy,
      memberCount: c._count.enrollments,
      itemCount: c._count.items,
      myRole: myEnrollmentRole,
      canManage:
        c.createdById === userId ||
        myEnrollmentRole === "TEACHER" ||
        myEnrollmentRole === "CO_TEACHER" ||
        role === "SUPER_ADMIN" ||
        role === "LEADERSHIP",
      upcomingWork: c.items.map((item) => ({
        id: item.id,
        title: item.title,
        type: item.type,
        dueDate: item.dueDate ? item.dueDate.toISOString() : null,
        points: item.points,
        mySubmission:
          role === "STUDENT" ? item.submissions[0] ?? null : undefined,
        turnedInCount:
          role !== "STUDENT"
            ? item.submissions.filter(
                (s) => s.status === "TURNED_IN" || s.status === "GRADED"
              ).length
            : undefined,
      })),
    };
  });

  return NextResponse.json({
    classrooms: formatted,
    academicUnits,
    viewer: {
      id: userId,
      name: session.user.name,
      email: session.user.email,
      role,
      studentProfile,
    },
  });
}

export async function POST(req: Request) {
  const session = await auth();
  if (!session?.user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  if (session.user.role === "STUDENT") {
    return NextResponse.json(
      { error: "Only faculty, department staff, or leadership can create classrooms." },
      { status: 403 }
    );
  }

  const body = await req.json().catch(() => ({}));
  const name = String(body.name ?? "").trim();
  if (!name) {
    return NextResponse.json(
      { error: "Classroom / Course name is required." },
      { status: 400 }
    );
  }

  const subjectCode = body.subjectCode ? String(body.subjectCode).trim() : null;
  const section = body.section ? String(body.section).trim() : null;
  const room = body.room ? String(body.room).trim() : null;
  const semester =
    body.semester != null && body.semester !== ""
      ? Number(body.semester)
      : null;
  const description = body.description ? String(body.description).trim() : null;
  const bannerTheme = body.bannerTheme ? String(body.bannerTheme) : "indigo";
  const unitId = body.unitId ? String(body.unitId) : null;
  const autoEnrollCohort = body.autoEnrollCohort !== false;

  const joinCode = await generateUniqueJoinCode();

  const classroom = await prisma.classroom.create({
    data: {
      name,
      subjectCode,
      section,
      room,
      semester,
      description,
      joinCode,
      bannerTheme,
      unitId,
      createdById: session.user.id,
      enrollments: {
        create: {
          userId: session.user.id,
          role: "TEACHER",
        },
      },
      topics: {
        create: [
          { name: "Lecture Notes & Study Material", sortOrder: 1 },
          { name: "Assignments & Lab Sheets", sortOrder: 2 },
          { name: "Syllabus & Question Banks", sortOrder: 3 },
        ],
      },
    },
  });

  let enrolledStudents = 0;
  if (autoEnrollCohort && (unitId || semester != null)) {
    const syncRes = await syncCohortStudentsToClassroom({
      classroomId: classroom.id,
      unitId,
      semester,
      section,
    });
    enrolledStudents = syncRes.addedCount;
  }

  return NextResponse.json(
    {
      classroom,
      enrolledStudents,
    },
    { status: 201 }
  );
}
