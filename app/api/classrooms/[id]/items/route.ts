import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import {
  canManageClassroom,
  notifyClassroomStudents,
} from "@/lib/classroom";
import type { ClassroomItemType } from "@prisma/client";

export const dynamic = "force-dynamic";

export async function POST(
  req: Request,
  { params }: { params: { id: string } }
) {
  const session = await auth();
  if (!session?.user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const classroom = await prisma.classroom.findUnique({
    where: { id: params.id },
    select: {
      id: true,
      name: true,
      allowStudentPosts: true,
    },
  });
  if (!classroom) {
    return NextResponse.json({ error: "Classroom not found" }, { status: 404 });
  }

  const isTeacher = await canManageClassroom(
    { id: session.user.id, role: session.user.role },
    params.id
  );

  const contentType = req.headers.get("content-type") || "";
  let type: ClassroomItemType = "ANNOUNCEMENT";
  let title = "";
  let description = "";
  let topicId: string | null = null;
  let topicName: string | null = null;
  let points: number | null = null;
  let dueDate: Date | null = null;
  let allowLateTurnIn = true;
  let isPinned = false;
  let externalLinks: { title: string; url: string }[] = [];
  const uploadedFiles: {
    filename: string;
    mimeType: string;
    size: number;
    data: Buffer;
  }[] = [];

  if (contentType.includes("multipart/form-data")) {
    const form = await req.formData();
    type = (String(form.get("type") || "ANNOUNCEMENT") as ClassroomItemType);
    title = String(form.get("title") || "").trim();
    description = String(form.get("description") || "").trim();
    topicId = form.get("topicId") ? String(form.get("topicId")) : null;
    topicName = form.get("topicName") ? String(form.get("topicName")).trim() : null;
    const rawPoints = form.get("points");
    if (rawPoints !== null && rawPoints !== "") {
      points = Number(rawPoints);
    }
    const rawDue = form.get("dueDate");
    if (rawDue && String(rawDue).trim() !== "") {
      const parsed = new Date(String(rawDue));
      if (!Number.isNaN(parsed.getTime())) dueDate = parsed;
    }
    allowLateTurnIn = form.get("allowLateTurnIn") !== "false";
    isPinned = form.get("isPinned") === "true";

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
    type = (body.type || "ANNOUNCEMENT") as ClassroomItemType;
    title = String(body.title || "").trim();
    description = String(body.description || "").trim();
    topicId = body.topicId ? String(body.topicId) : null;
    topicName = body.topicName ? String(body.topicName).trim() : null;
    if (body.points !== undefined && body.points !== null && body.points !== "") {
      points = Number(body.points);
    }
    if (body.dueDate) {
      const parsed = new Date(body.dueDate);
      if (!Number.isNaN(parsed.getTime())) dueDate = parsed;
    }
    allowLateTurnIn = body.allowLateTurnIn !== false;
    isPinned = Boolean(body.isPinned);
    if (Array.isArray(body.links)) {
      externalLinks = body.links;
    }
  }

  // Students can only post ANNOUNCEMENT items if allowStudentPosts is true
  if (!isTeacher) {
    if (type !== "ANNOUNCEMENT" || !classroom.allowStudentPosts) {
      return NextResponse.json(
        {
          error:
            "Only professors can post assignments, quizzes, or study materials.",
        },
        { status: 403 }
      );
    }
  }

  if (!title && type === "ANNOUNCEMENT") {
    title =
      description.slice(0, 72) + (description.length > 72 ? "…" : "") ||
      "Class Announcement";
  }

  if (!title) {
    return NextResponse.json(
      { error: "Title is required for classwork items." },
      { status: 400 }
    );
  }

  // Resolve or create topic if topicName provided
  if (!topicId && topicName && isTeacher) {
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
    topicId = topic.id;
  }

  const item = await prisma.classroomItem.create({
    data: {
      classroomId: params.id,
      topicId,
      authorId: session.user.id,
      type,
      title,
      description,
      points:
        type === "ASSIGNMENT" || type === "QUIZ_ASSIGNMENT" || type === "QUESTION"
          ? points ?? 100
          : null,
      dueDate,
      allowLateTurnIn,
      isPinned: isTeacher ? isPinned : false,
      attachments: {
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
      topic: { select: { id: true, name: true } },
      author: { select: { id: true, name: true, email: true, role: true } },
      attachments: {
        select: {
          id: true,
          filename: true,
          mimeType: true,
          size: true,
          url: true,
          createdAt: true,
        },
      },
      comments: true,
      submissions: true,
    },
  });

  // Notify enrolled students in the background
  await notifyClassroomStudents({
    classroomId: classroom.id,
    classroomName: classroom.name,
    itemTitle: item.title,
    itemType: item.type,
    dueDate: item.dueDate,
    authorId: session.user.id,
  });

  return NextResponse.json({ item }, { status: 201 });
}

export async function DELETE(
  req: Request,
  { params }: { params: { id: string } }
) {
  const session = await auth();
  if (!session?.user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { searchParams } = new URL(req.url);
  const itemId = searchParams.get("itemId");
  if (!itemId) {
    return NextResponse.json({ error: "Missing itemId" }, { status: 400 });
  }

  const existing = await prisma.classroomItem.findUnique({
    where: { id: itemId },
    select: { id: true, authorId: true, classroomId: true },
  });
  if (!existing || existing.classroomId !== params.id) {
    return NextResponse.json({ error: "Item not found" }, { status: 404 });
  }

  const isTeacher = await canManageClassroom(
    { id: session.user.id, role: session.user.role },
    params.id
  );
  if (!isTeacher && existing.authorId !== session.user.id) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  await prisma.classroomItem.delete({ where: { id: itemId } });
  return NextResponse.json({ deleted: true });
}
