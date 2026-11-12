import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";

export async function POST(
  req: Request,
  { params }: { params: { id: string } }
) {
  const session = await auth();
  if (!session?.user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const body = await req.json().catch(() => ({}));
  const itemId = String(body.itemId || "");
  const submissionId = body.submissionId ? String(body.submissionId) : null;
  const text = String(body.body || "").trim();

  if (!itemId || !text) {
    return NextResponse.json(
      { error: "Comment text and itemId are required." },
      { status: 400 }
    );
  }

  const classroom = await prisma.classroom.findUnique({
    where: { id: params.id },
    select: { id: true, allowStudentComments: true },
  });
  if (!classroom) {
    return NextResponse.json({ error: "Classroom not found" }, { status: 404 });
  }

  if (session.user.role === "STUDENT" && !classroom.allowStudentComments) {
    return NextResponse.json(
      { error: "Comments are disabled by the instructor for this classroom." },
      { status: 403 }
    );
  }

  const comment = await prisma.classroomComment.create({
    data: {
      itemId,
      submissionId,
      authorId: session.user.id,
      authorName: session.user.name || session.user.email || "Member",
      authorRole: session.user.role,
      body: text,
    },
  });

  return NextResponse.json({ comment }, { status: 201 });
}
