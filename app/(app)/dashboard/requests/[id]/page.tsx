import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import {
  ArrowLeft,
  Building2,
  Clock,
  GraduationCap,
  Lock,
  Paperclip,
  User,
} from "lucide-react";

import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { getUserMemberships } from "@/lib/units";
import { can, type PermissionUser } from "@/lib/permissions";
import { eventVisibilityWhere, requestAccessWhere } from "@/lib/requests";
import { formatBytes, formatDateTime } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { DeadlineCountdown } from "@/components/DeadlineCountdown";
import { PriorityBadge } from "@/components/PriorityBadge";
import { RequestStatusBadge } from "@/components/RequestStatusBadge";
import { RequestTimeline } from "@/components/RequestTimeline";
import { RequestStaffActions } from "@/components/RequestStaffActions";

export const dynamic = "force-dynamic";

// Unit-queue detail (spec §7): the full timeline (incl. INTERNAL notes), the
// requester's cohort context, attachments, and the lifecycle actions — with
// the dependency graph surfacing prerequisite units as blocking hints.
export default async function StaffRequestDetailPage({
  params,
}: {
  params: { id: string };
}) {
  const session = await auth();
  if (!session?.user) redirect("/login");
  if (session.user.role === "STUDENT") redirect("/student/requests");

  const { role, id: userId } = session.user;
  const memberships = await getUserMemberships(userId);
  const unitIds = memberships.map((m) => m.unitId);

  // Hard access + confidentiality filter in the query itself (spec §5).
  const request = await prisma.request.findFirst({
    where: { AND: [{ id: params.id }, requestAccessWhere(role, userId, unitIds)] },
    include: {
      type: { select: { name: true, slaHours: true, isOfficialRecord: true } },
      ownerUnit: { select: { id: true, name: true, code: true } },
      requester: {
        select: {
          name: true,
          email: true,
          studentProfile: {
            select: {
              rollNo: true,
              currentSemester: true,
              section: true,
              branch: { select: { code: true } },
            },
          },
        },
      },
      assignee: { select: { name: true } },
      blockedBy: { select: { name: true } },
      events: {
        where: eventVisibilityWhere(role),
        orderBy: { createdAt: "asc" },
      },
      attachments: {
        select: { id: true, filename: true, size: true, uploadedByStudent: true },
        orderBy: { createdAt: "asc" },
      },
    },
  });
  if (!request) notFound();

  // Part 3: each action is its own capability, evaluated against this request.
  const pUser: PermissionUser = {
    id: userId,
    role,
    name: session.user.name ?? null,
    memberships: memberships.map((m) => ({
      unitId: m.unitId,
      code: m.unitCode,
      role: m.role,
    })),
  };
  const ctx = {
    request: {
      ownerUnitId: request.ownerUnitId,
      isConfidential: request.isConfidential,
    },
  };
  const canResolveBase = can(pUser, "request.resolve", ctx);
  const canRelease = can(pUser, "record.release", ctx);
  const caps = {
    process: can(pUser, "request.process", ctx),
    assign: can(pUser, "request.assign", ctx),
    resolve: canResolveBase && (!request.type.isOfficialRecord || canRelease),
    reject: can(pUser, "request.reject", ctx),
    reroute: can(pUser, "request.reroute", ctx),
    resolveNeedsRelease:
      canResolveBase && request.type.isOfficialRecord && !canRelease,
  };
  const canAct =
    caps.process || caps.assign || caps.resolve || caps.reject || caps.reroute;

  // Action support data: owning-unit members, blocking hints from the standing
  // dependency graph, and the unit list for reroute.
  const [members, prereqEdges, allUnits] = canAct
    ? await Promise.all([
        prisma.membership.findMany({
          where: { unitId: request.ownerUnitId },
          include: { user: { select: { id: true, name: true } } },
        }),
        prisma.unitDependency.findMany({
          where: { dependentId: request.ownerUnitId, type: "PREREQUISITE" },
          include: { prerequisite: { select: { id: true, name: true, code: true } } },
        }),
        prisma.unit.findMany({
          where: { isActive: true, id: { not: request.ownerUnitId } },
          orderBy: [{ type: "asc" }, { name: "asc" }],
          select: { id: true, name: true, code: true },
        }),
      ])
    : [[], [], []];

  const prereqIds = new Set(prereqEdges.map((e) => e.prerequisiteId));
  const blockUnits = [
    ...prereqEdges.map((e) => ({
      unitId: e.prerequisite.id,
      name: e.prerequisite.name,
      code: e.prerequisite.code,
      isPrerequisite: true,
      note: e.note,
    })),
    ...allUnits
      .filter((u) => !prereqIds.has(u.id))
      .map((u) => ({
        unitId: u.id,
        name: u.name,
        code: u.code,
        isPrerequisite: false,
        note: null as string | null,
      })),
  ];

  const profile = request.requester.studentProfile;
  const openStatus = request.status !== "CLOSED" && request.status !== "REJECTED";

  return (
    <div className="space-y-4">
      <Button asChild variant="ghost" size="sm" className="-ml-2">
        <Link href="/dashboard/requests">
          <ArrowLeft className="mr-2 h-4 w-4" />
          Back to queue
        </Link>
      </Button>

      <div className="grid gap-6 lg:grid-cols-[1fr_380px]">
        <div className="space-y-4">
          <Card>
            <CardHeader className="space-y-2">
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-mono text-sm text-muted-foreground">
                  {request.ticketNo}
                </span>
                <RequestStatusBadge status={request.status} />
                <PriorityBadge priority={request.priority} />
                {request.isConfidential && (
                  <span className="inline-flex items-center gap-1 rounded-full border border-amber-300 bg-amber-50 px-2 py-0.5 text-xs font-semibold text-amber-800 dark:border-amber-900 dark:bg-amber-950 dark:text-amber-300">
                    <Lock className="h-3 w-3" />
                    Confidential — committee only
                  </span>
                )}
                {request.isEscalated && (
                  <span className="rounded-full bg-red-100 px-2 py-0.5 text-[10px] font-bold uppercase text-red-700 dark:bg-red-950 dark:text-red-300">
                    SLA breached
                  </span>
                )}
              </div>
              <CardTitle className="text-2xl">{request.title}</CardTitle>
              <div className="flex flex-wrap items-center gap-x-5 gap-y-1 text-sm text-muted-foreground">
                <span className="inline-flex items-center gap-1">
                  <Building2 className="h-4 w-4" />
                  {request.type.name} · {request.ownerUnit.name}
                </span>
                <span className="inline-flex items-center gap-1">
                  <User className="h-4 w-4" />
                  {request.requester.name}
                </span>
                {profile && (
                  <span className="inline-flex items-center gap-1">
                    <GraduationCap className="h-4 w-4" />
                    {profile.branch.code} · Sem {profile.currentSemester}
                    {profile.section ? ` · Sec ${profile.section}` : ""} ·{" "}
                    {profile.rollNo}
                  </span>
                )}
                <span className="inline-flex items-center gap-1">
                  <Clock className="h-4 w-4" />
                  {openStatus ? (
                    <>
                      SLA:{" "}
                      <DeadlineCountdown deadline={request.slaDueAt.toISOString()} />
                      <span className="ml-1 text-xs">
                        (due {formatDateTime(request.slaDueAt)})
                      </span>
                    </>
                  ) : (
                    <>Closed {request.closedAt ? formatDateTime(request.closedAt) : ""}</>
                  )}
                </span>
              </div>
              {request.blockedBy && (
                <p className="text-sm font-medium text-amber-700 dark:text-amber-400">
                  ⛓ Currently blocked on {request.blockedBy.name} — the SLA clock
                  keeps running.
                </p>
              )}
              {request.assignee && (
                <p className="text-xs text-muted-foreground">
                  Assigned to {request.assignee.name}
                </p>
              )}
            </CardHeader>
            <CardContent className="space-y-4">
              <p className="whitespace-pre-wrap rounded-md border bg-muted/30 p-3 text-sm">
                {request.body}
              </p>
              {request.attachments.length > 0 && (
                <div className="space-y-1">
                  <div className="text-sm font-medium">Attachments</div>
                  <ul className="space-y-1">
                    {request.attachments.map((a) => (
                      <li key={a.id}>
                        <a
                          href={`/api/request-attachments/${a.id}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-2 text-sm text-blue-600 underline-offset-2 hover:underline dark:text-blue-400"
                        >
                          <Paperclip className="h-3.5 w-3.5" />
                          {a.filename}
                          <span className="text-xs text-muted-foreground">
                            ({formatBytes(a.size)}
                            {a.uploadedByStudent ? " · student" : " · unit"})
                          </span>
                        </a>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="text-base">
                Timeline (incl. internal notes)
              </CardTitle>
            </CardHeader>
            <CardContent>
              <RequestTimeline
                events={request.events.map((e) => ({
                  id: e.id,
                  type: e.type,
                  message: e.message,
                  actorName: e.actorName,
                  visibility: e.visibility,
                  createdAt: e.createdAt.toISOString(),
                }))}
              />
            </CardContent>
          </Card>
        </div>

        <div className="lg:sticky lg:top-20 lg:h-fit">
          <Card>
            <CardHeader>
              <CardTitle className="text-base">Actions</CardTitle>
            </CardHeader>
            <CardContent>
              {canAct ? (
                <RequestStaffActions
                  requestId={request.id}
                  status={request.status}
                  members={members.map((m) => ({
                    userId: m.user.id,
                    name: m.user.name,
                  }))}
                  blockUnits={blockUnits}
                  allUnits={allUnits.map((u) => ({
                    unitId: u.id,
                    name: u.name,
                    code: u.code,
                  }))}
                  caps={caps}
                />
              ) : (
                <p className="text-sm text-muted-foreground">
                  Read-only: only members of {request.ownerUnit.name} can act on
                  this request.
                </p>
              )}
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}
