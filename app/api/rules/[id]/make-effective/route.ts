import { NextResponse } from "next/server";

import { can, getPermissionUser } from "@/lib/permissions";
import { prisma } from "@/lib/prisma";
import { checkPromulgation } from "@/lib/guardian/promulgation";
import { consultRepresentative } from "@/lib/representative/brief";
import { cohortRefsFrom } from "@/lib/representative/cohort-state";
import { logActivity } from "@/lib/activity";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

/**
 * Phase 5 §4.2 / §5.3 — make a rule EFFECTIVE. The mirror image of the notice
 * publish gate: a rule binds only once PROMULGATED (announced to the bound
 * cohorts with adequate lead time + acknowledgement) and now() >= effectiveFrom.
 * Forcing it effective when not PROMULGATED needs `rule.make_effective_despite_
 * warning` and is recorded — the same accountability pattern as a guardian
 * override. The Representative is consulted before the confirm step.
 */
export async function POST(req: Request, { params }: { params: { id: string } }) {
  const user = await getPermissionUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (!can(user, "rule.promulgate")) {
    return NextResponse.json(
      { error: "Managing rule lifecycle needs rule.promulgate." },
      { status: 403 }
    );
  }

  const rule = await prisma.knowledgeChunk.findUnique({
    where: { id: params.id },
    select: {
      id: true, title: true, sourceRef: true, content: true, lifecycle: true,
      bindsStudents: true, requiredLeadDays: true, effectiveFrom: true, announcementNoticeId: true,
      cohortBindings: { select: { branchUnitId: true, semester: true, section: true } },
    },
  });
  if (!rule) return NextResponse.json({ error: "Rule not found" }, { status: 404 });
  if (rule.lifecycle === "EFFECTIVE") {
    return NextResponse.json({ ok: true, alreadyEffective: true });
  }

  const body = await req.json().catch(() => ({}));
  const overrideReason =
    typeof body?.overrideReason === "string" ? body.overrideReason.trim().slice(0, 500) : "";

  const promulgation = await checkPromulgation(rule);
  const now = new Date();
  const dateReached = !rule.effectiveFrom || rule.effectiveFrom.getTime() <= now.getTime();

  // §5.3 — consult the Representative, attaching the (already-cited) promulgation
  // findings so the cohort state is presented alongside them before confirming.
  let brief = null;
  if (process.env.ENABLE_AI === "true") {
    const cohorts = await cohortRefsFrom(rule.cohortBindings);
    brief = await consultRepresentative({
      kind: "RULE_MAKE_EFFECTIVE",
      cohorts,
      attachedFindings: promulgation.findings,
      note: `Making rule “${rule.title}” effective.`,
    });
  }

  const clean = promulgation.promulgated && dateReached;

  if (!clean) {
    const canOverride = can(user, "rule.make_effective_despite_warning");
    const reasons = [
      ...promulgation.findings.map((f) => f.message),
      ...(dateReached ? [] : [`Its effective date (${rule.effectiveFrom?.toISOString().slice(0, 10)}) has not arrived.`]),
    ];

    if (process.env.GUARDIAN_MODE === "enforce" && !canOverride) {
      return NextResponse.json(
        {
          error:
            "This rule is not yet promulgated; making it effective needs rule.make_effective_despite_warning (Leadership).",
          promulgation,
          brief,
          reasons,
        },
        { status: 403 }
      );
    }

    // Advisory mode, or an authorised override: record it on the audit trail.
    if (rule.announcementNoticeId) {
      await logActivity(
        rule.announcementNoticeId,
        "OVERRIDE",
        `Rule “${rule.title}” forced EFFECTIVE despite not being promulgated: ${reasons.join("; ")}${
          overrideReason ? ` — reason: “${overrideReason}”` : ""
        }.`,
        user.name
      );
    } else {
      console.warn(
        `[rule.override] ${user.name} forced rule ${rule.id} effective (not promulgated): ${reasons.join("; ")}`
      );
    }
  }

  await prisma.knowledgeChunk.update({
    where: { id: rule.id },
    data: { lifecycle: "EFFECTIVE" },
  });

  return NextResponse.json({ ok: true, promulgated: clean, promulgation, brief });
}
