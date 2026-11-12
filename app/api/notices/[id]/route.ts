import { NextResponse } from "next/server";
import { Priority, NoticeStatus } from "@prisma/client";

import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { can, getPermissionUser } from "@/lib/permissions";
import { triggerPusher } from "@/lib/pusher-server";
import { channels, events } from "@/lib/realtime";
import { logActivity } from "@/lib/activity";
import { consultRepresentative } from "@/lib/representative/brief";
import { cohortRefsFrom } from "@/lib/representative/cohort-state";

export const dynamic = "force-dynamic";

const PRIORITIES = ["LOW", "NORMAL", "HIGH", "URGENT"];

// GET /api/notices/[id] — full notice with relations (admin)
export async function GET(
  _req: Request,
  { params }: { params: { id: string } }
) {
  const session = await auth();
  if (!session?.user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  if (session.user.role !== "SUPER_ADMIN") {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const notice = await prisma.notice.findUnique({
    where: { id: params.id },
    include: {
      createdBy: { select: { name: true } },
      targets: { include: { unit: true } },
      cohortTargets: {
        include: { branch: { select: { id: true, name: true, code: true } } },
      },
      acknowledgments: {
        include: { unit: true, acknowledgedBy: { select: { name: true } } },
      },
    },
  });

  if (!notice) {
    return NextResponse.json({ error: "Notice not found" }, { status: 404 });
  }

  return NextResponse.json(notice);
}

// PATCH /api/notices/[id] — edit, archive, or cancel.
// Part 3 §6: the author may maintain their own notice; touching others'
// notices (edit / corrigendum / archive) needs `notice.edit_any` (Leadership).
export async function PATCH(
  req: Request,
  { params }: { params: { id: string } }
) {
  const user = await getPermissionUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const existing = await prisma.notice.findUnique({
    where: { id: params.id },
    include: {
      targets: true,
      cohortTargets: { select: { branchUnitId: true, semester: true, section: true } },
    },
  });
  if (!existing) {
    return NextResponse.json({ error: "Notice not found" }, { status: 404 });
  }

  const isAuthor = existing.createdById === user.id;
  if (!isAuthor && !can(user, "notice.edit_any")) {
    return NextResponse.json(
      { error: "Editing others' notices needs notice.edit_any (Leadership)." },
      { status: 403 }
    );
  }

  const body = await req.json();
  const { action } = body;

  // --- Archive / Cancel ---
  if (action === "archive" || action === "cancel") {
    const status: NoticeStatus = action === "archive" ? "ARCHIVED" : "CANCELLED";

    // §5.3 — cancelling a notice is a student-affecting decision; consult the
    // Representative first so the cohort state is surfaced before confirming.
    let brief = null;
    if (action === "cancel" && process.env.ENABLE_AI === "true") {
      const cohorts = await cohortRefsFrom(existing.cohortTargets);
      brief = await consultRepresentative({
        kind: "NOTICE_CANCEL",
        cohorts,
        note: `Cancelling “${existing.title}”.`,
      });
    }

    await prisma.notice.update({
      where: { id: params.id },
      data: { status },
    });

    const payload = { noticeId: params.id };
    await Promise.all([
      triggerPusher(channels.adminNotices, events.noticeArchived, payload),
      triggerPusher(channels.publicReadiness, events.noticeArchived, payload),
      ...existing.targets.map((t) =>
        triggerPusher(channels.unit(t.unitId), events.noticeArchived, payload)
      ),
    ]);

    await logActivity(
      params.id,
      status === "ARCHIVED" ? "ARCHIVED" : "CANCELLED",
      `Notice ${action === "archive" ? "archived" : "cancelled"}.`,
      user.name
    );
    if (brief?.summary) {
      await logActivity(params.id, "REPRESENTATIVE", `Representative brief: ${brief.summary}`, user.name);
    }

    return NextResponse.json({ ok: true, status, brief });
  }

  // --- Edit fields ---
  const { title, content, priority, deadline, isPublic } = body;
  const unitIds: unknown = body.unitIds ?? body.departmentIds;
  const data: {
    title?: string;
    content?: string;
    priority?: Priority;
    deadline?: Date | null;
    isPublic?: boolean;
  } = {};

  if (typeof title === "string" && title.trim()) data.title = title.trim();
  if (typeof content === "string") data.content = content;
  if (PRIORITIES.includes(priority)) data.priority = priority as Priority;
  if (deadline !== undefined)
    data.deadline = deadline ? new Date(deadline) : null;
  if (typeof isPublic === "boolean") data.isPublic = isPublic;

  await prisma.notice.update({ where: { id: params.id }, data });

  // Replace targets if provided.
  if (Array.isArray(unitIds)) {
    await prisma.noticeTarget.deleteMany({ where: { noticeId: params.id } });
    await prisma.noticeTarget.createMany({
      data: (unitIds as string[]).map((unitId) => ({
        noticeId: params.id,
        unitId,
      })),
      skipDuplicates: true,
    });
  }

  // Record a corrigendum/revision + audit entry for this edit (acks preserved).
  const corrigendumNote =
    typeof body.corrigendumNote === "string" ? body.corrigendumNote.trim() : "";
  const revisionNote = (corrigendumNote || "Notice details were updated.").slice(
    0,
    1000
  );
  await prisma.noticeRevision.create({
    data: { noticeId: params.id, note: revisionNote },
  });
  await logActivity(
    params.id,
    corrigendumNote ? "CORRIGENDUM" : "EDITED",
    corrigendumNote ? `Corrigendum: ${revisionNote}` : "Notice edited.",
    user.name
  );

  return NextResponse.json({ ok: true });
}

// DELETE /api/notices/[id] — hard delete: the author or notice.edit_any.
export async function DELETE(
  _req: Request,
  { params }: { params: { id: string } }
) {
  const user = await getPermissionUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const existing = await prisma.notice.findUnique({
    where: { id: params.id },
    select: { createdById: true },
  });
  if (!existing) {
    return NextResponse.json({ error: "Notice not found" }, { status: 404 });
  }
  if (existing.createdById !== user.id && !can(user, "notice.edit_any")) {
    return NextResponse.json(
      { error: "Deleting others' notices needs notice.edit_any (Leadership)." },
      { status: 403 }
    );
  }

  await prisma.notice.delete({ where: { id: params.id } });
  return NextResponse.json({ ok: true });
}
