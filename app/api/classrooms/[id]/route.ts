import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import {
  canManageClassroom,
  generateUniqueJoinCode,
  syncCohortStudentsToClassroom,
} from "@/lib/classroom";

export const dynamic = "force-dynamic";

export async function GET(
  _req: Request,
  { params }: { params: { id: string } }
) {
  const session = await auth();
  if (!session?.user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const userId = session.user.id;
  const isTeacher = await canManageClassroom(
    { id: userId, role: session.user.role },
    params.id
  );

  const classroom = await prisma.classroom.findUnique({
    where: { id: params.id },
    include: {
      unit: { select: { id: true, name: true, code: true } },
      createdBy: { select: { id: true, name: true, email: true } },
      topics: {
        orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }],
      },
      enrollments: {
        orderBy: [{ role: "asc" }, { joinedAt: "asc" }],
        include: {
          user: {
            select: {
              id: true,
              name: true,
              email: true,
              role: true,
              attendance: {
                orderBy: { syncedAt: "desc" },
                take: 1,
                select: { percentage: true, term: true },
              },
              studentProfile: {
                select: {
                  rollNo: true,
                  currentSemester: true,
                  section: true,
                  cgpa: true,
                  activeBacklogs: true,
                  proctorName: true,
                  branch: { select: { code: true, name: true } },
                },
              },
            },
          },
        },
      },
      items: {
        orderBy: [{ isPinned: "desc" }, { createdAt: "desc" }],
        include: {
          topic: { select: { id: true, name: true } },
          author: { select: { id: true, name: true, email: true, role: true } },
          attachments: {
            orderBy: { createdAt: "asc" },
            select: {
              id: true,
              filename: true,
              mimeType: true,
              size: true,
              url: true,
              createdAt: true,
            },
          },
          comments: {
            where: { submissionId: null },
            orderBy: { createdAt: "asc" },
          },
          submissions: isTeacher
            ? {
                orderBy: { updatedAt: "desc" },
                include: {
                  student: {
                    select: {
                      id: true,
                      name: true,
                      email: true,
                      studentProfile: {
                        select: {
                          rollNo: true,
                          section: true,
                          currentSemester: true,
                        },
                      },
                    },
                  },
                  files: {
                    select: {
                      id: true,
                      filename: true,
                      mimeType: true,
                      size: true,
                      url: true,
                      createdAt: true,
                    },
                  },
                },
              }
            : {
                where: { studentId: userId },
                include: {
                  files: {
                    select: {
                      id: true,
                      filename: true,
                      mimeType: true,
                      size: true,
                      url: true,
                      createdAt: true,
                    },
                  },
                },
              },
        },
      },
    },
  });

  if (!classroom) {
    return NextResponse.json({ error: "Classroom not found" }, { status: 404 });
  }

  return NextResponse.json({
    classroom,
    canManage: isTeacher,
  });
}

