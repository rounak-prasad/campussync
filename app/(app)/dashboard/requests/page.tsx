import Link from "next/link";
import { redirect } from "next/navigation";
import {
  AlertTriangle,
  ArrowRight,
  Inbox,
  Lock,
  ShieldAlert,
  Ticket,
} from "lucide-react";

import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { getUserMemberships } from "@/lib/units";
import { requestAccessWhere, runSlaSweep } from "@/lib/requests";
import { cn } from "@/lib/utils";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { DeadlineCountdown } from "@/components/DeadlineCountdown";
import { PriorityBadge } from "@/components/PriorityBadge";
import { RequestStatusBadge } from "@/components/RequestStatusBadge";
import { REQUEST_STATUSES, REQUEST_STATUS_LABEL } from "@/types";
import type { RequestStatus } from "@/types";

export const dynamic = "force-dynamic";

const OPEN: RequestStatus[] = ["SUBMITTED", "IN_PROGRESS", "ON_HOLD"];

export default async function RequestsQueuePage({
  searchParams,
}: {
  searchParams: { status?: string };
}) {
  const session = await auth();
  if (!session?.user) redirect("/login");
  if (session.user.role === "STUDENT") redirect("/student/requests");

  const { role, id: userId } = session.user;
  const memberships = await getUserMemberships(userId);
  const unitIds = memberships.map((m) => m.unitId);

  // The deterministic SLA checker also runs lazily on dashboard load (spec §7),
  // so breaches surface even without a scheduler.
  if (role === "LEADERSHIP" || role === "SUPER_ADMIN") {
    await runSlaSweep().catch(() => {});
  }

  const statusFilter =
    searchParams.status &&
    (REQUEST_STATUSES as string[]).includes(searchParams.status)
      ? (searchParams.status as RequestStatus)
      : null;

  // Hard access filter at the data layer (spec §5).
  const accessWhere = requestAccessWhere(role, userId, unitIds);

  const requests = await prisma.request.findMany({
    where: {
      AND: [accessWhere, statusFilter ? { status: statusFilter } : {}],
    },
    orderBy: [{ slaDueAt: "asc" }, { createdAt: "desc" }],
    include: {
      type: { select: { name: true } },
      ownerUnit: { select: { id: true, name: true, code: true } },
      requester: { select: { name: true } },
      assignee: { select: { name: true } },
      blockedBy: { select: { name: true } },
    },
    take: 200,
  });

  // SLA-urgency sort: open tickets first (earliest due first), then the rest.
  const open = requests.filter((r) => OPEN.includes(r.status as RequestStatus));
  const rest = requests.filter((r) => !OPEN.includes(r.status as RequestStatus));
  const ordered = [...open, ...rest];

  const isOversight = role === "LEADERSHIP" || role === "SUPER_ADMIN";

  // Accountability metrics (spec §7): open + breached per unit — zero AI.
  let metrics: { unit: string; code: string; open: number; breached: number }[] = [];
  if (isOversight) {
    const grouped = await prisma.request.groupBy({
      by: ["ownerUnitId", "isEscalated"],
      where: { isConfidential: false, status: { in: OPEN } },
      _count: { _all: true },
    });
    const units = await prisma.unit.findMany({
      where: { id: { in: grouped.map((g) => g.ownerUnitId) } },
      select: { id: true, name: true, code: true },
    });
    const byUnit = new Map<string, { unit: string; code: string; open: number; breached: number }>();
    for (const g of grouped) {
      const u = units.find((x) => x.id === g.ownerUnitId);
      if (!u) continue;
      const row = byUnit.get(u.id) ?? { unit: u.name, code: u.code, open: 0, breached: 0 };
      row.open += g._count._all;
      if (g.isEscalated) row.breached += g._count._all;
      byUnit.set(u.id, row);
    }
    metrics = Array.from(byUnit.values()).sort((a, b) => b.breached - a.breached || b.open - a.open);
  }

  const myQueueLabel = isOversight
    ? "All requests (confidential tickets stay inside their committees)"
    : `Queue for ${memberships.map((m) => m.unitCode).join(", ") || "your units"}`;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="flex items-center gap-2 text-2xl font-bold tracking-tight">
          {isOversight ? <ShieldAlert className="h-6 w-6" /> : <Inbox className="h-6 w-6" />}
          {isOversight ? "Requests — Oversight" : "Unit Requests"}
        </h1>
        <p className="text-sm text-muted-foreground">
          {isOversight
            ? "Cross-unit queues, SLA breaches and escalations. Every ticket has an owner and a clock."
            : "Your unit's inbox, sorted by SLA urgency. Pick up, coordinate, resolve — the clock is visible to the student."}
        </p>
      </div>

      {/* Accountability metrics (leadership / admin) */}
      {isOversight && metrics.length > 0 && (
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="flex items-center gap-2 text-base">
              <AlertTriangle className="h-4 w-4 text-amber-600" />
              Open load &amp; SLA breaches per unit
            </CardTitle>
          </CardHeader>
          <CardContent className="flex flex-wrap gap-2">
            {metrics.map((m) => (
              <span
                key={m.code}
                className={cn(
                  "inline-flex items-center gap-2 rounded-full border px-3 py-1 text-sm",
                  m.breached > 0 &&
                    "border-red-300 bg-red-50 dark:border-red-900 dark:bg-red-950"
                )}
              >
                <span className="font-medium">{m.code}</span>
                <span className="text-muted-foreground">{m.open} open</span>
                {m.breached > 0 && (
                  <span className="font-semibold text-red-700 dark:text-red-300">
                    {m.breached} breached
                  </span>
                )}
              </span>
            ))}
          </CardContent>
        </Card>
      )}

      {/* Status filter */}
      <div className="flex flex-wrap gap-2">
        <Link
          href="/dashboard/requests"
          className={cn(
            "rounded-md border px-3 py-1.5 text-sm transition-colors",
            !statusFilter ? "border-primary bg-accent font-medium" : "hover:bg-accent/50"
          )}
        >
          All
        </Link>
        {REQUEST_STATUSES.map((s) => (
          <Link
            key={s}
            href={`/dashboard/requests?status=${s}`}
            className={cn(
              "rounded-md border px-3 py-1.5 text-sm transition-colors",
              statusFilter === s
                ? "border-primary bg-accent font-medium"
                : "hover:bg-accent/50"
            )}
          >
            {REQUEST_STATUS_LABEL[s]}
          </Link>
        ))}
      </div>

      <Card>
        <CardContent className="p-0">
          {ordered.length === 0 ? (
            <div className="py-12 text-center text-sm text-muted-foreground">
              <Ticket className="mx-auto mb-2 h-6 w-6" />
              No requests {statusFilter ? `with status “${REQUEST_STATUS_LABEL[statusFilter]}”` : "yet"}.
            </div>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Ticket</TableHead>
                  <TableHead>Type / Title</TableHead>
                  {isOversight && <TableHead>Unit</TableHead>}
                  <TableHead>Status</TableHead>
                  <TableHead>Priority</TableHead>
                  <TableHead>SLA</TableHead>
                  <TableHead>Assignee</TableHead>
                  <TableHead className="text-right" />
                </TableRow>
              </TableHeader>
              <TableBody>
                {ordered.map((r) => (
                  <TableRow
                    key={r.id}
                    className={cn(r.isEscalated && "bg-red-50/60 dark:bg-red-950/30")}
                  >
                    <TableCell className="whitespace-nowrap font-mono text-xs">
                      {r.ticketNo}
                      {r.isConfidential && (
                        <Lock className="ml-1 inline h-3 w-3 text-amber-600" />
                      )}
                    </TableCell>
                    <TableCell className="max-w-[280px]">
                      <div className="truncate font-medium">{r.title}</div>
                      <div className="truncate text-xs text-muted-foreground">
                        {r.type.name} · {r.requester.name}
                        {r.blockedBy ? ` · blocked on ${r.blockedBy.name}` : ""}
                      </div>
                    </TableCell>
                    {isOversight && (
                      <TableCell className="whitespace-nowrap text-sm text-muted-foreground">
                        {r.ownerUnit.code}
                      </TableCell>
                    )}
                    <TableCell>
                      <RequestStatusBadge status={r.status} />
                    </TableCell>
                    <TableCell>
                      <PriorityBadge priority={r.priority} />
                    </TableCell>
                    <TableCell className="whitespace-nowrap">
                      {OPEN.includes(r.status as RequestStatus) ? (
                        <DeadlineCountdown deadline={r.slaDueAt.toISOString()} />
                      ) : (
                        <span className="text-xs text-muted-foreground">—</span>
                      )}
                    </TableCell>
                    <TableCell className="whitespace-nowrap text-sm text-muted-foreground">
                      {r.assignee?.name ?? "—"}
                    </TableCell>
                    <TableCell className="text-right">
                      <Link
                        href={`/dashboard/requests/${r.id}`}
                        className="inline-flex items-center gap-1 text-sm text-blue-600 underline-offset-2 hover:underline dark:text-blue-400"
                      >
                        Open
                        <ArrowRight className="h-3.5 w-3.5" />
                      </Link>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>

      <p className="text-xs text-muted-foreground">{myQueueLabel}.</p>
    </div>
  );
}
