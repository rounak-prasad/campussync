import { NextResponse } from "next/server";

import { can, getPermissionUser } from "@/lib/permissions";
import { runImpactPass, type DraftInput } from "@/lib/guardian/impact";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

/**
 * POST /api/notices/impact-check — the guardian's pre-publish impact pass
 * (Phase 4 §4), triggered when the author opens "Before you publish".
 * Deterministic findings always run; retrieval + LLM synthesis join when
 * ENABLE_AI=true; the report degrades gracefully otherwise (§1.7).
 *
 * The response also tells the dialog how the override path works for THIS
 * author: the current GUARDIAN_MODE and whether they hold
 * `notice.publish_despite_warning` for the targeted units (§4 / §6).
 */
export async function POST(req: Request) {
  const user = await getPermissionUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  if (user.role === "STUDENT") {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const body = await req.json().catch(() => ({}));
  const unitIds: string[] = Array.isArray(body.unitIds)
    ? body.unitIds.filter((x: unknown) => typeof x === "string")
    : [];

  const draft: DraftInput = {
    title: typeof body.title === "string" ? body.title.slice(0, 200) : "",
    content: typeof body.content === "string" ? body.content.slice(0, 8000) : "",
    deadline: typeof body.deadline === "string" ? body.deadline : null,
    unitIds,
    cohorts: Array.isArray(body.cohorts)
      ? body.cohorts
          .filter((c: unknown) => c && typeof c === "object")
          .map((c: Record<string, unknown>) => ({
            branchUnitId:
              typeof c.branchUnitId === "string" ? c.branchUnitId : null,
            semester: Number.isInteger(Number(c.semester))
              ? Number(c.semester)
              : null,
            section: typeof c.section === "string" ? c.section : null,
            batchYear: Number.isInteger(Number(c.batchYear))
              ? Number(c.batchYear)
              : null,
          }))
      : [],
    extraDates: Array.isArray(body.extractedDates)
      ? body.extractedDates
          .filter(
            (d: unknown) =>
              d && typeof d === "object" && typeof (d as Record<string, unknown>).start === "string"
          )
          .map((d: Record<string, unknown>) => ({
            label: typeof d.label === "string" ? d.label : "Date",
            start: d.start as string,
            end: typeof d.end === "string" ? d.end : null,
          }))
      : [],
  };

  const report = await runImpactPass(draft);

  const canOverride =
    can(user, "notice.publish_despite_warning") ||
    unitIds.some((id) =>
      can(user, "notice.publish_despite_warning", { unit: { id } })
    );

  return NextResponse.json({
    report,
    mode: process.env.GUARDIAN_MODE === "enforce" ? "enforce" : "advisory",
    enabled: process.env.ENABLE_AI === "true",
    canOverride,
  });
}
