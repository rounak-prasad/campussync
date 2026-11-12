import { NextResponse } from "next/server";

import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

/**
 * GET /api/forms/autofill — returns:
 * 1. `students`: individual student rows from `StudentProfile` joined with `User`,
 *    `Branch Unit`, latest `AttendanceSummary`, and latest `FeeRecord` for the
 *    Airtable-style Student Grouping, Charting & Spreadsheet Studio.
 * 2. `cohorts`: roll-number ranges (`fromRoll`, `toRoll`, `count`) grouped by
 *    academic branch, semester, and section for Sitting Arrangement sheets.
 * 3. `branches` & `notices`: active academic branches and notices for 1-click
 *    file attachment.
 */
export async function GET() {
  const session = await auth();
  if (!session?.user || session.user.role === "STUDENT") {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const [profiles, branches, notices] = await Promise.all([
    prisma.studentProfile.findMany({
      orderBy: [
        { branchUnitId: "asc" },
        { currentSemester: "asc" },
        { section: "asc" },
        { rollNo: "asc" },
      ],
      include: {
        branch: { select: { code: true, name: true } },
        user: {
          select: {
            id: true,
            name: true,
            email: true,
            attendance: {
              orderBy: { syncedAt: "desc" },
              take: 1,
              select: { percentage: true, term: true },
            },
            fees: {
              orderBy: { syncedAt: "desc" },
              take: 1,
              select: { status: true, amountDue: true, term: true },
            },
          },
        },
      },
    }),
    prisma.unit.findMany({
      where: { type: "ACADEMIC", isActive: true },
      orderBy: { code: "asc" },
      select: { id: true, code: true, name: true },
    }),
    prisma.notice.findMany({
      where: { status: { in: ["ACTIVE", "DRAFT", "SCHEDULED"] } },
      orderBy: { createdAt: "desc" },
      take: 40,
      select: { id: true, title: true, status: true },
    }),
  ]);

  // Individual student rows for Airtable Grouping Studio
  const students = profiles.map((p) => ({
    id: p.id,
    rollNo: p.rollNo,
    name: p.user.name,
    email: p.user.email,
    branch: p.branch.code,
    branchName: p.branch.name,
    semester: String(p.currentSemester),
    section: p.section || "A",
    batchYear: String(p.batchYear),
    residence: p.isHosteller ? "Hosteller" : "Day Scholar",
    homeState: p.homeState || "Odisha",
    attendancePct:
      p.user.attendance[0]?.percentage != null
        ? Number(p.user.attendance[0].percentage)
        : 84,
    feeStatus: p.user.fees[0]?.status || "PAID",
    customGroup: `${p.branch.code}-Sem${p.currentSemester}-${p.section || "A"}`,
    venue: "",
    mentor: "",
  }));

  // Group student roll numbers by (branchCode, currentSemester, section)
  const cohortMap = new Map<
    string,
    {
      branchCode: string;
      branchName: string;
      semester: number;
      section: string | null;
      rolls: string[];
    }
  >();

  for (const p of profiles) {
    const key = `${p.branch.code}|${p.currentSemester}|${p.section ?? ""}`;
    const existing = cohortMap.get(key) ?? {
      branchCode: p.branch.code,
      branchName: p.branch.name,
      semester: p.currentSemester,
      section: p.section,
      rolls: [],
    };
    existing.rolls.push(p.rollNo);
    cohortMap.set(key, existing);
  }

  const cohorts = Array.from(cohortMap.values()).map((c) => {
    const sorted = [...c.rolls].sort();
    return {
      branchCode: c.branchCode,
      branchName: c.branchName,
      semester: c.semester,
      section: c.section,
      fromRoll: sorted[0] ?? "",
      toRoll: sorted[sorted.length - 1] ?? "",
      count: sorted.length,
    };
  });

  return NextResponse.json({
    students,
    cohorts,
    branches,
    notices,
  });
}
