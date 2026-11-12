import { redirect } from "next/navigation";
import Link from "next/link";
import {
  AlertTriangle,
  BookOpenCheck,
  CheckCircle2,
  Download,
  History,
  Megaphone,
  Repeat,
  ShieldAlert,
  ShieldOff,
} from "lucide-react";

import { prisma } from "@/lib/prisma";
import { can, getPermissionUser } from "@/lib/permissions";
import { computeAccountabilityMetrics } from "@/lib/accountability/metrics";
import { cn, formatDateTime } from "@/lib/utils";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";

export const dynamic = "force-dynamic";

// Phase 4 §8 & Phase 7 §5 — the IQAC payoff: hardship trends, SLA-breach
// heatmap, per-unit grievance resolution metrics, promulgation compliance,
// guardian/override log, notice outcomes, and NAAC/NBA CSV/JSON export.
export default async function IqacDashboardPage() {
  const user = await getPermissionUser();
  if (!user) redirect("/login");
  if (user.role === "STUDENT") redirect("/student");

  if (!can(user, "guardian.view_reports")) {
    return (
      <div className="mx-auto max-w-2xl py-10">
        <Alert>
          <ShieldOff className="h-4 w-4" />
          <AlertTitle>guardian.view_reports required</AlertTitle>
          <AlertDescription>
            The quality dashboard is visible to Leadership and IQAC committee
            members.
          </AlertDescription>
        </Alert>
      </div>
    );
  }

  const canExport = can(user, "accountability.export");

  const [
    facts,
    breachGroups,
    units,
    overrideLog,
    outcomes,
    memory,
    accountability,
  ] = await Promise.all([
    prisma.hardshipFact.findMany({
      where: { status: "ACTIVE" },
      orderBy: [{ occurrences: "desc" }, { lastSeenAt: "desc" }],
      take: 20,
    }),
    prisma.request.groupBy({
      by: ["ownerUnitId"],
      where: { isEscalated: true, isConfidential: false },
      _count: { _all: true },
    }),
    prisma.unit.findMany({ select: { id: true, name: true, code: true } }),
    prisma.noticeActivity.findMany({
      where: { type: { in: ["GUARDIAN", "OVERRIDE"] } },
      orderBy: { createdAt: "desc" },
      take: 30,
      include: { notice: { select: { title: true } } },
    }),
    prisma.noticeOutcome.findMany({
      orderBy: { computedAt: "desc" },
      take: 12,
      include: { notice: { select: { title: true } } },
    }),
    Promise.all([
      prisma.knowledgeChunk.count({ where: { isActive: true } }),
      prisma.knowledgeChunk.count({
        where: { isActive: true, isHardRule: true },
      }),
      prisma.hardshipFact.count({ where: { status: "ACTIVE" } }),
      prisma.noticeOutcome.count(),
      prisma.academicCalendarEntry.count(),
    ]),
    computeAccountabilityMetrics(),
  ]);

  const codeOf = new Map(units.map((u) => [u.id, u.code]));
  const nameOf = new Map(units.map((u) => [u.id, u.name]));
  const factBranch = (id: string | null) =>
    id ? codeOf.get(id) ?? "?" : "All branches";
  const [chunkCount, hardRuleCount, factCount, outcomeCount, calendarCount] =
    memory;

  const stats = [
    {
      label: "Knowledge chunks",
      value: chunkCount,
      note: `${hardRuleCount} hard rule(s)`,
    },
    {
      label: "Promulgation compliance",
      value: `${accountability.promulgation.compliancePct}%`,
      note: `${accountability.promulgation.announcedWithAdequateLead}/${accountability.promulgation.studentBindingRules} binding rules with lead time`,
    },
    {
      label: "Grievance resolution rate",
      value: `${Math.round(accountability.grievance.resolutionRate * 100)}%`,
      note:
        accountability.grievance.medianResolutionHours != null
          ? `Median ${accountability.grievance.medianResolutionHours}h (${accountability.grievance.resolved}/${accountability.grievance.total})`
          : `${accountability.grievance.resolved}/${accountability.grievance.total} resolved`,
    },
    {
      label: "Notice readiness at deadline",
      value:
        accountability.notices.avgReadinessAtDeadline != null
          ? `${accountability.notices.avgReadinessAtDeadline}%`
          : "—",
      note: `${outcomeCount} outcome(s) · ${calendarCount} calendar window(s) · ${factCount} hardship(s)`,
    },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="flex items-center gap-2 text-2xl font-bold tracking-tight">
            <ShieldAlert className="h-6 w-6" />
            IQAC — Quality, Promulgation &amp; Accreditation Evidence
          </h1>
          <p className="text-sm text-muted-foreground">
            Complaint trends, per-unit resolution SLAs, promulgation compliance,
            the guardian&apos;s findings, and every recorded override — the
            provable governance evidence NAAC/NBA ask for.
          </p>
        </div>
        {canExport && (
          <div className="flex items-center gap-2">
            <Button asChild size="sm" variant="outline">
              <Link href="/api/accountability/export?format=json">
                <Download className="mr-1.5 h-4 w-4" />
                Export JSON
              </Link>
            </Button>
            <Button asChild size="sm">
              <Link href="/api/accountability/export?format=csv">
                <Download className="mr-1.5 h-4 w-4" />
                Export NAAC/NBA CSV
              </Link>
            </Button>
          </div>
        )}
      </div>

      {/* Top-level accreditation metrics */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {stats.map((s) => (
          <Card key={s.label}>
            <CardHeader className="pb-2">
              <CardTitle className="flex items-center gap-2 text-sm font-medium text-muted-foreground">
                <BookOpenCheck className="h-4 w-4" />
                {s.label}
              </CardTitle>
            </CardHeader>
            <CardContent>
              <div className="text-3xl font-bold">{s.value}</div>
              <div className="text-xs text-muted-foreground">{s.note}</div>
            </CardContent>
          </Card>
        ))}
      </div>

      {/* Per-unit grievance resolution table (Phase 7d) */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-lg">
            <CheckCircle2 className="h-5 w-5 text-emerald-600" />
            Grievance &amp; Request Resolution by Unit (Confidential Excluded)
          </CardTitle>
        </CardHeader>
        <CardContent className="p-0">
          {accountability.grievance.perUnit.length === 0 ? (
            <p className="px-6 pb-6 text-sm text-muted-foreground">
              No student requests recorded yet.
            </p>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Unit</TableHead>
                  <TableHead className="text-center">Total Tickets</TableHead>
                  <TableHead className="text-center">Resolved</TableHead>
                  <TableHead className="text-center">Resolution Rate</TableHead>
                  <TableHead className="text-right">
                    Median Resolution Time
                  </TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {accountability.grievance.perUnit.map((u) => (
                  <TableRow key={u.unitCode}>
                    <TableCell className="font-medium">
                      {u.unitCode} — {u.unitName}
                    </TableCell>
                    <TableCell className="text-center">{u.total}</TableCell>
                    <TableCell className="text-center">{u.resolved}</TableCell>
                    <TableCell className="text-center">
                      {Math.round(u.resolutionRate * 100)}%
                    </TableCell>
                    <TableCell className="text-right text-sm text-muted-foreground">
                      {u.medianHours != null ? `${u.medianHours} hrs` : "—"}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>

      {/* Promulgation shortfalls (Phase 5 / 7d) */}
      {accountability.promulgation.shortfalls.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-lg">
              <Megaphone className="h-5 w-5 text-amber-600" />
              Rule Promulgation Lead-Time Shortfalls
            </CardTitle>
          </CardHeader>
          <CardContent className="p-0">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Rule Ref</TableHead>
                  <TableHead>Title</TableHead>
                  <TableHead className="text-center">Actual Lead Days</TableHead>
                  <TableHead className="text-center">
                    Required Lead Days
                  </TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {accountability.promulgation.shortfalls.map((s) => (
                  <TableRow key={s.ruleRef}>
                    <TableCell className="font-medium">{s.ruleRef}</TableCell>
                    <TableCell>{s.title}</TableCell>
                    <TableCell className="text-center text-red-600">
                      {s.leadDays ?? "Unannounced"}
                    </TableCell>
                    <TableCell className="text-center">
                      {s.requiredLeadDays}d
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </CardContent>
        </Card>
      )}

      {/* Recurring hardships */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-lg">
            <Repeat className="h-5 w-5 text-amber-600" />
            Recurring hardships (verified, distilled)
          </CardTitle>
        </CardHeader>
        <CardContent className="p-0">
          {facts.length === 0 ? (
            <p className="px-6 pb-6 text-sm text-muted-foreground">
              No hardship facts yet — run the curation pipeline over verified
              compliance reports.
            </p>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Category</TableHead>
                  <TableHead>Condition</TableHead>
                  <TableHead>Scope</TableHead>
                  <TableHead className="text-center">Seen</TableHead>
                  <TableHead>Severity</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {facts.map((f) => (
                  <TableRow key={f.id}>
                    <TableCell className="whitespace-nowrap font-medium">
                      {f.category}
                    </TableCell>
                    <TableCell className="max-w-[380px] text-sm">
                      {f.condition}
                    </TableCell>
                    <TableCell className="whitespace-nowrap text-sm text-muted-foreground">
                      {factBranch(f.branchUnitId)}
                      {f.semester ? ` · Sem ${f.semester}` : ""}
                    </TableCell>
                    <TableCell className="text-center">
                      {f.occurrences}×{f.isRecurring ? " ↻" : ""}
                    </TableCell>
                    <TableCell>
                      <span
                        className={cn(
                          "rounded-full border px-2 py-0.5 text-xs font-semibold",
                          f.severity === "HIGH"
                            ? "border-red-200 bg-red-50 text-red-700 dark:border-red-900 dark:bg-red-950 dark:text-red-300"
                            : f.severity === "MEDIUM"
                              ? "border-amber-200 bg-amber-50 text-amber-800 dark:border-amber-900 dark:bg-amber-950 dark:text-amber-300"
                              : "border-slate-200 bg-slate-50 text-slate-700 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300"
                        )}
                      >
                        {f.severity}
                      </span>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>

      {/* SLA-breach heatmap (Part 2 data) */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-lg">
            <AlertTriangle className="h-5 w-5 text-red-600" />
            SLA breaches by unit (all time)
          </CardTitle>
        </CardHeader>
        <CardContent className="flex flex-wrap gap-2">
          {breachGroups.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              No breaches recorded.
            </p>
          ) : (
            breachGroups
              .sort((a, b) => b._count._all - a._count._all)
              .map((g) => (
                <span
                  key={g.ownerUnitId}
                  className="inline-flex items-center gap-2 rounded-full border border-red-200 bg-red-50 px-3 py-1 text-sm dark:border-red-900 dark:bg-red-950"
                >
                  <span className="font-medium">
                    {nameOf.get(g.ownerUnitId) ?? g.ownerUnitId}
                  </span>
                  <span className="font-semibold text-red-700 dark:text-red-300">
                    {g._count._all} breached
                  </span>
                </span>
              ))
          )}
        </CardContent>
      </Card>

      {/* Guardian & override log */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-lg">
            <History className="h-5 w-5" />
            Guardian verdicts &amp; overrides (the permanent record)
          </CardTitle>
        </CardHeader>
        <CardContent>
          {overrideLog.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              No guardian activity yet — verdicts and overrides appear here the
              moment notices pass through the impact check.
            </p>
          ) : (
            <ul className="space-y-2">
              {overrideLog.map((a) => (
                <li
                  key={a.id}
                  className={cn(
                    "rounded-md border p-2.5 text-sm",
                    a.type === "OVERRIDE" &&
                      "border-red-300 bg-red-50 dark:border-red-900 dark:bg-red-950"
                  )}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
                    <span
                      className={cn(
                        "font-semibold uppercase tracking-wide",
                        a.type === "OVERRIDE"
                          ? "text-red-700 dark:text-red-300"
                          : "text-foreground"
                      )}
                    >
                      {a.type}
                    </span>
                    <span>
                      {a.actorName ? `${a.actorName} · ` : ""}
                      {formatDateTime(a.createdAt)}
                    </span>
                  </div>
                  <div className="mt-0.5 font-medium">{a.notice.title}</div>
                  <p className="text-xs text-muted-foreground">{a.message}</p>
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>

      {/* Notice outcomes */}
      <Card>
        <CardHeader>
          <CardTitle className="text-lg">
            Decision → outcome log (what actually happened)
          </CardTitle>
        </CardHeader>
        <CardContent>
          {outcomes.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              Outcomes are computed once a notice&apos;s deadline passes.
            </p>
          ) : (
            <ul className="space-y-2">
              {outcomes.map((o) => (
                <li key={o.id} className="rounded-md border p-2.5 text-sm">
                  <div className="font-medium">{o.notice.title}</div>
                  <p className="text-xs text-muted-foreground">{o.summary}</p>
                  <p className="mt-0.5 text-xs text-muted-foreground">
                    {o.complianceReportCount} report(s) ·{" "}
                    {o.verifiedHardshipCount} verified · {o.extensionsGranted}{" "}
                    extension(s)
                    {o.readinessAtDeadline !== null
                      ? ` · ${o.readinessAtDeadline}% ready at deadline`
                      : ""}
                  </p>
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
