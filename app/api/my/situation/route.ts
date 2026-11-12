import { NextResponse } from "next/server";

import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { contributeSituationAsHardship } from "@/lib/guardian/memory";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

/**
 * The dual-purpose situation paragraph (Phase 6 §4.3). The note is private to
 * the student by default. ONLY with explicit consent (sharedAsHardship=true)
 * does it enter the existing anonymising distillation → HardshipFact pipeline —
 * no names, aggregate only, never exposed to the Representative as an individual.
 * Ownership-based: a student acts on their own data.
 */

// GET /api/my/situation — the student's own notes.
export async function GET() {
  const session = await auth();
  if (!session?.user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const notes = await prisma.studentSituationNote.findMany({
    where: { studentId: session.user.id },
    orderBy: { createdAt: "desc" },
    select: { id: true, body: true, sharedAsHardship: true, hardshipFactId: true, createdAt: true },
  });
  return NextResponse.json({ notes });
}

// POST /api/my/situation — save a note; optionally consent to feed memory.
//   { body: string, sharedAsHardship?: boolean }
export async function POST(req: Request) {
  const session = await auth();
  if (!session?.user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (session.user.role !== "STUDENT") {
    return NextResponse.json({ error: "This feature is for students." }, { status: 403 });
  }

  const body = await req.json().catch(() => ({}));
  const text = typeof body.body === "string" ? body.body.trim() : "";
  const sharedAsHardship = Boolean(body.sharedAsHardship);
  if (text.length < 10) {
    return NextResponse.json({ error: "Describe your situation in a sentence or two." }, { status: 400 });
  }

  const note = await prisma.studentSituationNote.create({
    data: { studentId: session.user.id, body: text, sharedAsHardship },
    select: { id: true },
  });

  // Consent-gated contribution: distil (anonymised) into the hardship ledger.
  let contributed = false;
  if (sharedAsHardship && process.env.ENABLE_AI === "true") {
    const profile = await prisma.studentProfile.findUnique({
      where: { userId: session.user.id },
      select: { branchUnitId: true, currentSemester: true },
    });
    const factId = await contributeSituationAsHardship({
      id: note.id,
      body: text,
      branchUnitId: profile?.branchUnitId ?? null,
      semester: profile?.currentSemester ?? null,
    });
    if (factId) {
      await prisma.studentSituationNote.update({
        where: { id: note.id },
        data: { hardshipFactId: factId },
      });
      contributed = true;
    }
  }

  return NextResponse.json({ id: note.id, contributed }, { status: 201 });
}
