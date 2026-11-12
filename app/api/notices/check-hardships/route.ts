import { NextResponse } from "next/server";

import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { complianceReasonLabel } from "@/lib/compliance";
import { summarizeHardships, type HardshipReportLite } from "@/lib/hardship";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

// POST /api/notices/check-hardships — admin: warn if the new notice's deadline
// falls before what students with verified hardships said they can comply by.
export async function POST(req: Request) {
  const session = await auth();
  if (!session?.user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  if (session.user.role !== "SUPER_ADMIN") {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const body = await req.json();
  const deadlineRaw = body.deadline ? new Date(body.deadline) : null;
  const deadlineISO =
    deadlineRaw && !Number.isNaN(deadlineRaw.getTime())
      ? deadlineRaw.toISOString().slice(0, 10)
      : null;

  // Only genuine, recent hardships count (verifier said VERIFIED or PLAUSIBLE).
  const since = new Date();
  since.setDate(since.getDate() - 120);

  const reports = await prisma.complianceReport.findMany({
    where: {
      verifierStatus: { in: ["VERIFIED", "PLAUSIBLE"] },
      createdAt: { gte: since },
    },
    orderBy: { createdAt: "desc" },
    take: 60,
    include: { notice: { select: { title: true } } },
  });

  const lite: HardshipReportLite[] = reports.map((r) => ({
    id: r.id,
    noticeTitle: r.notice.title,
    reason: r.reason,
    reasonLabel: complianceReasonLabel(r.reason),
    canComplyBy: r.canComplyBy ? r.canComplyBy.toISOString().slice(0, 10) : null,
    note: r.note,
    verdict: r.verifierStatus,
    confidence: r.verifierConfidence,
  }));

  const result = summarizeHardships(deadlineISO, lite);
  return NextResponse.json(result);
}
