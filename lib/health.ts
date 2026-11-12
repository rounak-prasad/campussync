import { prisma } from "@/lib/prisma";
import type { Priority, NoticeStatus, ReadinessStatus } from "@/types";

// A unit is considered "unresponsive" when it has left more than
// `threshold` active notices unacknowledged.
export const UNRESPONSIVE_THRESHOLD = 3;

export interface UnresponsiveUnit {
  unitId: string;
  name: string;
  unacknowledgedCount: number;
  ignoredTitles: string[];
}

export async function getUnresponsiveUnits(
  threshold = UNRESPONSIVE_THRESHOLD
): Promise<UnresponsiveUnit[]> {
  const [units, activeNotices] = await Promise.all([
    prisma.unit.findMany({ select: { id: true, name: true } }),
    prisma.notice.findMany({
      where: { status: "ACTIVE" },
      select: {
        title: true,
        targets: { select: { unitId: true } },
        acknowledgments: { select: { unitId: true } },
      },
    }),
  ]);

  const tally = new Map<string, { count: number; titles: string[] }>();
  for (const n of activeNotices) {
    const acked = new Set(n.acknowledgments.map((a) => a.unitId));
    for (const t of n.targets) {
      if (!acked.has(t.unitId)) {
        const entry = tally.get(t.unitId) ?? { count: 0, titles: [] };
        entry.count += 1;
        if (entry.titles.length < 6) entry.titles.push(n.title);
        tally.set(t.unitId, entry);
      }
    }
  }

  const result: UnresponsiveUnit[] = [];
  for (const u of units) {
    const entry = tally.get(u.id);
    if (entry && entry.count > threshold) {
      result.push({
        unitId: u.id,
        name: u.name,
        unacknowledgedCount: entry.count,
        ignoredTitles: entry.titles,
      });
    }
  }
  result.sort((a, b) => b.unacknowledgedCount - a.unacknowledgedCount);
  return result;
}

export interface NoticeHealthRow {
  id: string;
  title: string;
  priority: Priority;
  status: NoticeStatus;
  isPublic: boolean;
  deadline: string | null;
  overdue: boolean;
  targetCount: number;
  readyCount: number;
  preparingCount: number;
  notReadyCount: number;
  unacknowledgedCount: number;
  period: { start: string; end: string } | null;
}

export interface NoticeHealthSummary {
  totals: {
    activeNotices: number;
    overdue: number;
    pendingAcknowledgments: number;
    unitsNotReady: number;
  };
  rows: NoticeHealthRow[];
}

export async function getNoticeHealth(): Promise<NoticeHealthSummary> {
  const notices = await prisma.notice.findMany({
    where: { status: "ACTIVE" },
    orderBy: [{ deadline: "asc" }, { createdAt: "desc" }],
    select: {
      id: true,
      title: true,
      priority: true,
      status: true,
      isPublic: true,
      deadline: true,
      targets: { select: { unitId: true } },
      acknowledgments: {
        select: { unitId: true, readinessStatus: true },
      },
      dateEntries: {
        where: { kind: "PERIOD" },
        orderBy: { startDate: "asc" },
        take: 1,
        select: { startDate: true, endDate: true },
      },
    },
  });

  const now = Date.now();
  let overdue = 0;
  let pendingAcknowledgments = 0;
  let unitsNotReady = 0;

  const rows: NoticeHealthRow[] = notices.map((n) => {
    const ackByUnit = new Map<string, ReadinessStatus>(
      n.acknowledgments.map((a) => [a.unitId, a.readinessStatus])
    );
    let ready = 0;
    let preparing = 0;
    let notReady = 0;
    let unacknowledged = 0;

    for (const t of n.targets) {
      const status = ackByUnit.get(t.unitId);
      if (!status) {
        unacknowledged += 1;
        notReady += 1;
      } else if (status === "READY") {
        ready += 1;
      } else if (status === "PREPARING") {
        preparing += 1;
      } else {
        notReady += 1;
      }
    }

    const isOverdue = !!n.deadline && n.deadline.getTime() < now;
    if (isOverdue) overdue += 1;
    pendingAcknowledgments += unacknowledged;
    unitsNotReady += notReady;

    const periodEntry = n.dateEntries[0];
    const period = periodEntry
      ? {
          start: periodEntry.startDate.toISOString(),
          end: (periodEntry.endDate ?? periodEntry.startDate).toISOString(),
        }
      : null;

    return {
      id: n.id,
      title: n.title,
      priority: n.priority,
      status: n.status,
      isPublic: n.isPublic,
      deadline: n.deadline ? n.deadline.toISOString() : null,
      overdue: isOverdue,
      targetCount: n.targets.length,
      readyCount: ready,
      preparingCount: preparing,
      notReadyCount: notReady,
      unacknowledgedCount: unacknowledged,
      period,
    };
  });

  return {
    totals: {
      activeNotices: notices.length,
      overdue,
      pendingAcknowledgments,
      unitsNotReady,
    },
    rows,
  };
}
