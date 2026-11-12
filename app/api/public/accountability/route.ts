import { NextResponse } from "next/server";

import { computeAccountabilityMetrics } from "@/lib/accountability/metrics";
import { secretsMatch } from "@/lib/crypto-utils";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

/**
 * GET /api/public/accountability — Phase 7 §2.4 outbound API. Read-only,
 * authenticated by a scoped API key (independent of user capabilities), so an
 * ERP or BI tool can consume CampusSync's accountability layer. This is what
 * makes CampusSync a component others integrate, not an island.
 *
 * NO confidential data: the metrics already exclude confidential requests, and
 * this public view further drops the per-person override log (counts only) —
 * the full audit log is reserved for the authenticated IQAC export (§5).
 *
 * Auth: `x-api-key` header (constant-time compare) matching ACCOUNTABILITY_API_KEY.
 * No query-string fallback, so the key never lands in URLs/logs.
 */
export async function GET(req: Request) {
  const expected = process.env.ACCOUNTABILITY_API_KEY;
  if (!expected) {
    return NextResponse.json({ error: "Outbound API not configured." }, { status: 503 });
  }
  const provided = req.headers.get("x-api-key") ?? "";
  if (!provided || !secretsMatch(provided, expected)) {
    return NextResponse.json({ error: "Invalid API key" }, { status: 401 });
  }

  const metrics = await computeAccountabilityMetrics();
  // Public view: keep aggregates; drop the named override log (audit detail).
  const publicView = {
    ...metrics,
    guardian: { ...metrics.guardian, overrideLog: undefined },
  };
  return NextResponse.json(publicView);
}
