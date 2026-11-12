import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { canManageClassroom } from "@/lib/classroom";
import { fileResponse } from "@/lib/file-response";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const notFound = () =>
  NextResponse.json({ error: "File not found" }, { status: 404 });

/** Only follow stored links that are plain web URLs. */
function externalRedirect(url: string) {
  return /^https?:\/\//i.test(url) ? NextResponse.redirect(url) : notFound();
}

/**
 * GET /api/classrooms/files/[fileId]?kind=item|submission&inline=1
 *
 * Access:
 *  - class material (kind=item): anyone enrolled in that classroom, or who
 *    manages it.
 *  - a submission file: the student who submitted it, or someone who manages
 *    that classroom. Other students never see each other's work.
 * A file the caller may not see answers 404, the same as a missing one.
 */
export async function GET(
  req: Request,
  { params }: { params: { fileId: string } }
) {
  const session = await auth();
  if (!session?.user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const user = { id: session.user.id, role: session.user.role };

  const { searchParams } = new URL(req.url);
  const kind = searchParams.get("kind") || "item"; // "item" | "submission"
  const inline = searchParams.get("inline") === "1";

  if (kind === "submission") {
    const file = await prisma.classroomSubmissionFile.findUnique({
      where: { id: params.fileId },
      include: {
        submission: {
          select: { studentId: true, item: { select: { classroomId: true } } },
        },
      },
    });
    if (!file) return notFound();

    const isOwner = file.submission.studentId === user.id;
    if (!isOwner && !(await canManageClassroom(user, file.submission.item.classroomId))) {
      return notFound();
    }

    if (file.url && !file.data) return externalRedirect(file.url);
    if (!file.data) return notFound();
    return fileResponse({
      data: file.data,
      filename: file.filename,
      mimeType: file.mimeType,
      inline,
    });
  }

  const attachment = await prisma.classroomAttachment.findUnique({
    where: { id: params.fileId },
    include: { item: { select: { classroomId: true } } },
  });
  if (!attachment) return notFound();

  const classroomId = attachment.item.classroomId;
  const enrolled = await prisma.classroomEnrollment.findUnique({
    where: { classroomId_userId: { classroomId, userId: user.id } },
    select: { id: true },
  });
  if (!enrolled && !(await canManageClassroom(user, classroomId))) {
    return notFound();
  }

  if (attachment.url && !attachment.data) return externalRedirect(attachment.url);
  if (!attachment.data) return notFound();
  return fileResponse({
    data: attachment.data,
    filename: attachment.filename,
    mimeType: attachment.mimeType,
    inline,
  });
}
