import { prisma } from "@/lib/prisma";
import { can, canConcludeDecision, type PermissionUser } from "@/lib/permissions";

/**
 * "My Work" — one list of everything that is waiting on this person, gathered
 * from every module. Nothing is stored: each item is derived from the live
 * records, so the list can never disagree with the pages it links to.
 */

export type WorkKind =
  | "NOTICE"
  | "STUDENT_REQUEST"
  | "UNIT_REQUEST"
  | "DECISION"
  | "DECISION_ACTION"
  | "BOOKING"
  | "PROPOSAL";

export interface WorkItem {
  id: string;
  kind: WorkKind;
  /** What the person is being asked to do, e.g. "Record your unit's position". */
  ask: string;
  title: string;
  /** Reference number and who is involved, e.g. "DEC-2026-0004 · raised by EXAM". */
  context: string;
  href: string;
  due: string | null;
  overdue: boolean;
  urgent: boolean;
}

export const WORK_KIND_LABEL: Record<WorkKind, string> = {
  NOTICE: "Notices to acknowledge",
  STUDENT_REQUEST: "Student requests",
  UNIT_REQUEST: "Department requests",
  DECISION: "Joint decisions",
  DECISION_ACTION: "Actions from decisions",
  BOOKING: "Resource bookings to approve",
  PROPOSAL: "Rule proposals",
};

