import Link from "next/link";
import {
  AlertTriangle,
  Bell,
  CalendarRange,
  CalendarX,
  FileText,
  Megaphone,
  ShieldAlert,
} from "lucide-react";

import { prisma } from "@/lib/prisma";
import {
  getNoticeHealth,
  getUnresponsiveUnits,
  UNRESPONSIVE_THRESHOLD,
} from "@/lib/health";
import { complianceReasonLabel, verdictMeta } from "@/lib/compliance";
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
import { PriorityBadge } from "@/components/PriorityBadge";
import { DeadlineCountdown } from "@/components/DeadlineCountdown";
import { Markdown } from "@/components/Markdown";
import { ComplianceStatusControl } from "@/components/ComplianceStatusControl";
import { formatDateTime } from "@/lib/utils";

export const dynamic = "force-dynamic";

function periodLabel(period: { start: string; end: string } | null): string {
  if (!period) return "—";
  const fmt = (s: string) =>
    new Date(s).toLocaleDateString(undefined, {
      day: "2-digit",
      month: "short",
    });
  const start = fmt(period.start);
  const end = fmt(period.end);
  return start === end ? start : `${start} – ${end}`;
}

export default async function NoticeHealthPage() {
  const [health, unresponsive, voices, reports] = await Promise.all([
    getNoticeHealth(),
    getUnresponsiveUnits(),
    prisma.unitVoice.findMany({
      orderBy: { createdAt: "desc" },
      take: 30,
      include: { unit: { select: { name: true } } },
    }),
    prisma.complianceReport.findMany({
      orderBy: { createdAt: "desc" },
      take: 300,
      include: { notice: { select: { title: true } } },
    }),
  ]);

  // Group "can't comply" reports by notice, keeping each report + its verdict.
  interface ReportItem {
    id: string;
    reason: string;
    authorName: string | null;
    canComplyBy: Date | null;
    note: string | null;
    verifierStatus: string;
    verifierConfidence: number | null;
    verifierReasoning: string | null;
    verifierRecommendation: string | null;
    verifierEvidence: string | null;
    adminStatus: string;
  }
  interface ReportGroup {
    title: string;
    count: number;
    reasons: Record<string, number>;
    latestComplyBy: Date | null;
    items: ReportItem[];
  }
  const reportsByNotice = new Map<string, ReportGroup>();
  for (const r of reports) {
    const g =
      reportsByNotice.get(r.noticeId) ??
      ({
        title: r.notice.title,
        count: 0,
        reasons: {},
        latestComplyBy: null,
        items: [],
      } as ReportGroup);
    g.count += 1;
    g.reasons[r.reason] = (g.reasons[r.reason] ?? 0) + 1;
    if (r.canComplyBy && (!g.latestComplyBy || r.canComplyBy > g.latestComplyBy)) {
      g.latestComplyBy = r.canComplyBy;
    }
    if (g.items.length < 12) {
      g.items.push({
        id: r.id,
        reason: r.reason,
        authorName: r.authorName,
        canComplyBy: r.canComplyBy,
        note: r.note,
        verifierStatus: r.verifierStatus,
        verifierConfidence: r.verifierConfidence,
        verifierReasoning: r.verifierReasoning,
        verifierRecommendation: r.verifierRecommendation,
        verifierEvidence: r.verifierEvidence,
        adminStatus: r.adminStatus,
      });
    }
    reportsByNotice.set(r.noticeId, g);
  }
  const complianceCount = (id: string) => reportsByNotice.get(id)?.count ?? 0;

  const parseEvidence = (
    raw: string | null
  ): { title: string; url: string; snippet: string }[] => {
    if (!raw) return [];
    try {
      const arr = JSON.parse(raw);
      return Array.isArray(arr) ? arr : [];
    } catch {
      return [];
    }
  };

  const stats = [
    { label: "Active Notices", value: health.totals.activeNotices, icon: FileText, tone: "text-blue-600 dark:text-blue-400" },
    { label: "Overdue", value: health.totals.overdue, icon: AlertTriangle, tone: "text-red-600 dark:text-red-400" },
    { label: "Pending Acknowledgments", value: health.totals.pendingAcknowledgments, icon: Bell, tone: "text-amber-600 dark:text-amber-400" },
    { label: "Units Not Ready", value: health.totals.unitsNotReady, icon: ShieldAlert, tone: "text-orange-600 dark:text-orange-400" },
  ];

  return (
    <div className="space-y-6">
      <div>
        <div className="flex items-center gap-2">
          <CalendarRange className="h-6 w-6" />
          <h1 className="text-2xl font-bold tracking-tight">Notice Health</h1>
        </div>
        <p className="text-sm text-muted-foreground">
          Operational summary of every active notice — periods, deadlines,
          per-unit readiness, accountability and student feedback.
        </p>
      </div>

      {/* Stat tiles */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {stats.map((s) => {
          const Icon = s.icon;
          return (
            <Card key={s.label}>
              <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                <CardTitle className="text-sm font-medium text-muted-foreground">
                  {s.label}
                </CardTitle>
                <Icon className={`h-5 w-5 ${s.tone}`} />
              </CardHeader>
              <CardContent>
                <div className="text-3xl font-bold">{s.value}</div>
              </CardContent>
            </Card>
          );
        })}
      </div>

      {/* Accountability */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-lg">
            <ShieldAlert className="h-5 w-5 text-red-600" />
            Accountability — Unresponsive Units
          </CardTitle>
        </CardHeader>
        <CardContent>
          {unresponsive.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              All units are within the acceptable range (≤{" "}
              {UNRESPONSIVE_THRESHOLD} unacknowledged notices).
            </p>
          ) : (
            <ul className="space-y-2">
              {unresponsive.map((d) => (
                <li
                  key={d.unitId}
                  className="rounded-md border border-red-200 bg-red-50 p-3 text-sm dark:border-red-900 dark:bg-red-950"
                >
                  <div className="font-semibold text-red-700 dark:text-red-300">
                    {d.name} — {d.unacknowledgedCount} notices ignored
                  </div>
                  {d.ignoredTitles.length > 0 && (
                    <div className="mt-1 text-xs text-muted-foreground">
                      Includes: {d.ignoredTitles.join(", ")}
                    </div>
                  )}
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>

      {/* Per-notice health */}
      <Card>
        <CardHeader>
          <CardTitle className="text-lg">Per-Notice Readiness</CardTitle>
        </CardHeader>
        <CardContent className="p-0">
          {health.rows.length === 0 ? (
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
                  <TableHead>Period</TableHead>
                  <TableHead className="text-center">🟢 Ready</TableHead>
                  <TableHead className="text-center">🟡 Prep</TableHead>
                  <TableHead className="text-center">🔴 Not ready</TableHead>
                  <TableHead className="text-center">⬜ No ack</TableHead>
                  <TableHead className="text-center">⚠ Can&apos;t comply</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {health.rows.map((r) => (
                  <TableRow key={r.id}>
                    <TableCell className="font-medium">
                      <Link
                        href={`/admin/notices/${r.id}`}
                        className="hover:underline"
                      >
                        {r.title}
                      </Link>
                      {r.overdue && (
                        <span className="ml-2 rounded-full bg-red-100 px-2 py-0.5 text-[10px] font-bold uppercase text-red-700 dark:bg-red-950 dark:text-red-300">
                          Overdue
                        </span>
                      )}
                    </TableCell>
                    <TableCell>
                      <PriorityBadge priority={r.priority} />
                    </TableCell>
                    <TableCell>
                      <DeadlineCountdown deadline={r.deadline} />
                    </TableCell>
                    <TableCell className="whitespace-nowrap text-sm text-muted-foreground">
                      {periodLabel(r.period)}
                    </TableCell>
                    <TableCell className="text-center">{r.readyCount}</TableCell>
                    <TableCell className="text-center">
                      {r.preparingCount}
                    </TableCell>
                    <TableCell className="text-center">
                      {r.notReadyCount - r.unacknowledgedCount}
                    </TableCell>
                    <TableCell className="text-center">
                      {r.unacknowledgedCount}
                    </TableCell>
                    <TableCell className="text-center">
                      {complianceCount(r.id) > 0 ? (
                        <span className="font-semibold text-amber-700 dark:text-amber-400">
                          {complianceCount(r.id)}
                        </span>
                      ) : (
                        <span className="text-muted-foreground">0</span>
                      )}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>

      {/* Student hardship reports ("I can't comply") */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-lg">
            <CalendarX className="h-5 w-5 text-amber-600" />
            Student Hardship Reports
          </CardTitle>
        </CardHeader>
        <CardContent>
          {reportsByNotice.size === 0 ? (
            <p className="text-sm text-muted-foreground">
              No “can&apos;t comply” reports yet.
            </p>
          ) : (
            <ul className="space-y-3">
              {[...reportsByNotice.entries()]
                .sort((a, b) => b[1].count - a[1].count)
                .map(([noticeId, info]) => (
                  <li key={noticeId} className="rounded-md border p-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <Link
                        href={`/admin/notices/${noticeId}`}
                        className="font-medium hover:underline"
                      >
                        {info.title}
                      </Link>
                      <span className="rounded-full bg-amber-100 px-2 py-0.5 text-xs font-semibold text-amber-800 dark:bg-amber-950 dark:text-amber-300">
                        {info.count} can&apos;t comply
                      </span>
                    </div>
                    <div className="mt-1 text-xs text-muted-foreground">
                      {Object.entries(info.reasons)
                        .map(([reason, n]) => `${complianceReasonLabel(reason)} (${n})`)
                        .join(" · ")}
                    </div>
                    {info.latestComplyBy && (
                      <div className="mt-1 text-xs">
                        <span className="font-medium">
                          Latest date students can make it:{" "}
                        </span>
                        {formatDateTime(info.latestComplyBy)} — consider extending
                        the deadline to at least this date.
                      </div>
                    )}
                    <ul className="mt-3 space-y-2">
                      {info.items.map((it) => {
                        const meta = verdictMeta(it.verifierStatus);
                        const evidence = parseEvidence(it.verifierEvidence);
                        return (
                          <li
                            key={it.id}
                            className="rounded-md border bg-muted/30 p-2.5 text-xs"
                          >
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <span className="font-medium">
                                {complianceReasonLabel(it.reason)}
                                {it.canComplyBy
                                  ? ` · can make it by ${formatDateTime(it.canComplyBy)}`
                                  : ""}
                              </span>
                              <span
                                className={cn(
                                  "inline-flex items-center gap-1 rounded-full border px-2 py-0.5 font-semibold",
                                  meta.className
                                )}
                              >
                                {meta.label}
                                {typeof it.verifierConfidence === "number"
                                  ? ` · ${it.verifierConfidence}%`
                                  : ""}
                              </span>
                            </div>
                            {it.note && (
                              <div className="mt-1 text-muted-foreground">
                                “{it.note}” — {it.authorName || "Anonymous"}
                              </div>
                            )}
                            {it.verifierReasoning && (
                              <div className="mt-1">
                                <span className="font-medium">Verifier:</span>{" "}
                                {it.verifierReasoning}
                              </div>
                            )}
                            {it.verifierRecommendation && (
                              <div className="mt-0.5 text-muted-foreground">
                                → {it.verifierRecommendation}
                              </div>
                            )}
                            {evidence.length > 0 && (
                              <div className="mt-1 flex flex-wrap gap-x-3 gap-y-0.5">
                                {evidence.map((e, i) => (
                                  <a
                                    key={i}
                                    href={e.url}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="text-blue-600 underline underline-offset-2 hover:text-blue-700 dark:text-blue-400"
                                  >
                                    {e.title
                                      ? e.title.slice(0, 60)
                                      : e.url.slice(0, 40)}
                                  </a>
                                ))}
                              </div>
                            )}
                            <div className="mt-2">
                              <ComplianceStatusControl
                                reportId={it.id}
                                initialStatus={it.adminStatus}
                              />
                            </div>
                          </li>
                        );
                      })}
                    </ul>
                  </li>
                ))}
            </ul>
          )}
        </CardContent>
      </Card>

      {/* Student voices */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-lg">
            <Megaphone className="h-5 w-5" />
            Student Voices
          </CardTitle>
        </CardHeader>
        <CardContent>
          {voices.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              No student feedback submitted yet.
            </p>
          ) : (
            <ul className="space-y-3">
              {voices.map((v) => (
                <li key={v.id} className="rounded-md border p-3">
                  <div className="mb-1 flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
                    <span className="font-medium text-foreground">
                      {v.unit.name}
                    </span>
                    <span>
                      {v.authorName || "Anonymous"} · {formatDateTime(v.createdAt)}
                    </span>
                  </div>
                  <Markdown content={v.message} className="text-sm" />
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
