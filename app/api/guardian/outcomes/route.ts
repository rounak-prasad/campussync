import { NextResponse } from "next/server";

import { can, getPermissionUser } from "@/lib/permissions";
import { computeOutcomes } from "@/lib/guardian/memory";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

/**
 * POST /api/guardian/outcomes — the §2.3 feedback loop: compute NoticeOutcome
 * for notices whose deadline has passed (counts, readiness-at-deadline, a 1–2
 * sentence digest — LLM when available, deterministic template otherwise).
 * Auth: cron secret or a signed-in `knowledge.manage` holder.
 */
export async function POST(req: Request) {
  let secret: string | null = null;
  try {
    const b = await req.json();
    if (typeof b?.secret === "string") secret = b.secret;
  } catch {
    /* no body */
  }
  const url = new URL(req.url);
  if (!secret) secret = url.searchParams.get("secret");
  if (!secret) {
    const a = req.headers.get("authorization");
    secret = a?.startsWith("Bearer ") ? a.slice(7) : null;
  }

  const expected = process.env.CRON_SECRET || process.env.AGENT_SECRET;
  let authorized = Boolean(expected && secret === expected);
  if (!authorized) {
    const user = await getPermissionUser();
    authorized = !!user && can(user, "knowledge.manage");
  }
  if (!authorized) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const result = await computeOutcomes();
  return NextResponse.json({ ok: true, ...result });
}