export async function getMyWork(user: PermissionUser): Promise<WorkItem[]> {
  const now = new Date();
  const unitIds = user.memberships.map((m) => m.unitId);
  const codeOf = new Map(user.memberships.map((m) => [m.unitId, m.code]));
  const unitsWhere = (cap: Parameters<typeof can>[1]) =>
    unitIds.filter((id) => can(user, cap, { unit: { id } }));

  const processUnits = unitsWhere("request.process");
  const handleUnits = unitsWhere("unitrequest.handle");
  const respondUnits = unitsWhere("decision.respond");
  const actUnits = unitsWhere("decision.act");
  const approveUnits = unitsWhere("resource.approve");
  const deliberateUnits = unitsWhere("proposal.deliberate");
  const isLeadership = user.role === "LEADERSHIP";

  const [notices, studentRequests, unitRequests, openDecisions, actions, bookings, proposals] =
    await Promise.all([
      // 1. Active notices addressed to my unit that it has not acknowledged.
      unitIds.length
        ? prisma.notice.findMany({
            where: { status: "ACTIVE", targets: { some: { unitId: { in: unitIds } } } },
            select: {
              id: true,
              title: true,
              priority: true,
              deadline: true,
              targets: { where: { unitId: { in: unitIds } }, select: { unitId: true } },
              acknowledgments: { where: { unitId: { in: unitIds } }, select: { unitId: true } },
            },
          })
        : [],
      // 2. Student requests my unit owns that are unassigned or assigned to me.
      processUnits.length
        ? prisma.request.findMany({
            where: {
              ownerUnitId: { in: processUnits },
              status: { in: ["SUBMITTED", "IN_PROGRESS"] },
              OR: [{ assigneeId: null }, { assigneeId: user.id }],
            },
            select: {
              id: true,
              ticketNo: true,
              title: true,
              status: true,
              priority: true,
              isConfidential: true,
              slaDueAt: true,
              ownerUnitId: true,
              type: { select: { name: true } },
            },
          })
        : [],
      // 3. Department requests: my unit owes the work, or must confirm it.
      prisma.unitRequest.findMany({
        where: {
          OR: [
            { toUnitId: { in: handleUnits }, status: { in: ["OPEN", "IN_PROGRESS"] } },
            {
              status: "DONE",
              OR: [{ raisedById: user.id }, { fromUnitId: { in: unitIds } }],
            },
          ],
        },
        include: {
          fromUnit: { select: { code: true } },
          toUnit: { select: { code: true } },
        },
      }),
      // 4. Open joint decisions I may have a part in.
      prisma.decision.findMany({
        where: {
          status: "OPEN",
          ...(isLeadership
            ? {}
            : {
                OR: [
                  { units: { some: { unitId: { in: respondUnits } } } },
                  { originUnitId: { in: unitIds } },
                ],
              }),
        },
        include: {
          originUnit: { select: { code: true } },
          units: { include: { unit: { select: { code: true } } } },
        },
      }),
      // 5. Action items my unit owes on decided matters.
      actUnits.length
        ? prisma.decisionAction.findMany({
            where: { status: "OPEN", ownerUnitId: { in: actUnits }, decision: { status: "DECIDED" } },
            include: { decision: { select: { id: true, refNo: true, title: true } } },
          })
        : [],
      // 6. Booking requests for my unit's resources.
      approveUnits.length
        ? prisma.resourceBooking.findMany({
            where: {
              status: "PENDING",
              endAt: { gt: now },
              resource: { ownerUnitId: { in: approveUnits } },
            },
            include: {
              resource: { select: { name: true } },
              requestingUnit: { select: { code: true } },
            },
          })
        : [],
      // 7. Rule proposals waiting for my unit to weigh in.
      deliberateUnits.length
        ? prisma.ruleProposal.findMany({
            where: {
              status: { in: ["PROPOSED", "UNDER_DELIBERATION"] },
              involvements: { some: { unitId: { in: deliberateUnits }, acknowledgedAt: null } },
            },
            select: { id: true, title: true, originUnit: { select: { code: true } } },
          })
        : [],
    ]);

  const items: WorkItem[] = [];
  const past = (d: Date | null) => !!d && d.getTime() < now.getTime();
  const iso = (d: Date | null) => (d ? d.toISOString() : null);

  for (const n of notices) {
    const acked = new Set(n.acknowledgments.map((a) => a.unitId));
    for (const t of n.targets) {
      if (acked.has(t.unitId)) continue;
      items.push({
        id: `notice-${n.id}-${t.unitId}`,
        kind: "NOTICE",
        ask: "Acknowledge and set readiness",
        title: n.title,
        context: `For ${codeOf.get(t.unitId) ?? "your unit"}`,
        href: `/notices/${n.id}`,
        due: iso(n.deadline),
        overdue: past(n.deadline),
        urgent: n.priority === "URGENT" || n.priority === "HIGH",
      });
    }
  }

  for (const r of studentRequests) {
    items.push({
      id: `request-${r.id}`,
      kind: "STUDENT_REQUEST",
      ask: r.status === "SUBMITTED" ? "Pick up" : "Resolve",
      // A confidential ticket shows only its type, never its title.
      title: r.isConfidential ? `Confidential ${r.type.name}` : r.title,
      context: `${r.ticketNo} · ${codeOf.get(r.ownerUnitId) ?? ""}`,
      href: `/dashboard/requests/${r.id}`,
      due: iso(r.slaDueAt),
      overdue: past(r.slaDueAt),
      urgent: r.priority === "URGENT" || r.priority === "HIGH",
    });
  }

  for (const r of unitRequests) {
    const mine = r.status !== "DONE";
    items.push({
      id: `unitreq-${r.id}`,
      kind: "UNIT_REQUEST",
      ask: r.status === "OPEN" ? "Pick up" : r.status === "IN_PROGRESS" ? "Complete" : "Confirm it is done",
      title: r.title,
      context: mine ? `${r.refNo} · asked by ${r.fromUnit.code}` : `${r.refNo} · done by ${r.toUnit.code}`,
      href: `/dashboard/unit-requests?open=${r.id}`,
      due: mine ? iso(r.neededBy) : null,
      overdue: mine && past(r.neededBy),
      urgent: r.priority === "URGENT",
    });
  }

  for (const d of openDecisions) {
    const href = `/dashboard/decisions?open=${d.id}`;
    const base = { kind: "DECISION" as const, title: d.title, href, due: null, overdue: false, urgent: false };
    for (const u of d.units) {
      if (u.stance === "PENDING" && respondUnits.includes(u.unitId)) {
        items.push({
          ...base,
          id: `decision-pos-${d.id}-${u.unitId}`,
          ask: `Record ${u.unit.code}'s position`,
          context: `${d.refNo} · raised by ${d.originUnit.code}`,
        });
      }
    }
    const stances = d.units.map((u) => u.stance);
    const objected = stances.includes("OBJECT");
    if (isLeadership ? objected : canConcludeDecision(user, { originUnitId: d.originUnitId, stances })) {
      items.push({
        ...base,
        id: `decision-conclude-${d.id}`,
        ask: isLeadership ? "Settle: a unit objected" : "Conclude: all units have answered",
        context: `${d.refNo} · raised by ${d.originUnit.code}`,
        urgent: isLeadership,
      });
    }
  }

  for (const a of actions) {
    items.push({
      id: `action-${a.id}`,
      kind: "DECISION_ACTION",
      ask: "Report what was done",
      title: a.title,
      context: `${a.decision.refNo} · ${a.decision.title}`,
      href: `/dashboard/decisions?open=${a.decision.id}`,
      due: iso(a.dueDate),
      overdue: past(a.dueDate),
      urgent: false,
    });
  }

  for (const b of bookings) {
    items.push({
      id: `booking-${b.id}`,
      kind: "BOOKING",
      ask: "Approve or decline",
      title: `${b.resource.name} for ${b.requestingUnit.code}`,
      context: `${b.refNo} · ${b.purpose}`,
      href: "/dashboard/resources?tab=approve",
      due: iso(b.startAt), // decide before the slot begins
      overdue: past(b.startAt),
      urgent: false,
    });
  }

  for (const p of proposals) {
    items.push({
      id: `proposal-${p.id}`,
      kind: "PROPOSAL",
      ask: "Weigh in",
      title: p.title,
      context: p.originUnit ? `Proposed by ${p.originUnit.code}` : "Rule proposal",
      href: "/dashboard/proposals",
      due: null,
      overdue: false,
      urgent: false,
    });
  }

  // Overdue first, then urgent, then the nearest deadline; undated items last.
  const rank = (i: WorkItem) => (i.overdue ? 0 : i.urgent ? 1 : i.due ? 2 : 3);
  return items.sort(
    (a, b) =>
      rank(a) - rank(b) ||
      (a.due && b.due ? a.due.localeCompare(b.due) : 0) ||
      a.title.localeCompare(b.title)
  );
}