export async function PATCH(
  req: Request,
  { params }: { params: { id: string } }
) {
  const session = await auth();
  if (!session?.user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const allowed = await canManageClassroom(
    { id: session.user.id, role: session.user.role },
    params.id
  );
  if (!allowed) {
    return NextResponse.json(
      { error: "Only course instructors can update classroom settings." },
      { status: 403 }
    );
  }

  const body = await req.json().catch(() => ({}));

  // 1-click Sync Cohort Students action
  if (body.action === "syncCohort") {
    const current = await prisma.classroom.findUnique({
      where: { id: params.id },
      select: { id: true, unitId: true, semester: true, section: true },
    });
    if (!current) {
      return NextResponse.json({ error: "Classroom not found" }, { status: 404 });
    }
    const syncRes = await syncCohortStudentsToClassroom({
      classroomId: current.id,
      unitId: body.unitId !== undefined ? body.unitId : current.unitId,
      semester: body.semester !== undefined ? body.semester : current.semester,
      section: body.section !== undefined ? body.section : current.section,
    });
    return NextResponse.json({
      synced: true,
      ...syncRes,
    });
  }

  // Record Live Lecture Attendance & update AttendanceSummary
  if (body.action === "recordLectureAttendance") {
    const records: { studentId: string; status: "PRESENT" | "ABSENT" | "LATE" | "MEDICAL" }[] =
      Array.isArray(body.records) ? body.records : [];
    const lectureDate = String(body.lectureDate || new Date().toISOString().slice(0, 10));
    const topicCovered = String(body.topicCovered || "Regular Lecture Session").trim();

    let updatedCount = 0;
    let rectaRiskCount = 0;

    for (const rec of records) {
      const existing = await prisma.attendanceSummary.findFirst({
        where: { studentId: rec.studentId },
        orderBy: { syncedAt: "desc" },
      });
      const basePct = existing?.percentage ?? 82;
      const delta =
        rec.status === "PRESENT"
          ? 1.5
          : rec.status === "LATE" || rec.status === "MEDICAL"
          ? 0.5
          : -3.0;
      const nextPct = Math.round(Math.max(40, Math.min(100, basePct + delta)) * 10) / 10;
      const term = existing?.term || "Odd 2026-27";

      await prisma.attendanceSummary.upsert({
        where: {
          studentId_term: { studentId: rec.studentId, term },
        },
        update: {
          percentage: nextPct,
          syncedAt: new Date(),
        },
        create: {
          studentId: rec.studentId,
          term,
          percentage: nextPct,
        },
      });

      if (nextPct < 75) {
        rectaRiskCount++;
        await prisma.noDuesClearance
          .updateMany({
            where: { studentId: rec.studentId },
            data: {
              proctorStatus: "PENDING",
              proctorNote: `Attendance ${nextPct}% (<75% threshold after ${lectureDate} lecture — Recta/Condonation required)`,
              admitCardStatus: "LOCKED_DUES",
            },
          })
          .catch(() => {});
      }
      updatedCount++;
    }

    // Also post a stream summary if requested
    if (body.postSummaryToStream) {
      const presentCount = records.filter((r) => r.status === "PRESENT").length;
      const absentCount = records.filter((r) => r.status === "ABSENT").length;
      await prisma.classroomItem.create({
        data: {
          classroomId: params.id,
          authorId: session.user.id,
          type: "ANNOUNCEMENT",
          title: `📋 Lecture Attendance Recorded (${lectureDate}) — ${topicCovered}`,
          description: `Attendance synced to University ERP for "${topicCovered}": ${presentCount} Present, ${absentCount} Absent, ${
            records.length - presentCount - absentCount
          } Excused/Late. (${rectaRiskCount} student(s) currently below 75% Recta threshold).`,
        },
      });
    }

    return NextResponse.json({
      updatedCount,
      rectaRiskCount,
      lectureDate,
    });
  }

  // 1-Click Sync Classroom Attendance & Grades to Inter-Department Airtable Studio
  if (body.action === "syncRectaToAirtable") {
    const classroom = await prisma.classroom.findUnique({
      where: { id: params.id },
      include: {
        unit: true,
        enrollments: {
          where: { role: "STUDENT" },
          include: {
            user: {
              include: {
                studentProfile: { include: { branch: true } },
                attendance: { orderBy: { syncedAt: "desc" }, take: 1 },
              },
            },
          },
        },
        items: {
          where: {
            type: { in: ["ASSIGNMENT", "QUIZ_ASSIGNMENT", "QUESTION"] },
          },
          include: { submissions: true },
        },
      },
    });

    if (!classroom) {
      return NextResponse.json({ error: "Classroom not found" }, { status: 404 });
    }

    const examUnit = await prisma.unit.findFirst({ where: { code: "EXAM" } });
    const columns = [
      { id: "col-roll", name: "Roll No", type: "text" },
      { id: "col-name", name: "Student Name", type: "text" },
      { id: "col-branch", name: "Branch", type: "select", options: ["CSE", "AIML", "ECE", "ME"] },
      { id: "col-sec", name: "Section", type: "text" },
      { id: "col-att", name: "Live Attendance %", type: "number" },
      { id: "col-score", name: "Coursework Avg %", type: "number" },
      { id: "col-cat", name: "Academic Standing", type: "select", options: ["Regular (>=75%)", "Recta / Remedial (<75%)", "Condonation Review"] },
      { id: "col-proctor", name: "Assigned Proctor", type: "text" },
      { id: "col-room", name: "Remedial / Exam Room", type: "text" },
    ];

    const rows = classroom.enrollments.map((enr, idx) => {
      const sp = enr.user.studentProfile;
      const attPct = enr.user.attendance[0]?.percentage ?? 85;
      let earned = 0;
      let possible = 0;
      for (const item of classroom.items) {
        const sub = item.submissions.find((s) => s.studentId === enr.user.id);
        if (sub?.grade != null) {
          earned += sub.grade;
          possible += item.points ?? 100;
        }
      }
      const avgScore = possible > 0 ? Math.round((earned / possible) * 100) : 85;
      const isRecta = attPct < 75 || avgScore < 50;

      return {
        id: `cr-${idx + 1}`,
        cells: {
          "col-roll": sp?.rollNo || `STU-${idx + 1}`,
          "col-name": enr.user.name,
          "col-branch": sp?.branch?.code || classroom.unit?.code || "CSE",
          "col-sec": sp?.section ? `Sec ${sp.section}` : "Sec A",
          "col-att": attPct,
          "col-score": avgScore,
          "col-cat": isRecta ? "Recta / Remedial (<75%)" : "Regular (>=75%)",
          "col-proctor": sp?.proctorName || "Prof. I. Sheikh",
          "col-room": isRecta ? "ME-204 (Recta Batch)" : classroom.room || "NB-101",
        },
      };
    });

    const table = await prisma.sharedDataTable.create({
      data: {
        title: `[Classroom Sync] ${classroom.subjectCode || ""} ${classroom.name} — Attendance & Recta Sheet`,
        subtitle: `Auto-synced from Google Classroom (${rows.length} students) · Shared with EXAM & ${classroom.unit?.code || "Department"}`,
        ownerUnitId: classroom.unitId,
        createdById: session.user.id,
        lastEditedById: session.user.id,
        lastEditedByName: session.user.name || "Course Instructor",
        lastEditedUnitCode: classroom.unit?.code || "CSE",
        columns,
        rows,
        groupByColId: "col-cat",
        subGroupByColId: "col-sec",
        sortColId: "col-att",
        sortDir: "asc",
        isInstitutionWide: true,
        ...(examUnit && examUnit.id !== classroom.unitId
          ? {
              shares: {
                create: [{ unitId: examUnit.id, accessLevel: "EDIT" }],
              },
            }
          : {}),
        editLogs: {
          create: {
            actorId: session.user.id,
            actorName: session.user.name || "Instructor",
            unitCode: classroom.unit?.code || "CSE",
            summary: `Synced live Classroom attendance & grades (${rows.filter((r) => r.cells["col-cat"] !== "Regular (>=75%)").length} Recta students flagged)`,
            version: 1,
          },
        },
      },
    });

    return NextResponse.json({
      tableId: table.id,
      title: table.title,
      rowCount: rows.length,
    });
  }

  // Create a new Topic
  if (body.action === "createTopic") {
    const topicName = String(body.topicName ?? "").trim();
    if (!topicName) {
      return NextResponse.json(
        { error: "Topic name is required" },
        { status: 400 }
      );
    }
    const topic = await prisma.classroomTopic.upsert({
      where: {
        classroomId_name: {
          classroomId: params.id,
          name: topicName,
        },
      },
      update: {},
      create: {
        classroomId: params.id,
        name: topicName,
      },
    });
    return NextResponse.json({ topic });
  }

  // Enroll a specific user by email or rollNo
  if (body.action === "enrollMember") {
    const identifier = String(body.identifier ?? "").trim();
    const memberRole = body.role === "CO_TEACHER" ? "CO_TEACHER" : "STUDENT";
    if (!identifier) {
      return NextResponse.json(
        { error: "Enter an email or student roll number." },
        { status: 400 }
      );
    }

    let targetUser = await prisma.user.findUnique({
      where: { email: identifier.toLowerCase() },
      select: { id: true, name: true, email: true },
    });

    if (!targetUser) {
      const profile = await prisma.studentProfile.findUnique({
        where: { rollNo: identifier },
        include: { user: { select: { id: true, name: true, email: true } } },
      });
      if (profile?.user) targetUser = profile.user;
    }

    if (!targetUser) {
      return NextResponse.json(
        { error: `No user found with email or Roll No "${identifier}".` },
        { status: 404 }
      );
    }

    const enrollment = await prisma.classroomEnrollment.upsert({
      where: {
        classroomId_userId: {
          classroomId: params.id,
          userId: targetUser.id,
        },
      },
      update: { role: memberRole },
      create: {
        classroomId: params.id,
        userId: targetUser.id,
        role: memberRole,
      },
    });

    return NextResponse.json({ enrollment, user: targetUser });
  }

  const data: Record<string, unknown> = {};
  if (body.name !== undefined) data.name = String(body.name).trim();
  if (body.subjectCode !== undefined)
    data.subjectCode = body.subjectCode ? String(body.subjectCode).trim() : null;
  if (body.section !== undefined)
    data.section = body.section ? String(body.section).trim() : null;
  if (body.room !== undefined)
    data.room = body.room ? String(body.room).trim() : null;
  if (body.semester !== undefined)
    data.semester =
      body.semester !== null && body.semester !== ""
        ? Number(body.semester)
        : null;
  if (body.description !== undefined)
    data.description = body.description ? String(body.description).trim() : null;
  if (body.bannerTheme !== undefined) data.bannerTheme = String(body.bannerTheme);
  if (body.allowStudentPosts !== undefined)
    data.allowStudentPosts = Boolean(body.allowStudentPosts);
  if (body.allowStudentComments !== undefined)
    data.allowStudentComments = Boolean(body.allowStudentComments);
  if (body.regenerateJoinCode) {
    data.joinCode = await generateUniqueJoinCode();
  }

  const updated = await prisma.classroom.update({
    where: { id: params.id },
    data,
  });

  return NextResponse.json({ classroom: updated });
}

export async function DELETE(
  _req: Request,
  { params }: { params: { id: string } }
) {
  const session = await auth();
  if (!session?.user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const allowed = await canManageClassroom(
    { id: session.user.id, role: session.user.role },
    params.id
  );
  if (!allowed) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  await prisma.classroom.update({
    where: { id: params.id },
    data: { isArchived: true },
  });

  return NextResponse.json({ archived: true });
}
