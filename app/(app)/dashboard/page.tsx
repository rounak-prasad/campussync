import Link from "next/link";
import { redirect } from "next/navigation";
import {
  AlertTriangle,
  Building2,
  CheckCircle2,
  Eye,
  FileSignature,
  ListChecks,
  Mail,
  MapPin,
  MessageSquare,
  Phone,
  Sparkles,
} from "lucide-react";
import { Button } from "@/components/ui/button";

import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { getUserMemberships } from "@/lib/units";
import { getUnresponsiveUnits, UNRESPONSIVE_THRESHOLD } from "@/lib/health";
import { AccountabilityAlert } from "@/components/AccountabilityAlert";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Progress } from "@/components/ui/progress";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { NoticeCard } from "@/components/NoticeCard";
import { NoticeStatusBadge } from "@/components/NoticeStatusBadge";
import { PriorityBadge } from "@/components/PriorityBadge";
import { DeadlineCountdown } from "@/components/DeadlineCountdown";
import { DashboardActionItem } from "@/components/DashboardActionItem";
import { UNIT_ROLE_LABEL } from "@/types";
import type { NoticeStatus, Priority, ReadinessStatus } from "@/types";

export const dynamic = "force-dynamic";

/** LEADERSHIP: cross-unit visibility + the escalation authority (Part 3). */
async function LeadershipDashboard() {
  const [notices, unresponsive] = await Promise.all([
    prisma.notice.findMany({
      where: { status: "ACTIVE" },
      orderBy: [{ deadline: "asc" }, { createdAt: "desc" }],
      include: {
        targets: { include: { unit: { select: { name: true } } } },
        acknowledgments: true,
      },
    }),
    getUnresponsiveUnits(),
  ]);

  const rows = notices.map((n) => {
    const acked = new Set(n.acknowledgments.map((a) => a.unitId));
    const ready = n.acknowledgments.filter(
      (a) => a.readinessStatus === "READY"
    ).length;
    const pending = n.targets.filter((t) => !acked.has(t.unitId));
    return {
      id: n.id,
      title: n.title,
      priority: n.priority,
      deadline: n.deadline ? n.deadline.toISOString() : null,
      targetCount: n.targets.length,
      ready,
      pendingNames: pending.map((t) => t.unit.name),
    };
  });

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">
          Leadership Overview
        </h1>
        <p className="text-sm text-muted-foreground">
          Cross-unit visibility: every active notice, its readiness, and who is
          yet to respond. Escalations from the accountability chain land with
          you — and you hold the escalation authority (escalation.handle).
        </p>
      </div>

      {/* Part 3: escalation is Leadership's capability — the buttons live here. */}
      <AccountabilityAlert
        unresponsive={unresponsive.map((u) => ({
          unitId: u.unitId,
          name: u.name,
          unacknowledgedCount: u.unacknowledgedCount,
        }))}
        threshold={UNRESPONSIVE_THRESHOLD}
        showRemind={false}
      />

      <Card>
        <CardHeader>
          <CardTitle className="text-lg">Active notices across campus</CardTitle>
        </CardHeader>
        <CardContent className="p-0">
          {rows.length === 0 ? (
            <div className="py-12 text-center text-sm text-muted-foreground">
              No active notices.
            </div>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Notice</TableHead>
                  <TableHead>Priority</TableHead>
                  <TableHead>Deadline</TableHead>
                  <TableHead className="w-[200px]">Readiness</TableHead>
                  <TableHead>Awaiting response</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {rows.map((r) => {
                  const pct =
                    r.targetCount > 0
                      ? Math.round((r.ready / r.targetCount) * 100)
                      : 0;
                  return (
                    <TableRow key={r.id}>
                      <TableCell className="font-medium">{r.title}</TableCell>
                      <TableCell>
                        <PriorityBadge priority={r.priority} />
                      </TableCell>
                      <TableCell>
                        <DeadlineCountdown deadline={r.deadline} />
                      </TableCell>
                      <TableCell>
                        <div className="flex items-center gap-2">
                          <Progress value={pct} className="h-2" />
                          <span className="whitespace-nowrap text-xs text-muted-foreground">
                            {r.ready}/{r.targetCount}
                          </span>
                        </div>
                      </TableCell>
                      <TableCell className="max-w-[260px] truncate text-sm text-muted-foreground">
                        {r.pendingNames.length === 0 ? (
                          <span className="inline-flex items-center gap-1 text-green-600 dark:text-green-400">
                            <CheckCircle2 className="h-3.5 w-3.5" />
                            All responded
                          </span>
                        ) : (
                          r.pendingNames.join(", ")
                        )}
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

export default async function DashboardPage() {
  const session = await auth();
  if (!session?.user) redirect("/login");

  if (session.user.role === "LEADERSHIP") {
    return <LeadershipDashboard />;
  }

  const memberships = await getUserMemberships(session.user.id);
  if (memberships.length === 0) {
    return (
      <Alert>
        <AlertTriangle className="h-4 w-4" />
        <AlertTitle>No unit memberships</AlertTitle>
        <AlertDescription>
          Your account isn&apos;t a member of any unit yet. Please ask an
          administrator to add you to one (branch, office, service or
          committee).
        </AlertDescription>
      </Alert>
    );
  }

  const unitIds = memberships.map((m) => m.unitId);
  const [units, notices] = await Promise.all([
    prisma.unit.findMany({ where: { id: { in: unitIds } } }),
    prisma.notice.findMany({
      where: { targets: { some: { unitId: { in: unitIds } } } },
      include: {
        targets: { select: { unitId: true } },
        acknowledgments: { where: { unitId: { in: unitIds } } },
      },
      orderBy: { createdAt: "desc" },
    }),
  ]);
  const unitById = new Map(units.map((u) => [u.id, u]));
  const multiUnit = memberships.length > 1;

  // One row per (notice × my targeted unit) — a member of several units
  // answers separately for each unit the notice targets.
  interface Row {
    noticeId: string;
    unitId: string;
    unitName: string;
    title: string;
    priority: Priority;
    noticeStatus: NoticeStatus;
    deadline: string | null;
    acknowledged: boolean;
    readiness: ReadinessStatus;
    note: string | null;
  }
  const rows: Row[] = [];
  for (const n of notices) {
    const targeted = n.targets.filter((t) => unitById.has(t.unitId));
    for (const t of targeted) {
      const ack = n.acknowledgments.find((a) => a.unitId === t.unitId);
      rows.push({
        noticeId: n.id,
        unitId: t.unitId,
        unitName: unitById.get(t.unitId)?.name ?? "",
        title: n.title,
        priority: n.priority as Priority,
        noticeStatus: n.status as NoticeStatus,
        deadline: n.deadline ? n.deadline.toISOString() : null,
        acknowledged: Boolean(ack),
        readiness: (ack?.readinessStatus ?? "NOT_READY") as ReadinessStatus,
        note: ack?.readinessNote ?? null,
      });
    }
  }

  const actionRequired = rows
    .filter(
      (r) =>
        r.noticeStatus === "ACTIVE" && (!r.acknowledged || r.readiness === "NOT_READY")
    )
    .sort((a, b) => {
      if (!a.deadline && !b.deadline) return 0;
      if (!a.deadline) return 1;
      if (!b.deadline) return -1;
      return new Date(a.deadline).getTime() - new Date(b.deadline).getTime();
    });

  // Dedupe the "all notices" list per notice (show my readiness per unit inline).
  const seenNotice = new Set<string>();
  const allNotices = rows.filter((r) =>
    seenNotice.has(r.noticeId) ? false : (seenNotice.add(r.noticeId), true)
  );

  return (
    <div className="space-y-6">
      {/* Daily Workspace Quick-Launch Banner */}
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border bg-gradient-to-r from-indigo-950 via-slate-900 to-emerald-950 p-5 text-white shadow-sm">
        <div className="space-y-1">
          <div className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-emerald-300">
            <Sparkles className="h-3.5 w-3.5" />
            All-In-One Employee Workspace
          </div>
          <h2 className="text-lg font-bold">
            Clear approvals, e-sign Green-Sheet files, and coordinate with colleagues in 1 click
          </h2>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button asChild size="sm" className="bg-emerald-500 font-bold text-slate-950 hover:bg-emerald-400">
            <Link href="/dashboard/my-work">
              <ListChecks className="mr-1.5 h-4 w-4" />
              Open Morning Desk
            </Link>
          </Button>
          <Button asChild size="sm" variant="secondary" className="font-semibold">
            <Link href="/dashboard/files">
              <FileSignature className="mr-1.5 h-4 w-4" />
              Green-Sheet Files
            </Link>
          </Button>
          <Button asChild size="sm" variant="secondary" className="font-semibold">
            <Link href="/dashboard/chat">
              <MessageSquare className="mr-1.5 h-4 w-4" />
              Workrooms &amp; Queue
            </Link>
          </Button>
        </div>
      </div>

      {/* My units */}
      <div className={multiUnit ? "grid gap-4 sm:grid-cols-2" : ""}>
        {memberships.map((m) => {
          const u = unitById.get(m.unitId);
          return (
            <Card key={m.unitId}>
              <CardHeader>
                <CardTitle className="flex items-center gap-2 text-xl">
                  <Building2 className="h-5 w-5 text-muted-foreground" />
                  {m.unitName}
                  <span className="rounded-full border px-2 py-0.5 text-xs font-medium text-muted-foreground">
                    {m.title || UNIT_ROLE_LABEL[m.role]}
                  </span>
                </CardTitle>
                <div className="flex flex-wrap gap-x-6 gap-y-1 text-sm text-muted-foreground">
                  {u?.location && (
                    <span className="inline-flex items-center gap-1">
                      <MapPin className="h-4 w-4" />
                      {u.location}
                    </span>
                  )}
                  {u?.phone && (
                    <span className="inline-flex items-center gap-1">
                      <Phone className="h-4 w-4" />
                      {u.phone}
                    </span>
                  )}
                  {u?.email && (
                    <span className="inline-flex items-center gap-1">
                      <Mail className="h-4 w-4" />
                      {u.email}
                    </span>
                  )}
                </div>
              </CardHeader>
            </Card>
          );
        })}
      </div>

      {/* Action Required */}
      <section className="space-y-3">
        <div className="flex items-center gap-2">
          <AlertTriangle className="h-5 w-5 text-amber-500" />
          <h2 className="text-lg font-semibold">Action Required</h2>
          {actionRequired.length > 0 && (
            <span className="rounded-full bg-amber-100 px-2 py-0.5 text-xs font-semibold text-amber-800 dark:bg-amber-950 dark:text-amber-300">
              {actionRequired.length}
            </span>
          )}
        </div>

        {actionRequired.length === 0 ? (
          <Card>
            <CardContent className="flex items-center gap-3 py-8 text-sm text-muted-foreground">
              <CheckCircle2 className="h-5 w-5 text-green-600" />
              You&apos;re all caught up — every active notice has been
              acknowledged and is in progress.
            </CardContent>
          </Card>
        ) : (
          <div className="space-y-3">
            {actionRequired.map((r) => (
              <DashboardActionItem
                key={`${r.noticeId}-${r.unitId}`}
                noticeId={r.noticeId}
                unitId={r.unitId}
                unitName={multiUnit ? r.unitName : undefined}
                title={r.title}
                priority={r.priority}
                deadline={r.deadline}
                initialAcknowledged={r.acknowledged}
                initialStatus={r.readiness}
                initialNote={r.note}
              />
            ))}
          </div>
        )}
      </section>

      {/* All Notices */}
      <section className="space-y-3">
        <h2 className="text-lg font-semibold">All Notices</h2>
        {allNotices.length === 0 ? (
          <Card>
            <CardContent className="py-8 text-center text-sm text-muted-foreground">
              No notices have been directed to your units yet.
            </CardContent>
          </Card>
        ) : (
          <div className="grid gap-3">
            {allNotices.map((r) => (
              <NoticeCard
                key={r.noticeId}
                id={r.noticeId}
                title={r.title}
                priority={r.priority}
                deadline={r.deadline}
                href={`/notices/${r.noticeId}`}
                myReadiness={r.acknowledged ? r.readiness : null}
              >
                <NoticeStatusBadge status={r.noticeStatus} />
                {multiUnit && (
                  <span className="inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-xs text-muted-foreground">
                    <Eye className="h-3 w-3" />
                    {r.unitName}
                  </span>
                )}
              </NoticeCard>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
