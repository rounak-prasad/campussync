import { NextResponse } from "next/server";
import { Priority } from "@prisma/client";

import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { generateTicketNo, logRequestEvent } from "@/lib/requests";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const PRIORITIES = ["LOW", "NORMAL", "HIGH", "URGENT"];
const MAX_FILE_SIZE = 8 * 1024 * 1024; // 8 MB (mirrors notice attachments)

// POST /api/requests — a student raises a tracked request (spec §3 Create).
// multipart/form-data: typeId, title, body, priority?, files[]?
// The system assigns ownerUnitId from the catalog, computes slaDueAt, copies
// isConfidential, generates the ticket number and writes the CREATED event.
export async function POST(req: Request) {
  const session = await auth();
  if (!session?.user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  if (session.user.role !== "STUDENT") {
    return NextResponse.json(
      { error: "Only students can raise requests" },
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

  const typeId = String(form.get("typeId") || "");
  const title = String(form.get("title") || "").trim().slice(0, 200);
  const body = String(form.get("body") || "").trim().slice(0, 8000);
  const rawPriority = String(form.get("priority") || "NORMAL");
  const priority: Priority = PRIORITIES.includes(rawPriority)
    ? (rawPriority as Priority)
    : "NORMAL";

  if (!typeId) {
    return NextResponse.json({ error: "Pick a request type" }, { status: 400 });
  }
  if (!title) {
    return NextResponse.json({ error: "Title is required" }, { status: 400 });
  }
  if (body.length < 10) {
    return NextResponse.json(
      { error: "Please describe your request (at least 10 characters)" },
      { status: 400 }
    );
  }

  const type = await prisma.requestType.findUnique({
    where: { id: typeId },
    include: { ownerUnit: { select: { id: true, name: true, isActive: true } } },
  });
  if (!type || !type.isActive || !type.ownerUnit.isActive) {
    return NextResponse.json(
      { error: "That request type is not available" },
      { status: 404 }
    );
  }

  // Collect attachments up front so requiresAttachment can be enforced
  // atomically with creation (spec §3).
  const fileEntries = form.getAll("files").filter(
    (e): e is File => typeof e !== "string" && !!e && (e as File).size > 0
  );
  for (const f of fileEntries) {
    if (f.size > MAX_FILE_SIZE) {
      return NextResponse.json(
        { error: `"${f.name}" exceeds the 8 MB limit` },
        { status: 400 }
      );
    }
  }
  if (type.requiresAttachment && fileEntries.length === 0) {
    return NextResponse.json(
      { error: `"${type.name}" requires at least one attachment` },
      { status: 400 }
    );
  }
  const buffers = await Promise.all(
    fileEntries.map(async (f) => ({
      filename: f.name || "file",
      mimeType: f.type || "application/octet-stream",
      size: f.size,
      data: Buffer.from(await f.arrayBuffer()),
    }))
  );

  const slaDueAt = new Date(Date.now() + type.slaHours * 60 * 60 * 1000);
  const requesterName = session.user.name ?? "Student";

  const request = await prisma.$transaction(async (tx) => {
    const ticketNo = await generateTicketNo(tx);
    const created = await tx.request.create({
      data: {
        ticketNo,
        typeId: type.id,
        requesterId: session.user.id,
        ownerUnitId: type.ownerUnitId,
        status: "SUBMITTED",
        priority,
        title,
        body,
        isConfidential: type.isConfidential,
        slaDueAt,
        attachments: {
          create: buffers.map((b) => ({ ...b, uploadedByStudent: true })),
        },
      },
    });
    await logRequestEvent(tx, created.id, {
      type: "CREATED",
      message: `Request submitted to ${type.ownerUnit.name} · SLA ${type.slaHours}h (due ${slaDueAt.toLocaleString()}).`,
      actorName: type.isConfidential ? "Student" : requesterName,
      actorRole: "STUDENT",
    });
    if (buffers.length > 0) {
      await logRequestEvent(tx, created.id, {
        type: "ATTACHMENT",
        message: `${buffers.length} attachment(s) added: ${buffers
          .map((b) => b.filename)
          .join(", ")}.`,
        actorName: type.isConfidential ? "Student" : requesterName,
        actorRole: "STUDENT",
      });
    }
    return created;
  });

  return NextResponse.json(
    { id: request.id, ticketNo: request.ticketNo },
    { status: 201 }
  );
}
