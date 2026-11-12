import { NextResponse } from "next/server";

import { auth } from "@/lib/auth";
import { getApplicableRules } from "@/lib/awareness";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

/**
 * GET /api/my/rules — Phase 6 §4.1, Tier 1: "rules that apply to you". A
 * deterministic, AI-free feed of the KnowledgeChunks that currently bind the
 * logged-in student's cohort, with newly-/soon-effective rules highlighted.
 * Ownership-based — a student reads their own data; no capability needed.
 */
export async function GET() {
  const session = await auth();
  if (!session?.user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (session.user.role !== "STUDENT") {
    return NextResponse.json({ error: "This feed is for students." }, { status: 403 });
  }

  const rules = await getApplicableRules(session.user.id);
  return NextResponse.json({ rules });
}
