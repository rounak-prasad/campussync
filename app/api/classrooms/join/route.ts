import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  const session = await auth();
  if (!session?.user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const body = await req.json().catch(() => ({}));
  const rawCode = String(body.joinCode ?? "")
    .trim()
    .toLowerCase();

  if (!rawCode) {
    return NextResponse.json(
      { error: "Please enter a valid 7-character class code." },
      { status: 400 }
    );
  }

  const classroom = await prisma.classroom.findUnique({
    where: { joinCode: rawCode },
    select: {
      id: true,
      name: true,
      subjectCode: true,
      isArchived: true,
    },
  });

  if (!classroom || classroom.isArchived) {
    return NextResponse.json(
      { error: "No active classroom found with that class code." },
      { status: 404 }
    );
  }

  // A class code is handed out to students, so it only ever grants the
  // student role. Co-teachers are added by the class teacher from the People
  // tab (PATCH /api/classrooms/[id]), never by knowing the code.
  const role = "STUDENT" as const;

  const enrollment = await prisma.classroomEnrollment.upsert({
    where: {
      classroomId_userId: {
        classroomId: classroom.id,
        userId: session.user.id,
      },
    },
    update: {},
    create: {
      classroomId: classroom.id,
      userId: session.user.id,
      role,
    },
  });

  return NextResponse.json({
    joined: true,
    classroomId: classroom.id,
    classroomName: classroom.name,
    role: enrollment.role,
  });
}
