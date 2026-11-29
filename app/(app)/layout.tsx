import { redirect } from "next/navigation";

import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { getUserMemberships } from "@/lib/units";
import { can } from "@/lib/permissions";
import { ensureWorkspaceTables } from "@/lib/workspace-bootstrap";
import { TopNav } from "@/components/TopNav";
import { Sidebar } from "@/components/Sidebar";
import type { GlobalRole, NotificationItem } from "@/types";

export const dynamic = "force-dynamic";

function readinessLabel(status: string): string {
  if (status === "NOT_READY") return "Not Ready";
  if (status === "PREPARING") return "Preparing";
  return "Ready";
}

async function buildNotifications(
  userId: string,
  role: GlobalRole,
  unitIds: string[]
): Promise<NotificationItem[]> {
  const storedRows = await prisma.inAppNotification
    .findMany({
      where: { userId },
      orderBy: { createdAt: "desc" },
      take: 20,
    })
    .catch(() => []);

  const persisted: NotificationItem[] = storedRows.map((r) => ({
    id: r.id,
    kind: r.kind,
    title: r.title,
    message: r.body,
    href: r.href,
    unitCode: r.unitCode,
    isRead: r.isRead,
    createdAt: r.createdAt.toISOString(),
  }));

  let derived: NotificationItem[] = [];
  if (role === "SUPER_ADMIN" || role === "LEADERSHIP") {
    const acks = await prisma.noticeAcknowledgment.findMany({
      orderBy: { updatedAt: "desc" },
      take: 8,
      include: {
        unit: { select: { name: true } },
        notice: { select: { title: true } },
      },
    });
    derived = acks.map((a) => ({
      id: `ack-${a.id}`,
      kind: "readiness-updated",
      title: `${a.unit.name} · ${readinessLabel(a.readinessStatus)}`,
      message: `${a.unit.name} marked ${readinessLabel(
        a.readinessStatus
      )} for "${a.notice.title}"`,
      href:
        role === "SUPER_ADMIN" ? `/admin/notices/${a.noticeId}` : "/dashboard",
      createdAt: a.updatedAt.toISOString(),
    }));
  } else if (role === "STAFF" && unitIds.length > 0) {
    const targets = await prisma.noticeTarget.findMany({
      where: { unitId: { in: unitIds }, notice: { status: "ACTIVE" } },
      include: { notice: { select: { title: true, createdAt: true } } },
      orderBy: { notice: { createdAt: "desc" } },
      take: 8,
    });
    const seen = new Set<string>();
    derived = targets
      .filter((t) =>
        seen.has(t.noticeId) ? false : (seen.add(t.noticeId), true)
      )
      .map((t) => ({
        id: `nt-${t.noticeId}`,
        kind: "new-notice",
        title: `New notice: ${t.notice.title}`,
        message: `"${t.notice.title}" requires your unit's action`,
        href: `/notices/${t.noticeId}`,
        createdAt: t.notice.createdAt.toISOString(),
      }));
  }

  return [...persisted, ...derived]
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
    .slice(0, 25);
}

export default async function AppLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const session = await auth();
  if (!session?.user) redirect("/login");
  if (session.user.role === "STUDENT") redirect("/student");

  await ensureWorkspaceTables();
  const memberships = await getUserMemberships(session.user.id);
  const notifications = await buildNotifications(
    session.user.id,
    session.user.role,
    memberships.map((m) => m.unitId)
  );

  // Phases 4–10: capability-gated & unit-category-aware sidebar links
  const pUser = {
    id: session.user.id,
    role: session.user.role,
    name: session.user.name ?? null,
    memberships: memberships.map((m) => ({
      unitId: m.unitId,
      code: m.unitCode,
      role: m.role,
    })),
  };
  const sidebarExtras = {
    knowledge:
      session.user.role !== "SUPER_ADMIN" &&
      (can(pUser, "knowledge.manage") || can(pUser, "rule.promulgate")),
    iqac: can(pUser, "guardian.view_reports"),
    integrations:
      session.user.role !== "SUPER_ADMIN" && can(pUser, "integration.view_sync"),
    primaryUnitType: memberships[0]?.unitType ?? null,
    primaryUnitCode: memberships[0]?.unitCode ?? null,
  };

  return (
    <div suppressHydrationWarning className="flex min-h-screen flex-col">
      <TopNav
        user={{
          id: session.user.id,
          name: session.user.name ?? "User",
          email: session.user.email ?? "",
          role: session.user.role,
          memberships,
        }}
        initialNotifications={notifications}
        sidebarExtras={sidebarExtras}
      />
      <div suppressHydrationWarning className="flex flex-1">
        <aside className="hidden w-64 shrink-0 border-r p-4 md:block">
          <Sidebar role={session.user.role} extras={sidebarExtras} />
        </aside>
        <main suppressHydrationWarning className="min-w-0 flex-1 p-4 md:p-8">
          {children}
        </main>
      </div>
    </div>
  );
}
