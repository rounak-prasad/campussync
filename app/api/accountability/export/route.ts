import { NextResponse } from "next/server";

import { can, getPermissionUser } from "@/lib/permissions";
import { computeAccountabilityMetrics, metricsToCsv } from "@/lib/accountability/metrics";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

/**
 * GET /api/accountability/export?format=csv|json — Phase 7 §5 IQAC evidence
 * export. The full accountability picture (incl. the named override log) for
 * NAAC/NBA. `accountability.export` (IQAC members + LEADERSHIP). The
 * confidentiality wall still holds — the metrics never include confidential
 * (ICC / anti-ragging) data.
 */
export async function GET(req: Request) {
  const user = await getPermissionUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (!can(user, "accountability.export")) {
    return NextResponse.json(
      { error: "Exporting accreditation evidence needs accountability.export (IQAC or Leadership)." },
      { status: 403 }
    );
  }

  const metrics = await computeAccountabilityMetrics();
  const format = new URL(req.url).searchParams.get("format") ?? "json";
  const stamp = metrics.generatedAt.slice(0, 10);

  if (format === "csv") {
    return new NextResponse(metricsToCsv(metrics), {
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="campussync-accountability-${stamp}.csv"`,
      },
    });
  }
  return new NextResponse(JSON.stringify(metrics, null, 2), {
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Content-Disposition": `attachment; filename="campussync-accountability-${stamp}.json"`,
    },
  });
}
