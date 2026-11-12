import { NextResponse } from "next/server";

import { prisma } from "@/lib/prisma";
import { can, getPermissionUser } from "@/lib/permissions";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const MAX_FILE_SIZE = 8 * 1024 * 1024; // 8 MB

// POST /api/notices/[id]/attachments — upload one or more files (such as
// generated Sitting Arrangement or Exam Schedule PDFs/CSVs) to a notice.
// Allowed for SUPER_ADMIN, LEADERSHIP (`notice.edit_any`), the notice creator,
// or unit members with `notice.draft` / `notice.publish` in a targeted unit.
export async function POST(
  req: Request,
  { params }: { params: { id: string } }
) {
  const user = await getPermissionUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const notice = await prisma.notice.findUnique({
    where: { id: params.id },
    select: {
      id: true,
      createdById: true,
      targets: { select: { unitId: true } },
    },
  });
  if (!notice) {
    return NextResponse.json({ error: "Notice not found" }, { status: 404 });
  }

  const allowed =
    user.role === "SUPER_ADMIN" ||
    can(user, "notice.edit_any") ||
    notice.createdById === user.id ||
    notice.targets.some(
      (t) =>
        can(user, "notice.publish", { unit: { id: t.unitId } }) ||
        can(user, "notice.draft", { unit: { id: t.unitId } })
    );

  if (!allowed) {
    return NextResponse.json(
      { error: "You do not have permission to attach files to this notice." },
      { status: 403 }
    );
  }

  let form: FormData;
  try {
    form = await req.formData();
  } catch {
    return NextResponse.json(
      { error: "Expected multipart/form-data" },
      { status: 400 }
    );
  }

  const entries = form.getAll("files");
  const created: {
    id: string;
    filename: string;
    mimeType: string;
    size: number;
  }[] = [];

  for (const entry of entries) {
    if (typeof entry === "string") continue;
    const file = entry as File;
    if (!file || file.size === 0) continue;

    if (file.size > MAX_FILE_SIZE) {
      return NextResponse.json(
        { error: `"${file.name}" exceeds the 8 MB limit` },
        { status: 400 }
      );
    }

    const buffer = Buffer.from(await file.arrayBuffer());
    const attachment = await prisma.attachment.create({
      data: {
        noticeId: notice.id,
        filename: file.name || "file",
        mimeType: file.type || "application/octet-stream",
        size: file.size,
        data: buffer,
      },
      select: { id: true, filename: true, mimeType: true, size: true },
    });
    created.push(attachment);
  }

  if (created.length === 0) {
    return NextResponse.json({ error: "No files received" }, { status: 400 });
  }

  return NextResponse.json(
    { uploaded: created.length, attachments: created },
    { status: 201 }
  );
}
