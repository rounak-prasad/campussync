import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { ArrowLeft, CalendarClock, User } from "lucide-react";

import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { canAuthorNotice, getPermissionUser } from "@/lib/permissions";
import { getUserMemberships } from "@/lib/units";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Markdown } from "@/components/Markdown";
import { PriorityBadge } from "@/components/PriorityBadge";
import { NoticeStatusBadge } from "@/components/NoticeStatusBadge";
import { DeadlineCountdown } from "@/components/DeadlineCountdown";
import { AcknowledgmentPanel } from "@/components/AcknowledgmentPanel";
import { NoticeDiscussion } from "@/components/NoticeDiscussion";
import { MarkSeen } from "@/components/MarkSeen";
import { PublishNowButton } from "@/components/PublishNowButton";
import { AttachmentList } from "@/components/AttachmentList";
import { formatDateTime } from "@/lib/utils";
import type { ReadinessStatus } from "@/types";

export const dynamic = "force-dynamic";

export default async function NoticeDetailPage({
  params,
}: {
  params: { id: string };
}) {
  const session = await auth();
  if (!session?.user) redirect("/login");

  const memberships =
    session.user.role === "STAFF"
      ? await getUserMemberships(session.user.id)
      : [];
  const myUnitIds = memberships.map((m) => m.unitId);

  const notice = await prisma.notice.findUnique({
    where: { id: params.id },
    include: {
      createdBy: { select: { name: true } },
      targets: { select: { unitId: true } },
      acknowledgments: {
        where: { unitId: { in: myUnitIds.length ? myUnitIds : ["__none__"] } },
      },
      attachments: {
        select: { id: true, filename: true, mimeType: true, size: true },
        orderBy: { createdAt: "asc" },
      },
      revisions: { orderBy: { createdAt: "desc" } },
      comments: {
        orderBy: { createdAt: "asc" },
        include: {
          dependency: {
            select: { note: true, prerequisite: { select: { name: true } } },
          },
        },
      },
    },
  });

  if (!notice) notFound();

  // The unit(s) I act for on this notice: my memberships ∩ the notice targets.
  const targetIds = new Set(notice.targets.map((t) => t.unitId));
  const actingUnits = memberships.filter((m) => targetIds.has(m.unitId));
  const isTargeted = actingUnits.length > 0;
  const deadlineIso = notice.deadline ? notice.deadline.toISOString() : null;

  // Part 3: Deputies/Heads (or Leadership) may publish a pending draft from here.
  const unpublished = notice.status === "DRAFT" || notice.status === "SCHEDULED";
  let canPublishHere = false;
  if (unpublished) {
    const pu = await getPermissionUser();
    canPublishHere =
      !!pu &&
      canAuthorNotice(
        pu,
        notice.targets.map((t) => t.unitId),
        { publish: true, isPublic: notice.isPublic }
      );
  }

  // Standing edges where one of my acting units is the dependent — offered as
  // optional links when raising a blocker (reactive flag ↔ coordination graph).
  const dependencyEdges = isTargeted
    ? await prisma.unitDependency.findMany({
        where: { dependentId: { in: actingUnits.map((u) => u.unitId) } },
        include: { prerequisite: { select: { name: true } } },
      })
    : [];

  return (
    <div className="space-y-4">
      {isTargeted && <MarkSeen noticeId={notice.id} />}
      <Button asChild variant="ghost" size="sm" className="-ml-2">
        <Link href="/dashboard">
          <ArrowLeft className="mr-2 h-4 w-4" />
          Back to dashboard
        </Link>
      </Button>

      <div className="grid gap-6 lg:grid-cols-[1fr_360px]">
        {/* Notice content */}
        <Card>
          <CardHeader className="space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="flex flex-wrap items-center gap-2">
                <PriorityBadge priority={notice.priority} />
                <NoticeStatusBadge status={notice.status} />
              </span>
              {canPublishHere && <PublishNowButton noticeId={notice.id} />}
            </div>
            <CardTitle className="text-2xl">{notice.title}</CardTitle>
            <div className="flex flex-wrap items-center gap-4 text-sm text-muted-foreground">
              <span className="inline-flex items-center gap-1">
                <CalendarClock className="h-4 w-4" />
                <DeadlineCountdown deadline={deadlineIso} />
                {notice.deadline && (
                  <span className="ml-1">
                    ({formatDateTime(notice.deadline)})
                  </span>
                )}
              </span>
              <span className="inline-flex items-center gap-1">
                <User className="h-4 w-4" />
                {notice.createdBy.name}
              </span>
            </div>
          </CardHeader>
          <CardContent className="space-y-4">
            {notice.revisions.length > 0 && (
              <div className="rounded-md border border-amber-200 bg-amber-50 p-3 text-sm dark:border-amber-900 dark:bg-amber-950">
                <div className="mb-1 font-semibold text-amber-800 dark:text-amber-300">
                  Updates / Corrigenda
                </div>
                <ul className="space-y-1">
                  {notice.revisions.map((r) => (
                    <li
                      key={r.id}
                      className="text-amber-900 dark:text-amber-200"
                    >
                      <span className="font-medium">
                        {formatDateTime(r.createdAt)}:
                      </span>{" "}
                      {r.note}
                    </li>
                  ))}
                </ul>
              </div>
            )}
            <Markdown content={notice.content} className="text-base" />
            {notice.attachments.length > 0 && (
              <div className="border-t pt-4">
                <AttachmentList attachments={notice.attachments} />
              </div>
            )}
          </CardContent>
        </Card>

        {/* Acknowledgment panel(s) — one per acting unit */}
        <div className="space-y-4 lg:sticky lg:top-20 lg:h-fit">
          {isTargeted ? (
            actingUnits.map((m) => {
              const ack = notice.acknowledgments.find(
                (a) => a.unitId === m.unitId
              );
              return (
                <Card key={m.unitId}>
                  <CardHeader>
                    <CardTitle className="text-base">
                      Acknowledgment Panel
                      {actingUnits.length > 1 ? ` — ${m.unitCode}` : ""}
                    </CardTitle>
                  </CardHeader>
                  <CardContent>
                    <AcknowledgmentPanel
                      noticeId={notice.id}
                      unitId={m.unitId}
                      unitName={m.unitName}
                      deadline={deadlineIso}
                      initialAcknowledged={Boolean(ack)}
                      initialStatus={
                        (ack?.readinessStatus ?? "NOT_READY") as ReadinessStatus
                      }
                      initialNote={ack?.readinessNote ?? null}
                    />
                  </CardContent>
                </Card>
              );
            })
          ) : (
            <Card>
              <CardHeader>
                <CardTitle className="text-base">Acknowledgment Panel</CardTitle>
              </CardHeader>
              <CardContent>
                <p className="text-sm text-muted-foreground">
                  None of your units is a target of this notice, so there&apos;s
                  nothing to acknowledge here.
                </p>
              </CardContent>
            </Card>
          )}
        </div>
      </div>

      {/* Discussion thread */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base">Discussion</CardTitle>
        </CardHeader>
        <CardContent>
          <NoticeDiscussion
            noticeId={notice.id}
            canPost={isTargeted}
            actingUnitId={actingUnits[0]?.unitId}
            dependencyOptions={dependencyEdges.map((e) => ({
              id: e.id,
              prerequisiteName: e.prerequisite.name,
              note: e.note,
            }))}
            initial={notice.comments.map((c) => ({
              id: c.id,
              authorName: c.authorName,
              authorRole: c.authorRole,
              unitName: c.unitName,
              body: c.body,
              isBlocker: c.isBlocker,
              createdAt: c.createdAt.toISOString(),
              dependsOn: c.dependency
                ? {
                    prerequisiteName: c.dependency.prerequisite.name,
                    note: c.dependency.note,
                  }
                : null,
            }))}
          />
        </CardContent>
      </Card>
    </div>
  );
}
