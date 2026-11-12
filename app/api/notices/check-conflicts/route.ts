import { NextResponse } from "next/server";

import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import {
  computeConflicts,
  buildConflictSummary,
  toDayString,
  type DateEntryInput,
  type DateKind,
  type ExistingNoticeDates,
} from "@/lib/dates";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

async function agentExtractDates(content: string): Promise<DateEntryInput[]> {
  const url = process.env.AI_AGENT_URL;
  if (!url || !content.trim()) return [];
  try {
    const res = await fetch(`${url}/extract-dates`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ content }),
      signal: AbortSignal.timeout(15000),
    });
    if (!res.ok) return [];
    const data = await res.json();
    const dates = Array.isArray(data?.dates) ? data.dates : [];
    return dates
      .filter((d: { start?: unknown }) => typeof d?.start === "string")
      .map((d: { label?: string; start: string; end?: string | null; kind?: string }) => ({
        label: String(d.label || "Date"),
        start: d.start,
        end: d.end ?? null,
        kind: (["DEADLINE", "EVENT", "PERIOD"].includes(d.kind as string)
          ? d.kind
          : "EVENT") as DateKind,
        source: "content",
      }));
  } catch {
    return [];
  }
}

// POST /api/notices/check-conflicts — admin: detect date overlaps before publishing
export async function POST(req: Request) {
  const session = await auth();
  if (!session?.user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  if (session.user.role !== "SUPER_ADMIN") {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const body = await req.json();
  const content = typeof body.content === "string" ? body.content : "";
  const deadlineRaw = body.deadline ? new Date(body.deadline) : null;
  const excludeId = typeof body.excludeId === "string" ? body.excludeId : null;

  // 1. Candidate dates = AI-extracted from content + the explicit deadline field.
  const agentDates = await agentExtractDates(content);
  const candidate: DateEntryInput[] = [...agentDates];
  if (deadlineRaw && !Number.isNaN(deadlineRaw.getTime())) {
    candidate.push({
      label: "Stated deadline",
      start: toDayString(deadlineRaw),
      end: null,
      kind: "DEADLINE",
      source: "deadline",
    });
  }

  if (candidate.length === 0) {
    return NextResponse.json({
      hasConflict: false,
      conflicts: [],
      summary: "",
      candidateDates: [],
      agentUsed: false,
    });
  }

  // 2. Existing active notices' remembered dates (+ their explicit deadlines).
  const actives = await prisma.notice.findMany({
    where: {
      status: "ACTIVE",
      ...(excludeId ? { id: { not: excludeId } } : {}),
    },
    select: { id: true, title: true, deadline: true, dateEntries: true },
  });

  const existing: ExistingNoticeDates[] = actives.map((n) => {
    const entries: DateEntryInput[] = n.dateEntries.map((e) => ({
      label: e.label,
      start: toDayString(e.startDate),
      end: e.endDate ? toDayString(e.endDate) : null,
      kind: e.kind as DateKind,
      source: e.source,
    }));
    if (n.deadline) {
      entries.push({
        label: "Deadline",
        start: toDayString(n.deadline),
        end: null,
        kind: "DEADLINE",
        source: "deadline",
      });
    }
    return { noticeId: n.id, noticeTitle: n.title, entries };
  });

  const conflicts = computeConflicts(candidate, existing);
  const summary = buildConflictSummary(conflicts);

  return NextResponse.json({
    hasConflict: conflicts.length > 0,
    conflicts,
    summary,
    // Content-derived dates to persist with the notice (deadline is stored separately).
    candidateDates: agentDates,
    agentUsed: agentDates.length > 0,
  });
}
