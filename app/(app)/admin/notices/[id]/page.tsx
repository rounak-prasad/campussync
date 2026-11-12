import Link from "next/link";
import { notFound } from "next/navigation";
import {
  ArrowLeft,
  CalendarClock,
  FileDown,
  Globe,
  Lock,
  User,
} from "lucide-react";

import { prisma } from "@/lib/prisma";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Separator } from "@/components/ui/separator";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { Markdown } from "@/components/Markdown";
import { PriorityBadge } from "@/components/PriorityBadge";
import { NoticeStatusBadge } from "@/components/NoticeStatusBadge";
import { DeadlineCountdown } from "@/components/DeadlineCountdown";
import { NoticeAdminActions } from "@/components/NoticeAdminActions";
import { AcknowledgmentTracker } from "@/components/AcknowledgmentTracker";
import { NoticeAttachmentsManager } from "@/components/NoticeAttachmentsManager";
import { NoticeDiscussion } from "@/components/NoticeDiscussion";
import { formatDateTime } from "@/lib/utils";
import type { UnitReadiness } from "@/types";

export const dynamic = "force-dynamic";

export default async function AdminNoticeDetailPage({
  params,
}: {
  params: { id: string };
}) {
  const notice = await prisma.notice.findUnique({
    where: { id: params.id },
    include: {
      createdBy: { select: { name: true } },
      targets: { include: { unit: true } },
      cohortTargets: {
        include: { branch: { select: { code: true, name: true } } },
      },
      acknowledgments: {
        include: { acknowledgedBy: { select: { name: true } } },
      },
      attachments: {
        select: { id: true, filename: true, mimeType: true, size: true },
        orderBy: { createdAt: "asc" },
      },
      revisions: { orderBy: { createdAt: "desc" } },
      activity: { orderBy: { createdAt: "desc" }, take: 50 },
      comments: {
        orderBy: { createdAt: "asc" },
        include: {
          dependency: {
            select: { note: true, prerequisite: { select: { name: true } } },
          },
        },
      },
      seenReceipts: { select: { unitId: true, seenAt: true } },
    },
  });

  if (!notice) notFound();

  const ackByUnit = new Map(notice.acknowledgments.map((a) => [a.unitId, a]));
  const seenByUnit = new Map(
    notice.seenReceipts.map((s) => [s.unitId, s.seenAt.toISOString()])
  );

  const readiness: UnitReadiness[] = notice.targets.map((t) => {
    const ack = ackByUnit.get(t.unitId);
    return {
      unitId: t.unitId,
      unitName: t.unit.name,
      location: t.unit.location,
      phone: t.unit.phone,
      acknowledged: Boolean(ack),
      acknowledgedByName: ack?.acknowledgedBy.name ?? null,
      acknowledgedAt: ack ? ack.updatedAt.toISOString() : null,
      readinessStatus: ack?.readinessStatus ?? "NOT_READY",
      readinessNote: ack?.readinessNote ?? null,
      seenAt: seenByUnit.get(t.unitId) ?? null,
    };
  });

  const cohortLabel = (c: (typeof notice.cohortTargets)[number]) => {
    const parts: string[] = [];
    parts.push(c.branch ? c.branch.code : "All branches");
    if (c.semester) parts.push(`Sem ${c.semester}`);
    if (c.section) parts.push(`Sec ${c.section}`);
    if (c.batchYear) parts.push(`Batch ${c.batchYear}`);
    return parts.join(" · ");
  };

  const readyCount = readiness.filter((r) => r.readinessStatus === "READY")
    .length;
  const pct =
    readiness.length > 0
      ? Math.round((readyCount / readiness.length) * 100)
      : 0;
  const deadlineIso = notice.deadline ? notice.deadline.toISOString() : null;

  return (
    <div className="space-y-6">
      <Button asChild variant="ghost" size="sm" className="-ml-2">
        <Link href="/admin/notices">
          <ArrowLeft className="mr-2 h-4 w-4" />
          Back to notices
        </Link>
      </Button>

      {/* Top section */}
      <Card>
        <CardHeader>
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="space-y-2">
              <div className="flex flex-wrap items-center gap-2">
                <PriorityBadge priority={notice.priority} />
                <NoticeStatusBadge status={notice.status} />
                <span className="inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs font-medium text-muted-foreground">
                  {notice.isPublic ? (
                    <>
                      <Globe className="h-3 w-3" /> Public
                    </>
                  ) : (
                    <>
                      <Lock className="h-3 w-3" /> Internal
                    </>
                  )}
                </span>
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
                  Created by {notice.createdBy.name}
                </span>
              </div>
            </div>
            <div className="flex flex-col items-end gap-2">
              <NoticeAdminActions
                notice={{
                  id: notice.id,
                  title: notice.title,
                  content: notice.content,
                  priority: notice.priority,
                  deadline: deadlineIso,
                  isPublic: notice.isPublic,
                  status: notice.status,
                }}
              />
              <Button asChild variant="outline" size="sm">
                <Link
                  href={`/admin/notice-pdf?subject=${encodeURIComponent(
                    notice.title
                  )}&body=${encodeURIComponent(notice.content)}`}
                >
                  <FileDown className="mr-2 h-4 w-4" />
                  Generate PDF
                </Link>
              </Button>
            </div>
          </div>
        </CardHeader>
        <CardContent className="space-y-4">
          <Markdown content={notice.content} className="text-base" />
          {notice.cohortTargets.length > 0 && (
            <div className="flex flex-wrap items-center gap-1.5 text-sm">
              <span className="font-medium">Student audience:</span>
              {notice.cohortTargets.map((c) => (
                <span
                  key={c.id}
                  className="inline-flex items-center rounded-full border border-primary/30 bg-primary/10 px-2 py-0.5 text-xs font-medium"
                >
                  {cohortLabel(c)}
                </span>
              ))}
            </div>
          )}
          <Separator />
          <div className="flex items-center gap-3">
            <Progress value={pct} className="h-2 max-w-xs" />
            <span className="text-sm text-muted-foreground">
              {readyCount} of {readiness.length} units ready
            </span>
          </div>
        </CardContent>
      </Card>

      {/* Corrigenda / updates */}
      {notice.revisions.length > 0 && (
        <Card className="border-amber-200 dark:border-amber-900">
          <CardHeader className="pb-2">
            <CardTitle className="text-base">Corrigenda / Updates</CardTitle>
          </CardHeader>
          <CardContent>
            <ul className="space-y-2">
              {notice.revisions.map((r) => (
                <li key={r.id} className="text-sm">
                  <span className="font-medium">
                    Corrigendum dated {formatDateTime(r.createdAt)}:
                  </span>{" "}
                  <span className="text-muted-foreground">{r.note}</span>
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>
      )}

      {/* Attachments */}
      <div>
        <h2 className="mb-3 text-lg font-semibold">Attachments</h2>
        <Card>
          <CardContent className="p-4">
            <NoticeAttachmentsManager
              noticeId={notice.id}
              initial={notice.attachments}
            />
          </CardContent>
        </Card>
      </div>

      {/* Readiness tracker */}
      <div>
        <h2 className="mb-3 text-lg font-semibold">Unit Readiness Tracker</h2>
        {/* Part 3: manual escalation is escalation.handle (Leadership) */}
        <AcknowledgmentTracker
          noticeId={notice.id}
          deadline={deadlineIso}
          initial={readiness}
          canEscalate={false}
        />
      </div>

      {/* Discussion thread */}
      <div>
        <h2 className="mb-3 text-lg font-semibold">Discussion</h2>
        <Card>
          <CardContent className="p-4">
            <NoticeDiscussion
              noticeId={notice.id}
              canPost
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

      {/* Activity log (audit trail) */}
      <div>
        <h2 className="mb-3 text-lg font-semibold">Activity Log</h2>
        <Card>
          <CardContent className="p-4">
            {notice.activity.length === 0 ? (
              <p className="text-sm text-muted-foreground">No activity yet.</p>
            ) : (
              <ul className="space-y-3">
                {notice.activity.map((a) => (
                  <li key={a.id} className="flex gap-3 text-sm">
                    <span className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-muted-foreground/50" />
                    <div>
                      <div>{a.message}</div>
                      <div className="text-xs text-muted-foreground">
                        {a.actorName ? `${a.actorName} · ` : ""}
                        {formatDateTime(a.createdAt)}
                      </div>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
