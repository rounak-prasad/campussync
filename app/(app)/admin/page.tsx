import Link from "next/link";
import { Bell, Building2, FileText, Users } from "lucide-react";

import { prisma } from "@/lib/prisma";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Progress } from "@/components/ui/progress";
import { PriorityBadge } from "@/components/PriorityBadge";
import { DeadlineCountdown } from "@/components/DeadlineCountdown";
import { getUnresponsiveUnits, UNRESPONSIVE_THRESHOLD } from "@/lib/health";
import { RecommendedNotices } from "@/components/RecommendedNotices";
import { AccountabilityAlert } from "@/components/AccountabilityAlert";

export const dynamic = "force-dynamic";

export default async function AdminOverviewPage() {
  const activeNotices = await prisma.notice.findMany({
    where: { status: "ACTIVE" },
    include: { targets: true, acknowledgments: true },
    orderBy: { createdAt: "desc" },
  });

  let pendingAcknowledgments = 0;
  let unitsNotReady = 0;

  for (const n of activeNotices) {
    const ackByUnit = new Map(n.acknowledgments.map((a) => [a.unitId, a]));
    for (const t of n.targets) {
      const ack = ackByUnit.get(t.unitId);
      if (!ack) {
        pendingAcknowledgments++;
        unitsNotReady++;
      } else if (ack.readinessStatus !== "READY") {
        unitsNotReady++;
      }
    }
  }

  const recent = activeNotices.slice(0, 8).map((n) => ({
    id: n.id,
    title: n.title,
    priority: n.priority,
    deadline: n.deadline ? n.deadline.toISOString() : null,
    targetCount: n.targets.length,
    readyCount: n.acknowledgments.filter((a) => a.readinessStatus === "READY")
      .length,
  }));

  const unresponsive = await getUnresponsiveUnits();

  const metrics = [
    {
      label: "Active Notices",
      value: activeNotices.length,
      icon: FileText,
      tone: "text-blue-600 dark:text-blue-400",
    },
    {
      label: "Pending Acknowledgments",
      value: pendingAcknowledgments,
      icon: Bell,
      tone: "text-amber-600 dark:text-amber-400",
    },
    {
      label: "Units Not Ready",
      value: unitsNotReady,
      icon: Building2,
      tone: "text-red-600 dark:text-red-400",
    },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Overview</h1>
          <p className="text-sm text-muted-foreground">
            Campus-wide notice and readiness summary.
          </p>
          <Link
            href="/admin/notice-health"
            className="text-xs text-muted-foreground underline underline-offset-2 hover:text-foreground"
          >
            Open Notice Health dashboard →
          </Link>
        </div>
        <Button asChild variant="outline">
          <Link href="/admin/notices">
            <FileText className="mr-2 h-4 w-4" />
            View All Notices
          </Link>
        </Button>
      </div>

      {/* Accountability alert + actions */}
      <AccountabilityAlert
        unresponsive={unresponsive.map((u) => ({
          unitId: u.unitId,
          name: u.name,
          unacknowledgedCount: u.unacknowledgedCount,
        }))}
        threshold={UNRESPONSIVE_THRESHOLD}
        showEscalate={false} /* escalation.handle is Leadership (Part 3) */
      />

      {/* Metric cards */}
      <div className="grid gap-4 sm:grid-cols-3">
        {metrics.map((m) => {
          const Icon = m.icon;
          return (
            <Card key={m.label}>
              <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                <CardTitle className="text-sm font-medium text-muted-foreground">
                  {m.label}
                </CardTitle>
                <Icon className={`h-5 w-5 ${m.tone}`} />
              </CardHeader>
              <CardContent>
                <div className="text-3xl font-bold">{m.value}</div>
              </CardContent>
            </Card>
          );
        })}
      </div>

      {/* AI-recommended notices */}
      <RecommendedNotices />

      {/* Recent notices */}
      <Card>
        <CardHeader className="flex flex-row items-center justify-between">
          <CardTitle className="text-lg">Recent Notices</CardTitle>
          <Button asChild variant="ghost" size="sm">
            <Link href="/admin/notices">View all</Link>
          </Button>
        </CardHeader>
        <CardContent>
          {recent.length === 0 ? (
            <div className="rounded-md border border-dashed py-10 text-center text-sm text-muted-foreground">
              No active notices yet — unit Deputies/Heads and Leadership author
              notices from their dashboards.
            </div>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Title</TableHead>
                  <TableHead>Priority</TableHead>
                  <TableHead>Deadline</TableHead>
                  <TableHead className="text-center">Units</TableHead>
                  <TableHead className="w-[200px]">Readiness</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {recent.map((n) => {
                  const pct =
                    n.targetCount > 0
                      ? Math.round((n.readyCount / n.targetCount) * 100)
                      : 0;
                  return (
                    <TableRow key={n.id}>
                      <TableCell className="font-medium">
                        <Link
                          href={`/admin/notices/${n.id}`}
                          className="hover:underline"
                        >
                          {n.title}
                        </Link>
                      </TableCell>
                      <TableCell>
                        <PriorityBadge priority={n.priority} />
                      </TableCell>
                      <TableCell>
                        <DeadlineCountdown deadline={n.deadline} />
                      </TableCell>
                      <TableCell className="text-center">
                        {n.targetCount}
                      </TableCell>
                      <TableCell>
                        <div className="flex items-center gap-2">
                          <Progress value={pct} className="h-2" />
                          <span className="whitespace-nowrap text-xs text-muted-foreground">
                            {n.readyCount} of {n.targetCount} ready
                          </span>
                        </div>
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>

      {/* Quick nav */}
      <div className="grid gap-4 sm:grid-cols-2">
        <Link href="/admin/units">
          <Card className="transition-colors hover:bg-accent">
            <CardContent className="flex items-center gap-3 p-5">
              <Building2 className="h-6 w-6 text-muted-foreground" />
              <div>
                <div className="font-semibold">Manage Units</div>
                <div className="text-sm text-muted-foreground">
                  Branches, offices, services, committees & their dependencies.
                </div>
              </div>
            </CardContent>
          </Card>
        </Link>
        <Link href="/admin/users">
          <Card className="transition-colors hover:bg-accent">
            <CardContent className="flex items-center gap-3 p-5">
              <Users className="h-6 w-6 text-muted-foreground" />
              <div>
                <div className="font-semibold">Manage Users</div>
                <div className="text-sm text-muted-foreground">
                  Create accounts, assign roles &amp; unit memberships.
                </div>
              </div>
            </CardContent>
          </Card>
        </Link>
      </div>
    </div>
  );
}
