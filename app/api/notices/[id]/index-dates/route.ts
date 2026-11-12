import { NextResponse } from "next/server";
import { DateKind } from "@prisma/client";

import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

// POST /api/notices/[id]/index-dates — admin: (re)build a notice's remembered
// dates from its content + attachments (incl. scanned via the agent's OCR).
export async function POST(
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

  const notice = await prisma.notice.findUnique({
    where: { id: params.id },
    select: {
      id: true,
      content: true,
      deadline: true,
      attachments: { select: { filename: true, mimeType: true, data: true } },
    },
  });
  if (!notice) {
    return NextResponse.json({ error: "Notice not found" }, { status: 404 });
  }

  const url = process.env.AI_AGENT_URL;
  let aiDates: { label: string; start: string; end: string | null; kind: string }[] = [];

  if (url) {
    try {
      const attachments = notice.attachments.map((a) => ({
        filename: a.filename,
        mimeType: a.mimeType,
        base64: Buffer.from(a.data).toString("base64"),
      }));
      const res = await fetch(`${url}/extract-dates`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ content: notice.content, attachments }),
        signal: AbortSignal.timeout(90000),
      });
      if (res.ok) {
        const data = await res.json();
        aiDates = Array.isArray(data?.dates) ? data.dates : [];
      }
    } catch (err) {
      console.warn("[index-dates] agent unavailable:", (err as Error).message);
    }
  }

  const rows = aiDates
    .filter((d) => typeof d.start === "string")
    .map((d) => ({
      noticeId: notice.id,
      label: String(d.label || "Date").slice(0, 120),
      startDate: new Date(d.start),
      endDate: d.end ? new Date(d.end) : null,
      kind: (["DEADLINE", "EVENT", "PERIOD"].includes(d.kind)
        ? d.kind
        : "EVENT") as DateKind,
      source: "ai",
    }))
    .filter((r) => !Number.isNaN(r.startDate.getTime()));

  if (notice.deadline) {
    rows.push({
      noticeId: notice.id,
      label: "Stated deadline",
      startDate: notice.deadline,
      endDate: null,
      kind: DateKind.DEADLINE,
      source: "deadline",
    });
  }

  await prisma.$transaction([
    prisma.noticeDateEntry.deleteMany({ where: { noticeId: notice.id } }),
    prisma.noticeDateEntry.createMany({ data: rows }),
  ]);

  return NextResponse.json({ ok: true, stored: rows.length });
}
