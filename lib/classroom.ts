import { prisma } from "@/lib/prisma";
import { notifyMany } from "@/lib/notify";
import type { GlobalRole } from "@prisma/client";

const JOIN_CODE_CHARS = "abcdefghjkmnpqrstuvwxyz23456789";

export function generateJoinCode(length = 7): string {
  let code = "";
  for (let i = 0; i < length; i++) {
    code += JOIN_CODE_CHARS[Math.floor(Math.random() * JOIN_CODE_CHARS.length)];
  }
  return code;
}

export async function generateUniqueJoinCode(): Promise<string> {
  for (let attempt = 0; attempt < 10; attempt++) {
    const candidate = generateJoinCode(7);
    const existing = await prisma.classroom.findUnique({
      where: { joinCode: candidate },
      select: { id: true },
    });
    if (!existing) return candidate;
  }
  return `cgu${Date.now().toString(36).slice(-4)}`;
}

/**
 * Auto-enrolls all matching students from StudentProfile (by branchUnitId, semester,
 * and optional section) into a classroom as STUDENT. Returns count of newly added students.
 */
export async function syncCohortStudentsToClassroom(opts: {
  classroomId: string;
  unitId?: string | null;
  semester?: number | null;
  section?: string | null;
}): Promise<{ addedCount: number; totalMatched: number; studentUserIds: string[] }> {
  const whereProfile: Record<string, unknown> = {};
  if (opts.unitId) whereProfile.branchUnitId = opts.unitId;
  if (opts.semester != null && !Number.isNaN(Number(opts.semester))) {
    whereProfile.currentSemester = Number(opts.semester);
  }
  if (opts.section && opts.section.trim() !== "") {
    whereProfile.section = opts.section.trim();
  }

  const profiles = await prisma.studentProfile.findMany({
    where: whereProfile,
    select: { userId: true },
  });

  if (profiles.length === 0) {
    return { addedCount: 0, totalMatched: 0, studentUserIds: [] };
  }

  const existing = await prisma.classroomEnrollment.findMany({
    where: { classroomId: opts.classroomId },
    select: { userId: true },
  });
  const existingSet = new Set(existing.map((e) => e.userId));

  const toCreate = profiles
    .map((p) => p.userId)
    .filter((uid) => !existingSet.has(uid));

  if (toCreate.length > 0) {
    await prisma.classroomEnrollment.createMany({
      data: toCreate.map((userId) => ({
        classroomId: opts.classroomId,
        userId,
        role: "STUDENT",
      })),
      skipDuplicates: true,
    });
  }

  return {
    addedCount: toCreate.length,
    totalMatched: profiles.length,
    studentUserIds: toCreate,
  };
}

/**
 * Checks whether a user can manage (act as professor/teacher in) a classroom.
 */
export async function canManageClassroom(
  user: { id: string; role: GlobalRole },
  classroomId: string
): Promise<boolean> {
  if (user.role === "SUPER_ADMIN" || user.role === "LEADERSHIP") return true;

  const classroom = await prisma.classroom.findUnique({
    where: { id: classroomId },
    select: {
      createdById: true,
      unitId: true,
      enrollments: {
        where: { userId: user.id },
        select: { role: true },
      },
    },
  });
  if (!classroom) return false;
  if (classroom.createdById === user.id) return true;
  if (
    classroom.enrollments.some(
      (e) => e.role === "TEACHER" || e.role === "CO_TEACHER"
    )
  ) {
    return true;
  }

  // Also allow unit HEAD or DEPUTY of the classroom's academic department
  if (classroom.unitId && user.role === "STAFF") {
    const membership = await prisma.membership.findUnique({
      where: {
        userId_unitId: {
          userId: user.id,
          unitId: classroom.unitId,
        },
      },
      select: { role: true },
    });
    if (membership && (membership.role === "HEAD" || membership.role === "DEPUTY")) {
      return true;
    }
  }

  return false;
}

/**
 * Notifies enrolled students when a professor posts a new Assignment, Quiz, Material, or Announcement.
 */
export async function notifyClassroomStudents(opts: {
  classroomId: string;
  classroomName: string;
  itemTitle: string;
  itemType: string;
  dueDate?: Date | null;
  authorId: string;
}): Promise<void> {
  try {
    const enrollments = await prisma.classroomEnrollment.findMany({
      where: {
        classroomId: opts.classroomId,
        role: "STUDENT",
        userId: { not: opts.authorId },
      },
      select: { userId: true },
    });
    const studentIds = enrollments.map((e) => e.userId);
    if (studentIds.length === 0) return;

    const dueLabel = opts.dueDate
      ? ` · Due ${opts.dueDate.toLocaleDateString("en-IN", {
          day: "2-digit",
          month: "short",
          year: "numeric",
        })}`
      : "";

    await notifyMany(
      studentIds,
      {
        title: `[${opts.classroomName}] New ${opts.itemType.replace("_", " ").toLowerCase()}: ${opts.itemTitle}`,
        body: `Your professor posted "${opts.itemTitle}" in ${opts.classroomName}${dueLabel}. Open CampusSync Classroom to view files and submit your work.`,
        url: `/student/classroom?classId=${opts.classroomId}`,
      },
      opts.itemType === "ASSIGNMENT" || opts.itemType === "QUIZ_ASSIGNMENT"
        ? "HIGH"
        : "ROUTINE"
    );
  } catch (err) {
    console.error("[classroom] Failed to notify students:", err);
  }
}
