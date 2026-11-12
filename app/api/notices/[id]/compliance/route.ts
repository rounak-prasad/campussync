import { NextResponse } from "next/server";

import { prisma } from "@/lib/prisma";
import { clientIp, rateLimit, tooManyRequests } from "@/lib/rate-limit";
import {
  COMPLIANCE_REASON_VALUES,
  complianceReasonLabel,
} from "@/lib/compliance";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

// POST /api/notices/[id]/compliance — PUBLIC: a student reports they can't
// comply with this (public) notice in time.
export async function POST(
  req: Request,
  { params }: { params: { id: string } }
) {
  // Public endpoint that also triggers an AI check: 5 reports per address
  // every 10 minutes.
  const limit = rateLimit(`compliance:${clientIp(req)}`, 5, 10 * 60_000);
  if (!limit.ok) return tooManyRequests(limit.retryAfter);

  const body = await req.json().catch(() => null);
  if (!body) {
    return NextResponse.json({ error: "Invalid request" }, { status: 400 });
  }

  const reason = typeof body.reason === "string" ? body.reason : "";
  if (!COMPLIANCE_REASON_VALUES.includes(reason)) {
    return NextResponse.json({ error: "Please choose a reason." }, { status: 400 });
  }

  const note =
    typeof body.note === "string" ? body.note.trim().slice(0, 1000) : "";
  const authorName =
    typeof body.authorName === "string"
      ? body.authorName.trim().slice(0, 80)
      : "";

  let canComplyBy: Date | null = null;
  if (body.canComplyBy) {
    const d = new Date(body.canComplyBy);
    if (!Number.isNaN(d.getTime())) canComplyBy = d;
  }

  // Only allow reports on public notices (the ones students can actually see).
  const notice = await prisma.notice.findUnique({
    where: { id: params.id },
    select: { id: true, isPublic: true, title: true },
  });
  if (!notice || !notice.isPublic) {
    return NextResponse.json({ error: "Notice not found" }, { status: 404 });
  }

  const report = await prisma.complianceReport.create({
    data: {
      noticeId: notice.id,
      reason,
      canComplyBy,
      note: note || null,
      authorName: authorName || null,
    },
    select: { id: true },
  });

  // Fire-and-forget: the deep-research verifier agent checks whether the
  // student's reason is genuine (researching external claims online).
  const agentUrl = process.env.AI_AGENT_URL;
  if (agentUrl) {
    fetch(`${agentUrl}/verify-report`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        reportId: report.id,
        reasonLabel: complianceReasonLabel(reason),
        note: note || "",
        noticeTitle: notice.title,
        today: new Date().toISOString().slice(0, 10),
      }),
    }).catch(() => {});
  }

  return NextResponse.json({ ok: true }, { status: 201 });
}
