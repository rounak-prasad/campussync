import { NextResponse } from "next/server";

import { auth } from "@/lib/auth";
import { getSituationalRules } from "@/lib/awareness";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

/**
 * POST /api/my/rules/relevance — Phase 6 §4.2, Tier 2: situational relevance.
 * The student writes a paragraph; the AI does RAG ONLY over the rules that bind
 * this student (the Tier-1 set), cite-or-omit, degrading to the Tier-1 list
 * when the LLM/embedder is offline. Ownership-based; behind ENABLE_AI inside.
 *   { situation: string }
 */
export async function POST(req: Request) {
  const session = await auth();
  if (!session?.user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (session.user.role !== "STUDENT") {
    return NextResponse.json({ error: "This feature is for students." }, { status: 403 });
  }

  const body = await req.json().catch(() => ({}));
  const situation = typeof body.situation === "string" ? body.situation.trim() : "";
  if (situation.length < 10) {
    return NextResponse.json({ error: "Describe your situation in a sentence or two." }, { status: 400 });
  }

  const result = await getSituationalRules(session.user.id, situation);
  return NextResponse.json(result);
}
