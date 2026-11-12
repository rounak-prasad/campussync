import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { canManageClassroom } from "@/lib/classroom";
import { notify } from "@/lib/notify";

export const dynamic = "force-dynamic";

export async function POST(
  req: Request,
  { params }: { params: { id: string; itemId: string } }
) {
  const session = await auth();
  if (!session?.user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const item = await prisma.classroomItem.findUnique({
    where: { id: params.itemId },
    select: {
      id: true,
      classroomId: true,
      title: true,
      dueDate: true,
      allowLateTurnIn: true,
      points: true,
    },
  });

  if (!item || item.classroomId !== params.id) {
    return NextResponse.json({ error: "Classwork item not found" }, { status: 404 });
  }

  const contentType = req.headers.get("content-type") || "";
  let textResponse = "";
  let action = "TURN_IN"; // "TURN_IN" | "UNSUBMIT"
  let externalLinks: { title: string; url: string }[] = [];
  const uploadedFiles: {
    filename: string;
    mimeType: string;
    size: number;
    data: Buffer;
  }[] = [];

  if (contentType.includes("multipart/form-data")) {
    const form = await req.formData();
    textResponse = String(form.get("textResponse") || "").trim();
    action = String(form.get("action") || "TURN_IN");

    const linksJson = form.get("links");
    if (linksJson) {
      try {
        externalLinks = JSON.parse(String(linksJson));
      } catch {
        externalLinks = [];
      }
    }

    const files = form.getAll("files");
    for (const entry of files) {
      if (entry instanceof File && entry.size > 0) {
        const ab = await entry.arrayBuffer();
        uploadedFiles.push({
          filename: entry.name,
          mimeType: entry.type || "application/octet-stream",
          size: entry.size,
          data: Buffer.from(ab),
        });
      }
    }
  } else {
    const body = await req.json().catch(() => ({}));
    textResponse = String(body.textResponse || "").trim();
    action = String(body.action || "TURN_IN");
    if (Array.isArray(body.links)) {
      externalLinks = body.links;
    }
  }

  const now = new Date();
  const isPastDue = item.dueDate ? now.getTime() > item.dueDate.getTime() : false;

  if (action === "TURN_IN" && isPastDue && !item.allowLateTurnIn) {
    return NextResponse.json(
      { error: "Late submissions are closed for this assignment." },
      { status: 400 }
    );
  }

  const status = action === "UNSUBMIT" ? "ASSIGNED" : "TURNED_IN";

  const submission = await prisma.classroomSubmission.upsert({
    where: {
      itemId_studentId: {
        itemId: item.id,
        studentId: session.user.id,
      },
    },
    update: {
      status,
      textResponse: textResponse || undefined,
      isLate: action === "TURN_IN" ? isPastDue : false,
      turnedInAt: action === "TURN_IN" ? now : null,
      files:
        uploadedFiles.length > 0 || externalLinks.length > 0
          ? {
              create: [
                ...uploadedFiles.map((f) => ({
                  filename: f.filename,
                  mimeType: f.mimeType,
                  size: f.size,
                  data: f.data,
                })),
                ...externalLinks
                  .filter((l) => l && l.url)
                  .map((l) => ({
                    filename: l.title || l.url,
                    mimeType: "text/uri-list",
                    size: 0,
                    url: l.url,
                  })),
              ],
            }
          : undefined,
    },
    create: {
      itemId: item.id,
      studentId: session.user.id,
      status,
      textResponse: textResponse || null,
      isLate: action === "TURN_IN" ? isPastDue : false,
      turnedInAt: action === "TURN_IN" ? now : null,
      files: {
        create: [
          ...uploadedFiles.map((f) => ({
            filename: f.filename,
            mimeType: f.mimeType,
            size: f.size,
            data: f.data,
          })),
          ...externalLinks
            .filter((l) => l && l.url)
            .map((l) => ({
              filename: l.title || l.url,
              mimeType: "text/uri-list",
              size: 0,
              url: l.url,
            })),
        ],
      },
    },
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
  });

  return NextResponse.json({ submission });
}

export async function PATCH(
  req: Request,
  { params }: { params: { id: string; itemId: string } }
) {
  const session = await auth();
  if (!session?.user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const isTeacher = await canManageClassroom(
    { id: session.user.id, role: session.user.role },
    params.id
  );
  if (!isTeacher) {
    return NextResponse.json(
      { error: "Only course instructors can grade submissions." },
      { status: 403 }
    );
  }

  const body = await req.json().catch(() => ({}));
  const studentId = String(body.studentId || "");
  if (!studentId) {
    return NextResponse.json({ error: "Missing studentId" }, { status: 400 });
  }

  const grade =
    body.grade !== undefined && body.grade !== null && body.grade !== ""
      ? Number(body.grade)
      : null;
  const feedback =
    body.feedback !== undefined ? String(body.feedback).trim() : null;

  const item = await prisma.classroomItem.findUnique({
    where: { id: params.itemId },
    include: { classroom: { select: { name: true } } },
  });
  if (!item || item.classroomId !== params.id) {
    return NextResponse.json({ error: "Assignment not found" }, { status: 404 });
  }

  const submission = await prisma.classroomSubmission.upsert({
    where: {
      itemId_studentId: {
        itemId: item.id,
        studentId,
      },
    },
    update: {
      grade,
      feedback,
      status: grade !== null ? "GRADED" : "RETURNED",
      gradedById: session.user.id,
      gradedAt: new Date(),
    },
    create: {
      itemId: item.id,
      studentId,
      grade,
      feedback,
      status: grade !== null ? "GRADED" : "RETURNED",
      gradedById: session.user.id,
      gradedAt: new Date(),
    },
    include: {
      student: {
        select: {
          id: true,
          name: true,
          email: true,
          studentProfile: {
            select: { rollNo: true, section: true, currentSemester: true },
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
  });

  // Notify student that their assignment was graded/returned
  await notify(
    studentId,
    {
      title: `[${item.classroom.name}] Graded: ${item.title}`,
      body: `Your submission for "${item.title}" has been returned${
        grade !== null ? ` with a score of ${grade}/${item.points ?? 100}` : ""
      }.${feedback ? ` Feedback: "${feedback}"` : ""}`,
      url: `/student/classroom?classId=${params.id}`,
    },
    "ROUTINE"
  ).catch(() => undefined);

  return NextResponse.json({ submission });
}
