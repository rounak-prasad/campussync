import { NextResponse } from "next/server";

import { can, getPermissionUser } from "@/lib/permissions";
import { consultRepresentative } from "@/lib/representative/brief";
import { getCohortState } from "@/lib/representative/cohort-state";
import type { CohortRef } from "@/types";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

/**
 * Phase 5 §5 / §6 — view the Representative's read of a cohort. Seeing briefs is
 * `representative.view` (Leadership, unit Head, IQAC). Aggregate-only and behind
 * the cohort freshness/confidentiality gates, exactly like every other path.
 *
 *   GET /api/representative?branch=CSE&semester=4&section=A
 *   GET /api/representative?branch=CSE&semester=4&state=true   (state only)
 */
export async function GET(req: Request) {
  const user = await getPermissionUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (!can(user, "representative.view")) {
    return NextResponse.json(
      { error: "Viewing cohort briefs needs representative.view (Leadership, Head or IQAC)." },
      { status: 403 }
    );
  }

  const { searchParams } = new URL(req.url);
  const branchCode = searchParams.get("branch") || "*";
  const semParam = searchParams.get("semester");
  const semester = semParam != null && semParam !== "" ? Number(semParam) : null;
  const section = searchParams.get("section") || null;
  const cohort: CohortRef = {
    branchCode,
    semester: Number.isInteger(semester) ? semester : null,
    section,
  };

  // The Representative is AI-assisted but grounded; the cohort state itself is
  // fully deterministic and available even when the brief layer is switched off.
  if (searchParams.get("state") === "true" || process.env.ENABLE_AI !== "true") {
    const state = await getCohortState(cohort);
    return NextResponse.json({ state });
  }

  const brief = await consultRepresentative({ kind: "BULK", cohorts: [cohort] });
  return NextResponse.json({ brief });
}
