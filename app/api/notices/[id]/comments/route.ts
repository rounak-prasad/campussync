import { NextResponse } from "next/server";

import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { logActivity } from "@/lib/activity";
import { resolveActingUnit } from "@/lib/units";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

// POST /api/notices/[id]/comments — admin or a member of a targeted unit can
// post to the notice's discussion thread (optionally flagged as a blocker).
// A blocker may reference a *standing* coordination edge via dependencyId
// (spec §4: NoticeComment links a reactive blocker to the dependency graph).
export async function POST(
  req: Request,
  { params }: { params: { id: string } }
) {
  const session = await auth();
  if (!session?.user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const { id: userId, role, name } = session.user;

  const notice = await prisma.notice.findUnique({
    where: { id: params.id },
    select: { id: true },
  });
  if (!notice) {
    return NextResponse.json({ error: "Notice not found" }, { status: 404 });
  }

  const json = await req.json().catch(() => ({}));

  const isAdmin = role === "SUPER_ADMIN";
  let actingUnit: { unitId: string; unitName: string } | null = null;
  if (!isAdmin) {
    if (role !== "STAFF") {
      return NextResponse.json(
        { error: "You can't post on this notice." },
        { status: 403 }
      );
    }
    actingUnit = await resolveActingUnit(
      userId,
      notice.id,
      typeof json.unitId === "string" ? json.unitId : null
    );
    if (!actingUnit) {
      return NextResponse.json(
        { error: "You can't post on this notice." },
        { status: 403 }
      );
    }
  }

  const text = typeof json.body === "string" ? json.body.trim() : "";
  const isBlocker = Boolean(json.isBlocker);
  if (text.length < 1) {
    return NextResponse.json({ error: "Message is empty" }, { status: 400 });
  }
  if (text.length > 2000) {
    return NextResponse.json(
      { error: "Message is too long (max 2000)" },
      { status: 400 }
    );
  }

  // Optional link to a standing dependency edge (only meaningful on blockers
  // raised by a unit; the unit must be the dependent side of the edge).
  let dependencyId: string | null = null;
  let dependencyLabel: string | null = null;
  if (isBlocker && actingUnit && typeof json.dependencyId === "string" && json.dependencyId) {
    const edge = await prisma.unitDependency.findUnique({
      where: { id: json.dependencyId },
      include: { prerequisite: { select: { name: true } } },
    });
    if (edge && edge.dependentId === actingUnit.unitId) {
      dependencyId = edge.id;
      dependencyLabel = edge.prerequisite.name;
    }
  }

  const comment = await prisma.noticeComment.create({
    data: {
      noticeId: notice.id,
      authorId: userId,
      authorName: name ?? "User",
      authorRole: role,
      unitId: actingUnit?.unitId ?? null,
      unitName: actingUnit?.unitName ?? null,
      dependencyId,
      body: text,
      isBlocker,
    },
    select: {
      id: true,
      authorName: true,
      authorRole: true,
      unitName: true,
      body: true,
      isBlocker: true,
      createdAt: true,
      dependency: {
        select: {
          id: true,
          note: true,
          prerequisite: { select: { name: true, code: true } },
        },
      },
    },
  });

  await logActivity(
    notice.id,
    "COMMENT",
    `${isBlocker ? "Blocker raised" : "Comment"} by ${name ?? "User"}${
      actingUnit ? ` (${actingUnit.unitName})` : ""
    }${dependencyLabel ? ` — standing dependency on ${dependencyLabel}` : ""}.`,
    name
  );

  return NextResponse.json(
    {
      comment: {
        id: comment.id,
        authorName: comment.authorName,
        authorRole: comment.authorRole,
        unitName: comment.unitName,
        body: comment.body,
        isBlocker: comment.isBlocker,
        createdAt: comment.createdAt.toISOString(),
        dependsOn: comment.dependency
          ? {
              prerequisiteName: comment.dependency.prerequisite.name,
              note: comment.dependency.note,
            }
          : null,
      },
    },
    { status: 201 }
  );
}
