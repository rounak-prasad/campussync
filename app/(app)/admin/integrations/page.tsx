import { redirect } from "next/navigation";
import { Cable, ShieldOff } from "lucide-react";

import { prisma } from "@/lib/prisma";
import { can, getPermissionUser } from "@/lib/permissions";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import {
  IntegrationsManager,
  type IntegrationSourceRow,
  type SourceKind,
} from "@/components/IntegrationsManager";

export const dynamic = "force-dynamic";

/**
 * Phase 7a — ERP / SIS Integration & Sync Observability Page.
 * Viewing sync health requires `integration.view_sync` (SUPER_ADMIN, LEADERSHIP);
 * configuring sources requires `integration.manage` (SUPER_ADMIN).
 */
export default async function AdminIntegrationsPage() {
  const user = await getPermissionUser();
  if (!user) redirect("/login");
  if (user.role === "STUDENT") redirect("/student");

  if (!can(user, "integration.view_sync")) {
    return (
      <div className="mx-auto max-w-2xl py-10">
        <Alert>
          <ShieldOff className="h-4 w-4" />
          <AlertTitle>integration.view_sync required</AlertTitle>
          <AlertDescription>
            ERP/SIS sync observability is visible to platform admins and
            Leadership.
          </AlertDescription>
        </Alert>
      </div>
    );
  }

  const [sources, studentCount, feeCount, attendanceCount, calendarCount] =
    await Promise.all([
      prisma.integrationSource.findMany({
        orderBy: { createdAt: "desc" },
        include: {
          syncRuns: {
            orderBy: { startedAt: "desc" },
            take: 1,
            select: {
              status: true,
              entityType: true,
              recordsIngested: true,
              finishedAt: true,
            },
          },
          _count: { select: { refs: true, syncRuns: true } },
        },
      }),
      prisma.studentProfile.count(),
      prisma.feeRecord.count(),
      prisma.attendanceSummary.count(),
      prisma.academicCalendarEntry.count(),
    ]);

  const rows: IntegrationSourceRow[] = sources.map((s) => ({
    id: s.id,
    name: s.name,
    kind: s.kind as SourceKind,
    isActive: s.isActive,
    status: s.status,
    lastSyncedAt: s.lastSyncedAt ? s.lastSyncedAt.toISOString() : null,
    createdAt: s.createdAt.toISOString(),
    config: (s.config ?? {}) as IntegrationSourceRow["config"],
    latestRun: s.syncRuns[0]
      ? {
          status: s.syncRuns[0].status,
          entityType: s.syncRuns[0].entityType,
          recordsIngested: s.syncRuns[0].recordsIngested,
          finishedAt: s.syncRuns[0].finishedAt
            ? s.syncRuns[0].finishedAt.toISOString()
            : null,
        }
      : null,
    refsCount: s._count.refs,
    runsCount: s._count.syncRuns,
  }));

  return (
    <div className="space-y-6">
      <div>
        <h1 className="flex items-center gap-2 text-2xl font-bold tracking-tight">
          <Cable className="h-6 w-6" />
          ERP &amp; SIS Integrations
        </h1>
        <p className="text-sm text-muted-foreground">
          Ingest student rosters, fee records, attendance summaries, and
          academic calendar windows from your campus ERP, Google Sheets, or CSV
          exports so the Guardian and Representative operate on live data.
        </p>
      </div>

      <IntegrationsManager
        sources={rows}
        stats={{
          students: studentCount,
          fees: feeCount,
          attendance: attendanceCount,
          calendar: calendarCount,
        }}
        canManage={can(user, "integration.manage")}
      />
    </div>
  );
}
