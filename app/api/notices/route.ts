import { NextResponse } from "next/server";
import { Priority, NoticeStatus, DateKind } from "@prisma/client";

import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { can, canAuthorNotice, getPermissionUser } from "@/lib/permissions";
import { runImpactPass } from "@/lib/guardian/impact";
import type { ImpactReport } from "@/types";
import { triggerPusher } from "@/lib/pusher-server";
import { channels, events } from "@/lib/realtime";
import { sendNoticeAlert } from "@/lib/mailer";
import { notifyMany } from "@/lib/notify";
import { studentsTargetedByNotice } from "@/lib/awareness";
import { logActivity } from "@/lib/activity";

export const dynamic = "force-dynamic";

const PRIORITIES = ["LOW", "NORMAL", "HIGH", "URGENT"];
const STATUSES = ["ACTIVE", "ARCHIVED", "CANCELLED"];

// GET /api/notices — admin list with optional ?status= &priority= &q= &page=
export async function GET(req: Request) {
  const session = await auth();
  if (!session?.user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  if (session.user.role !== "SUPER_ADMIN") {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const { searchParams } = new URL(req.url);
  const status = searchParams.get("status");
  const priority = searchParams.get("priority");
  const q = searchParams.get("q")?.trim();
  const page = Math.max(1, Number(searchParams.get("page") || 1));
  const pageSize = 10;

  const where: {
    status?: NoticeStatus;
    priority?: Priority;
    title?: { contains: string; mode: "insensitive" };
  } = {};
  if (status && STATUSES.includes(status)) where.status = status as NoticeStatus;
  if (priority && PRIORITIES.includes(priority))
    where.priority = priority as Priority;
  if (q) where.title = { contains: q, mode: "insensitive" };

  const [total, notices] = await Promise.all([
    prisma.notice.count({ where }),
    prisma.notice.findMany({
      where,
      orderBy: { createdAt: "desc" },
      skip: (page - 1) * pageSize,
      take: pageSize,
      include: { targets: true, acknowledgments: true },
    }),
  ]);

  const items = notices.map((n) => ({
    id: n.id,
    title: n.title,
    priority: n.priority,
    status: n.status,
    deadline: n.deadline ? n.deadline.toISOString() : null,
    isPublic: n.isPublic,
    createdAt: n.createdAt.toISOString(),
    targetCount: n.targets.length,
    readyCount: n.acknowledgments.filter((a) => a.readinessStatus === "READY")
      .length,
  }));

  return NextResponse.json({ items, total, page, pageSize });
}

interface CohortInput {
  branchUnitId?: string | null;
  semester?: number | string | null;
  section?: string | null;
  batchYear?: number | string | null;
}

/** Sanitise cohort rows; `null` on a field means "all" (spec §4). */
function sanitizeCohorts(raw: unknown): {
  branchUnitId: string | null;
  semester: number | null;
  section: string | null;
  batchYear: number | null;
}[] {
  if (!Array.isArray(raw)) return [];
  const out: {
    branchUnitId: string | null;
    semester: number | null;
    section: string | null;
    batchYear: number | null;
  }[] = [];
  for (const c of raw as CohortInput[]) {
    if (!c || typeof c !== "object") continue;
    const branchUnitId =
      typeof c.branchUnitId === "string" && c.branchUnitId ? c.branchUnitId : null;
    const semester = Number(c.semester);
    const batchYear = Number(c.batchYear);
    const row = {
      branchUnitId,
      semester:
        Number.isInteger(semester) && semester >= 1 && semester <= 10
          ? semester
          : null,
      section:
        typeof c.section === "string" && c.section.trim()
          ? c.section.trim().slice(0, 10)
          : null,
      batchYear:
        Number.isInteger(batchYear) && batchYear >= 1950 && batchYear <= 2100
          ? batchYear
          : null,
    };
    // Skip the all-null row — "no cohort rows" already means "everyone".
    if (row.branchUnitId || row.semester || row.section || row.batchYear) {
      out.push(row);
    }
  }
  return out.slice(0, 30);
}

// POST /api/notices — create a notice, fan out Pusher + email + multi-channel notify.
export async function POST(req: Request) {
  const user = await getPermissionUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const body = await req.json();
  const { title, content, priority, deadline, isPublic, extractedDates, mode, publishAt, audienceTags, cohorts } = body;
  const unitIds: unknown = body.unitIds ?? body.departmentIds;
  const safeAudienceTags: string[] = Array.isArray(audienceTags)
    ? (audienceTags as unknown[])
        .filter((x): x is string => typeof x === "string" && x.trim().length > 0)
        .map((x) => x.trim().slice(0, 40))
        .slice(0, 30)
    : [];

  if (!title || typeof title !== "string" || !title.trim()) {
    return NextResponse.json({ error: "Title is required" }, { status: 400 });
  }
  if (!Array.isArray(unitIds) || unitIds.length === 0) {
    return NextResponse.json(
      { error: "Select at least one target unit" },
      { status: 400 }
    );
  }

  const safePriority: Priority = PRIORITIES.includes(priority)
    ? (priority as Priority)
    : "NORMAL";
  const safeCohorts = sanitizeCohorts(cohorts);

  const wantsDraft = mode === "draft";
  const wantsSchedule = mode === "schedule";
  const publishNow = !wantsDraft && !wantsSchedule;

  if (
    !canAuthorNotice(user, unitIds as string[], {
      publish: !wantsDraft,
      isPublic: Boolean(isPublic),
    })
  ) {
    return NextResponse.json(
      {
        error: wantsDraft
          ? "Drafting needs unit membership (notice.draft) in a targeted unit."
          : Boolean(isPublic)
            ? "Publishing to the public board needs institution-wide authority (Leadership)."
            : "Publishing needs Deputy/Head authority in a targeted unit.",
      },
      { status: 403 }
    );
  }
  const publishAtDate =
    wantsSchedule && publishAt ? new Date(publishAt) : null;
  const status: NoticeStatus = publishNow
    ? "ACTIVE"
    : wantsSchedule
      ? "SCHEDULED"
      : "DRAFT";

  const overrideReason =
    typeof body.overrideReason === "string"
      ? body.overrideReason.trim().slice(0, 500)
      : "";
  let guardianReport: ImpactReport | null = null;
  let overrode = false;
  if (process.env.ENABLE_AI === "true" && !wantsDraft) {
    const enforce = process.env.GUARDIAN_MODE === "enforce";
    if (enforce) {
      guardianReport = await runImpactPass({
        title: title.trim(),
        content: typeof content === "string" ? content : "",
        deadline: deadline ?? null,
        unitIds: unitIds as string[],
        cohorts: safeCohorts,
        extraDates: Array.isArray(extractedDates)
          ? (extractedDates as { label?: string; start?: string; end?: string }[])
              .filter((d) => typeof d?.start === "string")
              .map((d) => ({ label: d.label ?? "Date", start: d.start as string, end: d.end ?? null }))
          : [],
      });
    } else {
      const cr = body.impactReport;
      if (cr && typeof cr === "object" && Array.isArray(cr.findings)) {
        guardianReport = cr as ImpactReport;
      }
    }

    const highs = guardianReport?.findings.filter((f) => f.severity === "HIGH") ?? [];
    if (highs.length > 0) {
      const canOverride =
        can(user, "notice.publish_despite_warning") ||
        (unitIds as string[]).some((id) =>
          can(user, "notice.publish_despite_warning", { unit: { id } })
        );
      if (enforce && !canOverride) {
        return NextResponse.json(
          {
            error:
              "The guardian found HIGH-severity issues; publishing over them needs notice.publish_despite_warning (Leadership, or the unit Head).",
            findings: highs.map((f) => ({ type: f.type, message: f.message })),
          },
          { status: 403 }
        );
      }
      overrode = true;
    }
  }

  const notice = await prisma.notice.create({
    data: {
      title: title.trim(),
      content: typeof content === "string" ? content : "",
      priority: safePriority,
      deadline: deadline ? new Date(deadline) : null,
      isPublic: Boolean(isPublic),
      audienceTags: safeAudienceTags,
      status,
      publishAt: publishAtDate,
      createdById: user.id,
      targets: {
        create: (unitIds as string[]).map((unitId) => ({ unitId })),
      },
      cohortTargets: { create: safeCohorts },
    },
    include: { targets: { include: { unit: true } } },
  });

  if (publishNow) {
    const newNoticePayload = {
      noticeId: notice.id,
      title: notice.title,
      priority: notice.priority,
      deadline: notice.deadline ? notice.deadline.toISOString() : null,
    };

    await Promise.all(
      notice.targets.map((t) =>
        triggerPusher(channels.unit(t.unitId), events.newNotice, newNoticePayload)
      )
    );

    await Promise.all(
      notice.targets.map((t) =>
        sendNoticeAlert(t.unit.email, {
          id: notice.id,
          title: notice.title,
          content: notice.content,
          priority: notice.priority,
          deadline: notice.deadline,
        })
      )
    );

    // Phase 7c — Multi-channel reach to targeted unit staff & student cohorts.
    const importance =
      notice.priority === "URGENT" || notice.priority === "HIGH"
        ? "HIGH"
        : "ROUTINE";
    const unitMembers = await prisma.membership.findMany({
      where: { unitId: { in: notice.targets.map((t) => t.unitId) } },
      select: { userId: true },
    });
    const staffIds = Array.from(new Set(unitMembers.map((m) => m.userId)));
    if (staffIds.length > 0) {
      await notifyMany(
        staffIds,
        {
          title: `Action Required: ${notice.title}`,
          body: notice.content.slice(0, 180),
          url: `/notices/${notice.id}`,
        },
        importance
      ).catch(() => {});
    }

    if (notice.isPublic) {
      const studentIds = await studentsTargetedByNotice(notice.id).catch(
        () => [] as string[]
      );
      if (studentIds.length > 0) {
        await notifyMany(
          studentIds,
          {
            title: `New Notice: ${notice.title}`,
            body: notice.content.slice(0, 180),
            url: "/student",
          },
          "HIGH"
        ).catch(() => {});
      }
    }
  }

  // Persist extracted dates so the conflict guard "remembers" this notice.
  {
    const rows: {
      noticeId: string;
      label: string;
      startDate: Date;
      endDate: Date | null;
      kind: DateKind;
      source: string;
    }[] = [];

    if (Array.isArray(extractedDates)) {
      for (const d of extractedDates) {
        const start = d?.start ? new Date(d.start) : null;
        if (!start || Number.isNaN(start.getTime())) continue;
        rows.push({
          noticeId: notice.id,
          label: String(d?.label || "Date").slice(0, 120),
          startDate: start,
          endDate: d?.end ? new Date(d.end) : null,
          kind: (["DEADLINE", "EVENT", "PERIOD"].includes(d?.kind)
            ? d.kind
            : "EVENT") as DateKind,
          source: "content",
        });
      }
    }
    if (notice.deadline) {
      rows.push({
        noticeId: notice.id,
        label: "Stated deadline",
        startDate: notice.deadline,
        endDate: null,
        kind: DateKind.DEADLINE,
        source: "deadline",
      });
    }
    if (rows.length > 0) {
      try {
        await prisma.noticeDateEntry.createMany({ data: rows });
      } catch (err) {
        console.error("[notices] failed to persist date entries:", err);
      }
    }
  }

  if (publishNow) {
    await logActivity(
      notice.id,
      "CREATED",
      `Notice published to ${notice.targets.length} unit(s)${
        notice.isPublic ? " (public)" : ""
      }.`,
      user.name
    );
  }

  if (guardianReport) {
    await logActivity(
      notice.id,
      "GUARDIAN",
      `Guardian verdict: ${guardianReport.verdict}${
        guardianReport.degraded ? " (degraded — deterministic checks only)" : ""
      } · ${guardianReport.findings.length} finding(s)${
        guardianReport.findings.length
          ? ": " +
            guardianReport.findings
              .map((f) => `${f.severity} ${f.type} [${f.evidence.map((e) => e.ref).join(", ")}]`)
              .join("; ")
          : ""
      }.`,
      user.name
    );
    if (overrode) {
      const highs = guardianReport.findings.filter((f) => f.severity === "HIGH");
      await logActivity(
        notice.id,
        "OVERRIDE",
        `Published despite ${highs.length} HIGH finding(s): ${highs
          .map((f) => `${f.type} [${f.evidence.map((e) => e.ref).join(", ")}]`)
          .join("; ")}${overrideReason ? ` — reason: “${overrideReason}”` : ""}.`,
        user.name
      );
    }
  }

  if (publishNow) {
    if (Boolean(isPublic)) {
      const agentUrl = process.env.AI_AGENT_URL;
      if (agentUrl) {
        const allUnits = await prisma.unit.findMany({
          where: { isActive: true },
          select: { id: true, name: true, description: true, email: true },
        });
        fetch(`${agentUrl}/analyze-notice`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            noticeId: notice.id,
            title: notice.title,
            content: notice.content,
            priority: notice.priority,
            deadline: notice.deadline ? notice.deadline.toISOString() : null,
            targetedDeptIds: notice.targets.map((t) => t.unitId),
            allDepts: allUnits,
          }),
        }).catch((err: Error) =>
          console.warn(
            "[notices] AI agent unreachable — reminders skipped:",
            err.message
          )
        );
      }
    }
  } else {
    await logActivity(
      notice.id,
      "CREATED",
      wantsSchedule && publishAtDate
        ? `Scheduled to publish on ${publishAtDate.toLocaleString()}.`
        : "Saved as draft.",
      user.name
    );
  }

  return NextResponse.json({ id: notice.id, status }, { status: 201 });
}
