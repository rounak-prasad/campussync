import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import {
  ArrowLeft,
  Building2,
  Clock,
  GraduationCap,
  Lock,
  Paperclip,
} from "lucide-react";

import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { formatBytes, formatDateTime, roleHome } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { ThemeToggle } from "@/components/ThemeToggle";
import { DeadlineCountdown } from "@/components/DeadlineCountdown";
import { PriorityBadge } from "@/components/PriorityBadge";
import { RequestStatusBadge } from "@/components/RequestStatusBadge";
import { RequestTimeline } from "@/components/RequestTimeline";
import { RequestStudentActions } from "@/components/RequestStudentActions";

export const dynamic = "force-dynamic";

// The student's "shipment tracker" (spec §7): the PUBLIC timeline in order,
// the SLA countdown, and confirm/reopen when the unit says it's done.
export default async function StudentRequestTrackerPage({
  params,
}: {
  params: { id: string };
}) {
  const session = await auth();
  if (!session?.user) redirect(`/login?callbackUrl=/student/requests/${params.id}`);
  if (session.user.role !== "STUDENT") redirect(roleHome(session.user.role));

  // Hard access rule: a student sees only their own request (spec §5).
  const request = await prisma.request.findFirst({
    where: { id: params.id, requesterId: session.user.id },
    include: {
      type: { select: { name: true, slaHours: true } },
      ownerUnit: { select: { name: true, location: true } },
      events: {
        where: { visibility: "PUBLIC" },
        orderBy: { createdAt: "asc" },
      },
      attachments: {
        select: { id: true, filename: true, size: true, uploadedByStudent: true },
        orderBy: { createdAt: "asc" },
      },
    },
  });
  if (!request) notFound();

  const openStatus =
    request.status !== "CLOSED" && request.status !== "REJECTED";

  return (
    <div className="min-h-screen">
      <header className="border-b bg-background/95 backdrop-blur">
        <div className="mx-auto flex max-w-4xl items-center justify-between px-4 py-4">
          <Link
            href="/student"
            className="flex items-center gap-2 text-lg font-bold tracking-tight"
          >
            <GraduationCap className="h-6 w-6 text-primary" />
            CampusSync
          </Link>
          <ThemeToggle />
        </div>
      </header>

      <main className="mx-auto max-w-4xl space-y-4 px-4 py-8">
        <Button asChild variant="ghost" size="sm" className="-ml-2">
          <Link href="/student/requests">
            <ArrowLeft className="mr-2 h-4 w-4" />
            My requests
          </Link>
        </Button>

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
                  Confidential
                </span>
              )}
              {request.isEscalated && (
                <span className="rounded-full bg-red-100 px-2 py-0.5 text-[10px] font-bold uppercase text-red-700 dark:bg-red-950 dark:text-red-300">
                  Escalated to leadership
                </span>
              )}
            </div>
            <CardTitle className="text-2xl">{request.title}</CardTitle>
            <div className="flex flex-wrap items-center gap-x-5 gap-y-1 text-sm text-muted-foreground">
              <span className="inline-flex items-center gap-1">
                <Building2 className="h-4 w-4" />
                {request.type.name} · {request.ownerUnit.name}
                {request.ownerUnit.location ? ` (${request.ownerUnit.location})` : ""}
              </span>
              <span className="inline-flex items-center gap-1">
                <Clock className="h-4 w-4" />
                {openStatus ? (
                  <>
                    SLA:{" "}
                    <DeadlineCountdown
                      deadline={request.slaDueAt.toISOString()}
                    />{" "}
                    <span className="text-xs">
                      (due {formatDateTime(request.slaDueAt)})
                    </span>
                  </>
                ) : (
                  <>Opened {formatDateTime(request.openedAt)}</>
                )}
              </span>
            </div>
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
                          {a.uploadedByStudent ? "" : " · from the unit"})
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
            <CardTitle className="text-base">Tracker</CardTitle>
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

        <Card>
          <CardHeader>
            <CardTitle className="text-base">Reply / act</CardTitle>
          </CardHeader>
          <CardContent>
            <RequestStudentActions
              requestId={request.id}
              status={request.status}
            />
          </CardContent>
        </Card>
      </main>
    </div>
  );
}
