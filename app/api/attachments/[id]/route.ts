import { NextResponse } from "next/server";

import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { fileResponse } from "@/lib/file-response";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

// GET /api/attachments/[id] — stream the file (access-controlled)
export async function GET(
  _req: Request,
  { params }: { params: { id: string } }
) {
  const attachment = await prisma.attachment.findUnique({
    where: { id: params.id },
    include: {
      notice: {
        select: {
          isPublic: true,
          targets: { select: { unitId: true } },
        },
      },
    },
  });

  if (!attachment) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }

  // Access rules:
  //  - public notice → anyone (incl. students with no login)
  //  - SUPER_ADMIN / LEADERSHIP → any notice
  //  - unit member   → notices that target any unit they belong to
  const session = await auth();
  const role = session?.user?.role;

  let isTargetedMember = false;
  if (role === "STAFF" && session?.user?.id && !attachment.notice.isPublic) {
    const memberships = await prisma.membership.findMany({
      where: { userId: session.user.id },
      select: { unitId: true },
    });
    const mine = new Set(memberships.map((m) => m.unitId));
    isTargetedMember = attachment.notice.targets.some((t) => mine.has(t.unitId));
  }

  const allowed =
    attachment.notice.isPublic ||
    role === "SUPER_ADMIN" ||
    role === "LEADERSHIP" ||
    isTargetedMember;

  if (!allowed) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  return fileResponse({
    data: attachment.data,
    filename: attachment.filename,
    mimeType: attachment.mimeType,
  });
}

// DELETE /api/attachments/[id] — remove an attachment (admin only)
export async function DELETE(
  _req: Request,
  { params }: { params: { id: string } }
) {
  const session = await auth();
  if (!session?.user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  if (session.user.role !== "SUPER_ADMIN") {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  await prisma.attachment.delete({ where: { id: params.id } });
  return NextResponse.json({ ok: true });
}
