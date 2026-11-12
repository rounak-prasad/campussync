import { NextResponse } from "next/server";

import { can, getPermissionUser } from "@/lib/permissions";
import { prisma } from "@/lib/prisma";
import { sendEscalationEmail } from "@/lib/mailer";
import { logActivity } from "@/lib/activity";
import { getEscalationTarget } from "@/lib/units";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

// POST /api/units/[id]/escalate — escalate a unit's unanswered notices
// up the accountability tree (Unit.parentId chain) to a LEADERSHIP user.
// Deterministic — no AI (spec §3 / §7). Body may carry { noticeId } to
// escalate a single unanswered notice instead of all of them.
export async function POST(
  req: Request,
  { params }: { params: { id: string } }
) {
  const user = await getPermissionUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  // Part 3 §6: manual escalation is `escalation.handle` (Leadership).
  if (!can(user, "escalation.handle")) {
    return NextResponse.json(
      { error: "Manual escalation needs escalation.handle (Leadership)." },
      { status: 403 }
    );
  }

  const unit = await prisma.unit.findUnique({
    where: { id: params.id },
    select: { id: true, name: true },
  });
  if (!unit) {
    return NextResponse.json({ error: "Unit not found" }, { status: 404 });
  }

  let noticeId: string | null = null;
  try {
    const body = await req.json();
    if (typeof body?.noticeId === "string") noticeId = body.noticeId;
  } catch {
    /* no body — escalate everything pending */
  }

  // Unanswered active notices targeting this unit (optionally just one).
  const notices = await prisma.notice.findMany({
    where: {
      status: "ACTIVE",
      ...(noticeId ? { id: noticeId } : {}),
      targets: { some: { unitId: unit.id } },
      acknowledgments: { none: { unitId: unit.id } },
    },
    select: { id: true, title: true },
    orderBy: { createdAt: "desc" },
  });

  if (notices.length === 0) {
    return NextResponse.json({
      ok: true,
      escalated: 0,
      message: "Nothing unanswered to escalate for this unit.",
    });
  }

  const target = await getEscalationTarget(unit.id);
  if (!target) {
    return NextResponse.json(
      {
        error:
          "No LEADERSHIP user found on the unit's parent chain or globally. " +
          "Create a Leadership account (e.g. the Registrar) first.",
      },
      { status: 409 }
    );
  }

  const titles = notices.map((n) => n.title);
  await Promise.all(
    target.recipients.map((r) =>
      sendEscalationEmail(r.email, r.name, unit.name, target.pathDescription, titles)
    )
  );

  const recipientNames = target.recipients.map((r) => r.name).join(", ");
  await Promise.all(
    notices.map((n) =>
      logActivity(
        n.id,
        "ESCALATED",
        `Escalated ${unit.name}'s non-response to ${recipientNames} via ${target.pathDescription}.`,
        user.name
      )
    )
  );

  return NextResponse.json({
    ok: true,
    escalated: notices.length,
    escalatedTo: recipientNames,
    via: target.pathDescription,
  });
}
