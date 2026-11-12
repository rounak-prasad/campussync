import { NextResponse } from "next/server";

import { prisma } from "@/lib/prisma";
import { publishNotice } from "@/lib/publish";
import { can, canAuthorNotice, getPermissionUser } from "@/lib/permissions";
import { runImpactPass } from "@/lib/guardian/impact";
import { consultRepresentative } from "@/lib/representative/brief";
import { cohortRefsFrom } from "@/lib/representative/cohort-state";
import { logActivity } from "@/lib/activity";
import type { StudentBrief } from "@/types";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

// POST /api/notices/[id]/publish — publish a draft/scheduled notice now.
// Part 3 §6: a unit-scoped publish needs `notice.publish` in a targeted unit;
// a public (institution-wide) notice needs `notice.publish_global`.
export async function POST(
  req: Request,
  { params }: { params: { id: string } }
) {
  const user = await getPermissionUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const notice = await prisma.notice.findUnique({
    where: { id: params.id },
    select: {
      id: true,
      title: true,
      content: true,
      deadline: true,
      status: true,
      isPublic: true,
      targets: { select: { unitId: true } },
      cohortTargets: {
        select: { branchUnitId: true, semester: true, section: true, batchYear: true },
      },
      dateEntries: { select: { label: true, startDate: true, endDate: true } },
    },
  });
  if (!notice) {
    return NextResponse.json({ error: "Notice not found" }, { status: 404 });
  }

  if (
    !canAuthorNotice(
      user,
      notice.targets.map((t) => t.unitId),
      { publish: true, isPublic: notice.isPublic }
    )
  ) {
    return NextResponse.json(
      {
        error: notice.isPublic
          ? "Publishing to the public board needs institution-wide authority (Leadership)."
          : "Publishing needs Deputy/Head authority in a targeted unit.",
      },
      { status: 403 }
    );
  }

  if (notice.status === "ACTIVE") {
    return NextResponse.json({ ok: true, alreadyActive: true });
  }
  if (notice.status !== "DRAFT" && notice.status !== "SCHEDULED") {
    return NextResponse.json(
      { error: "Only drafts or scheduled notices can be published" },
      { status: 400 }
    );
  }

  // Phase 4 §4: the guardian's impact pass runs at publish time; a HIGH
  // finding makes overriding a deliberate, permissioned, recorded act.
  let brief: StudentBrief | null = null;
  if (process.env.ENABLE_AI === "true") {
    const body = await req.json().catch(() => ({}));
    const overrideReason =
      typeof body?.overrideReason === "string"
        ? body.overrideReason.trim().slice(0, 500)
        : "";
    const report = await runImpactPass({
      title: notice.title,
      content: notice.content,
      deadline: notice.deadline ? notice.deadline.toISOString() : null,
      unitIds: notice.targets.map((t) => t.unitId),
      cohorts: notice.cohortTargets,
      extraDates: notice.dateEntries.map((d) => ({
        label: d.label,
        start: d.startDate.toISOString(),
        end: d.endDate ? d.endDate.toISOString() : null,
      })),
    });
    const highs = report.findings.filter((f) => f.severity === "HIGH");
    if (highs.length > 0) {
      const canOverride =
        can(user, "notice.publish_despite_warning") ||
        notice.targets.some((t) =>
          can(user, "notice.publish_despite_warning", { unit: { id: t.unitId } })
        );
      if (process.env.GUARDIAN_MODE === "enforce" && !canOverride) {
        return NextResponse.json(
          {
            error:
              "The guardian found HIGH-severity issues; publishing over them needs notice.publish_despite_warning (Leadership, or the unit Head).",
            findings: highs.map((f) => ({ type: f.type, message: f.message })),
          },
          { status: 403 }
        );
      }
      await logActivity(
        notice.id,
        "OVERRIDE",
        `Published despite ${highs.length} HIGH finding(s): ${highs
          .map((f) => `${f.type} [${f.evidence.map((e) => e.ref).join(", ")}]`)
          .join("; ")}${overrideReason ? ` — reason: “${overrideReason}”` : ""}.`,
        user.name
      );
    }
    await logActivity(
      notice.id,
      "GUARDIAN",
      `Guardian verdict at publish: ${report.verdict}${
        report.degraded ? " (degraded — deterministic checks only)" : ""
      } · ${report.findings.length} finding(s).`,
      user.name
    );

    // §5.3 — the Representative speaks first: attach the brief (cohort state +
    // the guardian's already-cited findings) before the publish completes.
    const cohorts = await cohortRefsFrom(notice.cohortTargets);
    brief = await consultRepresentative({
      kind: "NOTICE_PUBLISH",
      cohorts,
      attachedFindings: report.findings,
      note: `Publishing “${notice.title}”.`,
    });
    if (brief.summary) {
      await logActivity(notice.id, "REPRESENTATIVE", `Representative brief: ${brief.summary}`, user.name);
    }
  }

  await publishNotice(params.id, user.name);
  return NextResponse.json({ ok: true, brief });
}
