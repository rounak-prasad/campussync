import { NextResponse } from "next/server";

import { can, getPermissionUser } from "@/lib/permissions";
import { prisma } from "@/lib/prisma";
import { consultRepresentative } from "@/lib/representative/brief";
import { cohortRefsFrom } from "@/lib/representative/cohort-state";

export const dynamic = "force-dynamic";

const KINDS = ["EXAM", "HOLIDAY", "CLASS", "FEE_WINDOW", "EVENT"];

// The academic calendar powers the guardian's date/load checks (Phase 4 §2.4);
// loading it is `knowledge.manage` (SUPER_ADMIN + IQAC).
async function requireKnowledge() {
  const user = await getPermissionUser();
  if (!user) {
    return {
      ok: false as const,
      res: NextResponse.json({ error: "Unauthorized" }, { status: 401 }),
    };
  }
  if (!can(user, "knowledge.manage")) {
    return {
      ok: false as const,
      res: NextResponse.json(
        { error: "Managing the academic calendar needs knowledge.manage (admin or IQAC)." },
        { status: 403 }
      ),
    };
  }
  return { ok: true as const };
}

// GET /api/calendar — entries (soonest first)
export async function GET() {
  const guard = await requireKnowledge();
  if (!guard.ok) return guard.res;

  const entries = await prisma.academicCalendarEntry.findMany({
    orderBy: { startDate: "asc" },
    take: 300,
  });
  const units = await prisma.unit.findMany({
    where: { id: { in: entries.map((e) => e.branchUnitId).filter(Boolean) as string[] } },
    select: { id: true, code: true },
  });
  const codeOf = new Map(units.map((u) => [u.id, u.code]));
  return NextResponse.json(
    entries.map((e) => ({
      id: e.id,
      kind: e.kind,
      title: e.title,
      branchUnitId: e.branchUnitId,
      branchCode: e.branchUnitId ? codeOf.get(e.branchUnitId) ?? null : null,
      semester: e.semester,
      startDate: e.startDate.toISOString(),
      endDate: e.endDate.toISOString(),
    }))
  );
}

// POST /api/calendar — add an entry
export async function POST(req: Request) {
  const guard = await requireKnowledge();
  if (!guard.ok) return guard.res;

  const body = await req.json().catch(() => ({}));
  const kind = KINDS.includes(body.kind) ? body.kind : "";
  const title = typeof body.title === "string" ? body.title.trim().slice(0, 200) : "";
  const startDate = body.startDate ? new Date(body.startDate) : null;
  const endDate = body.endDate ? new Date(body.endDate) : startDate;
  if (!kind || !title || !startDate || Number.isNaN(startDate.getTime()) || !endDate || Number.isNaN(endDate.getTime())) {
    return NextResponse.json(
      { error: "kind, title and valid startDate/endDate are required" },
      { status: 400 }
    );
  }
  if (endDate < startDate) {
    return NextResponse.json({ error: "endDate is before startDate" }, { status: 400 });
  }
  const semester = Number(body.semester);
  const branchUnitId =
    typeof body.branchUnitId === "string" && body.branchUnitId ? body.branchUnitId : null;
  if (branchUnitId) {
    const unit = await prisma.unit.findUnique({ where: { id: branchUnitId } });
    if (!unit) {
      return NextResponse.json({ error: "Branch unit not found" }, { status: 404 });
    }
  }

  const entrySemester =
    Number.isInteger(semester) && semester >= 1 && semester <= 10 ? semester : null;
  const entry = await prisma.academicCalendarEntry.create({
    data: { kind, title, startDate, endDate, branchUnitId, semester: entrySemester },
  });

  // §5.3 — adding an exam or fee window is a student-affecting decision; the
  // Representative speaks first, surfacing the affected cohort's current load.
  let brief = null;
  if ((kind === "EXAM" || kind === "FEE_WINDOW") && process.env.ENABLE_AI === "true") {
    const cohorts = await cohortRefsFrom([
      { branchUnitId, semester: entrySemester, section: null },
    ]);
    brief = await consultRepresentative({
      kind: "CALENDAR_CHANGE",
      cohorts,
      note: `New ${kind.toLowerCase().replace("_", " ")}: “${title}”.`,
    });
  }

  return NextResponse.json({ id: entry.id, brief }, { status: 201 });
}

// DELETE /api/calendar?id= — remove an entry
export async function DELETE(req: Request) {
  const guard = await requireKnowledge();
  if (!guard.ok) return guard.res;

  const { searchParams } = new URL(req.url);
  const id = searchParams.get("id");
  if (!id) {
    return NextResponse.json({ error: "id is required" }, { status: 400 });
  }
  await prisma.academicCalendarEntry.delete({ where: { id } }).catch(() => {});
  return NextResponse.json({ ok: true });
}
