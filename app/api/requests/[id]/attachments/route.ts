import { NextResponse } from "next/server";

import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { getPermissionUser } from "@/lib/permissions";
import { canActOnRequest, logRequestEvent } from "@/lib/requests";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const MAX_FILE_SIZE = 8 * 1024 * 1024; // 8 MB

// POST /api/requests/[id]/attachments — the requester (or owning-unit staff)
// adds files to a ticket. Mirrors the notice-attachments upload.
export async function POST(
  req: Request,
  { params }: { params: { id: string } }
) {
  const session = await auth();
  if (!session?.user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const { id: userId, role, name } = session.user;

  const request = await prisma.request.findUnique({
    where: { id: params.id },
    select: {
      id: true,
      requesterId: true,
      ownerUnitId: true,
      isConfidential: true,
      status: true,
    },
  });
  if (!request) {
    return NextResponse.json({ error: "Request not found" }, { status: 404 });
  }
  if (request.status === "CLOSED" || request.status === "REJECTED") {
    return NextResponse.json({ error: "This request is closed" }, { status: 409 });
  }

  const isRequester = role === "STUDENT" && request.requesterId === userId;
  let isUnitActor = false;
  if (!isRequester) {
    const user = await getPermissionUser();
    isUnitActor = !!user && canActOnRequest(user, request);
  }
  if (!isRequester && !isUnitActor) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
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
  const created: { id: string; filename: string }[] = [];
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
    const att = await prisma.requestAttachment.create({
      data: {
        requestId: request.id,
        filename: file.name || "file",
        mimeType: file.type || "application/octet-stream",
        size: file.size,
        data: buffer,
        uploadedByStudent: isRequester,
      },
      select: { id: true, filename: true },
    });
    created.push(att);
  }

  if (created.length === 0) {
    return NextResponse.json({ error: "No files received" }, { status: 400 });
  }

  await logRequestEvent(prisma, request.id, {
    type: "ATTACHMENT",
    message: `${created.length} attachment(s) added: ${created
      .map((c) => c.filename)
      .join(", ")}.`,
    actorName:
      request.isConfidential && isRequester ? "Student" : name ?? "User",
    actorRole: role,
  });

  return NextResponse.json(
    { uploaded: created.length, attachments: created },
    { status: 201 }
  );
}
