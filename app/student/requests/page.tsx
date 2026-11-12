import Link from "next/link";
import { redirect } from "next/navigation";
import { ArrowRight, GraduationCap, Ticket } from "lucide-react";

import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { roleHome } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { ThemeToggle } from "@/components/ThemeToggle";
import { DeadlineCountdown } from "@/components/DeadlineCountdown";
import { RequestStatusBadge } from "@/components/RequestStatusBadge";
import { NewRequestForm } from "@/components/NewRequestForm";

export const dynamic = "force-dynamic";

// Student — "My Requests" (spec §7): ticketNo, type, status badge, SLA
// countdown, click-through to the PUBLIC timeline; New Request routes
// automatically from the catalog.
export default async function StudentRequestsPage() {
  const session = await auth();
  if (!session?.user) redirect("/login?callbackUrl=/student/requests");
  if (session.user.role !== "STUDENT") redirect(roleHome(session.user.role));

  const [requests, types] = await Promise.all([
    prisma.request.findMany({
      where: { requesterId: session.user.id },
      orderBy: { createdAt: "desc" },
      include: {
        type: { select: { name: true, category: true } },
        ownerUnit: { select: { name: true } },
      },
    }),
    prisma.requestType.findMany({
      where: { isActive: true, ownerUnit: { isActive: true } },
      orderBy: [{ category: "asc" }, { name: "asc" }],
      include: { ownerUnit: { select: { name: true } } },
    }),
  ]);

  const open = requests.filter(
    (r) => r.status !== "CLOSED" && r.status !== "REJECTED"
  );
  const closed = requests.filter(
    (r) => r.status === "CLOSED" || r.status === "REJECTED"
  );

  const row = (r: (typeof requests)[number]) => (
    <Link key={r.id} href={`/student/requests/${r.id}`} className="block">
      <Card className="transition-colors hover:bg-accent/50">
        <CardContent className="flex flex-wrap items-center justify-between gap-3 p-4">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-mono text-xs text-muted-foreground">
                {r.ticketNo}
              </span>
              <RequestStatusBadge status={r.status} />
              {r.isEscalated && (
                <span className="rounded-full bg-red-100 px-2 py-0.5 text-[10px] font-bold uppercase text-red-700 dark:bg-red-950 dark:text-red-300">
                  Escalated
                </span>
              )}
            </div>
            <div className="mt-1 font-semibold">{r.title}</div>
            <div className="text-xs text-muted-foreground">
              {r.type.name} · {r.ownerUnit.name}
            </div>
          </div>
          <div className="flex items-center gap-3 text-sm">
            {r.status !== "CLOSED" && r.status !== "REJECTED" && (
              <DeadlineCountdown deadline={r.slaDueAt.toISOString()} showIcon />
            )}
            <ArrowRight className="h-4 w-4 text-muted-foreground" />
          </div>
        </CardContent>
      </Card>
    </Link>
  );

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
          <div className="flex items-center gap-2">
            <ThemeToggle />
            <Button asChild variant="outline" size="sm">
              <Link href="/student">Notice board</Link>
            </Button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-4xl space-y-6 px-4 py-8">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="flex items-center gap-2 text-2xl font-bold tracking-tight">
              <Ticket className="h-6 w-6" />
              My Requests
            </h1>
            <p className="text-sm text-muted-foreground">
              Every request gets a ticket number, an owning unit, an SLA clock,
              and a tracker — like a courier shipment. Breaches escalate to
              leadership automatically.
            </p>
          </div>
          <NewRequestForm
            types={types.map((t) => ({
              id: t.id,
              code: t.code,
              name: t.name,
              category: t.category,
              ownerUnitName: t.ownerUnit.name,
              slaHours: t.slaHours,
              description: t.description,
              requiresAttachment: t.requiresAttachment,
              isConfidential: t.isConfidential,
            }))}
          />
        </div>

        {requests.length === 0 ? (
          <Card>
            <CardContent className="py-12 text-center text-sm text-muted-foreground">
              No requests yet. Need a certificate, a refund, a hostel fix or to
              raise a grievance? Click <span className="font-medium">New Request</span>.
            </CardContent>
          </Card>
        ) : (
          <>
            <section className="space-y-3">
              <h2 className="text-sm font-semibold uppercase tracking-wide text-muted-foreground">
                Open ({open.length})
              </h2>
              {open.length === 0 ? (
                <p className="text-sm text-muted-foreground">Nothing open.</p>
              ) : (
                <div className="space-y-3">{open.map(row)}</div>
              )}
            </section>
            {closed.length > 0 && (
              <section className="space-y-3">
                <h2 className="text-sm font-semibold uppercase tracking-wide text-muted-foreground">
                  Closed ({closed.length})
                </h2>
                <div className="space-y-3">{closed.map(row)}</div>
              </section>
            )}
          </>
        )}
      </main>
    </div>
  );
}
