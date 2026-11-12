import { NextResponse } from "next/server";

import { can, getPermissionUser } from "@/lib/permissions";
import { prisma } from "@/lib/prisma";
import { checkPromulgation, defaultLeadDays } from "@/lib/guardian/promulgation";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

/**
 * Phase 5 §4 — the rule lifecycle API. Managing a rule's lifecycle, its cohort
 * bindings and its announcement is `rule.promulgate` (SUPER_ADMIN, Registrar/
 * Leadership, IQAC). Rule *content* stays `knowledge.manage` (see /api/knowledge).
 */
async function requirePromulgate() {
  const user = await getPermissionUser();
  if (!user) {
    return { ok: false as const, res: NextResponse.json({ error: "Unauthorized" }, { status: 401 }) };
  }
  if (!can(user, "rule.promulgate")) {
    return {
      ok: false as const,
      res: NextResponse.json(
        { error: "Managing rule promulgation needs rule.promulgate (admin, Registrar or IQAC)." },
        { status: 403 }
      ),
    };
  }
  return { ok: true as const, user };
}

const LIFECYCLES = ["DRAFT", "ANNOUNCED", "EFFECTIVE", "SUPERSEDED"];

// GET /api/rules — rules participating in the lifecycle, with promulgation state.
export async function GET() {
  const guard = await requirePromulgate();
  if (!guard.ok) return guard.res;

  const rules = await prisma.knowledgeChunk.findMany({
    where: { OR: [{ bindsStudents: true }, { lifecycle: { not: "DRAFT" } }] },
    orderBy: [{ lifecycle: "asc" }, { updatedAt: "desc" }],
    select: {
      id: true, title: true, sourceRef: true, lifecycle: true, bindsStudents: true,
      requiredLeadDays: true, effectiveFrom: true, announcementNoticeId: true, announcedAt: true,
      cohortBindings: { select: { id: true, branchUnitId: true, semester: true, section: true } },
    },
  });

  // Attach the deterministic promulgation check so the UI can warn before it gates.
  const withChecks = await Promise.all(
    rules.map(async (r) => ({
      ...r,
      promulgation: r.bindsStudents ? await checkPromulgation(r.id) : null,
    }))
  );
  return NextResponse.json(withChecks);
}

// PATCH /api/rules — set lifecycle/binding fields and/or announce a rule.
//   { id, bindsStudents?, requiredLeadDays?, effectiveFrom?, bindings?[],
//     announce?: { noticeId } }
export async function PATCH(req: Request) {
  const guard = await requirePromulgate();
  if (!guard.ok) return guard.res;

  const body = await req.json().catch(() => ({}));
  const id = typeof body.id === "string" ? body.id : "";
  if (!id) return NextResponse.json({ error: "id is required" }, { status: 400 });

  const rule = await prisma.knowledgeChunk.findUnique({ where: { id }, select: { id: true, title: true, content: true } });
  if (!rule) return NextResponse.json({ error: "Rule not found" }, { status: 404 });

  const data: {
    bindsStudents?: boolean;
    requiredLeadDays?: number | null;
    effectiveFrom?: Date | null;
    lifecycle?: string;
    announcementNoticeId?: string | null;
    announcedAt?: Date | null;
  } = {};

  if (typeof body.bindsStudents === "boolean") {
    data.bindsStudents = body.bindsStudents;
    // A binding rule with no explicit lead time gets a burden-scaled default (§4.2).
    if (body.bindsStudents && body.requiredLeadDays == null) {
      data.requiredLeadDays = defaultLeadDays(rule.content, rule.title);
    }
  }
  if (body.requiredLeadDays !== undefined) {
    const n = Number(body.requiredLeadDays);
    data.requiredLeadDays = Number.isInteger(n) && n >= 0 ? n : null;
  }
  if (body.effectiveFrom !== undefined) {
    data.effectiveFrom = body.effectiveFrom ? new Date(body.effectiveFrom) : null;
  }
  if (typeof body.lifecycle === "string" && LIFECYCLES.includes(body.lifecycle)) {
    data.lifecycle = body.lifecycle;
  }

  // Announce: link a published notice as the rule's promulgation → ANNOUNCED.
  if (body.announce && typeof body.announce.noticeId === "string") {
    const notice = await prisma.notice.findUnique({
      where: { id: body.announce.noticeId },
      select: { id: true, status: true },
    });
    if (!notice) return NextResponse.json({ error: "Announcement notice not found" }, { status: 404 });
    if (notice.status !== "ACTIVE" && notice.status !== "ARCHIVED") {
      return NextResponse.json({ error: "The announcement notice must be published first." }, { status: 400 });
    }
    data.announcementNoticeId = notice.id;
    data.announcedAt = new Date();
    data.lifecycle = "ANNOUNCED";
  }

  await prisma.knowledgeChunk.update({ where: { id }, data });

  // Replace cohort bindings if provided.
  if (Array.isArray(body.bindings)) {
    await prisma.ruleCohortBinding.deleteMany({ where: { chunkId: id } });
    const rows = (body.bindings as Record<string, unknown>[])
      .map((b) => ({
        chunkId: id,
        branchUnitId: typeof b.branchUnitId === "string" && b.branchUnitId ? b.branchUnitId : null,
        semester: Number.isInteger(Number(b.semester)) ? Number(b.semester) : null,
        section: typeof b.section === "string" && b.section ? b.section : null,
      }));
    if (rows.length > 0) await prisma.ruleCohortBinding.createMany({ data: rows });
  }

  const promulgation = await checkPromulgation(id);
  return NextResponse.json({ ok: true, promulgation });
}
