import { cache } from "react";

import { prisma } from "@/lib/prisma";
import type { GlobalRole, UnitRole, UnitType } from "@prisma/client";

/**
 * Unit-membership helpers (spec §3).
 *
 * Memberships are *data*, never carried in the JWT, so they can't go stale:
 * every server-side decision re-reads them here. The lookup is wrapped in
 * React's per-request cache so the permission layer (Part 3) can consult it
 * repeatedly for the price of one query.
 */

export interface UserMembership {
  unitId: string;
  unitName: string;
  unitCode: string;
  unitType: UnitType;
  role: UnitRole;
  title: string | null;
}

/** All units the user belongs to (with the unit's display info). */
export const getUserMemberships = cache(async function getUserMemberships(
  userId: string
): Promise<UserMembership[]> {
  const rows = await prisma.membership.findMany({
    where: { userId },
    include: { unit: { select: { id: true, name: true, code: true, type: true } } },
    orderBy: { createdAt: "asc" },
  });
  return rows.map((m) => ({
    unitId: m.unit.id,
    unitName: m.unit.name,
    unitCode: m.unit.code,
    unitType: m.unit.type,
    role: m.role,
    title: m.title,
  }));
});

/**
 * Resolve which unit a STAFF user is acting for on a given notice:
 * the intersection of their membership units with the notice's targets.
 * An explicit `requestedUnitId` wins when it is part of that intersection
 * (covers the multi-membership case, e.g. branch staff + committee member).
 */
export async function resolveActingUnit(
  userId: string,
  noticeId: string,
  requestedUnitId?: string | null
): Promise<{ unitId: string; unitName: string } | null> {
  const [memberships, targets] = await Promise.all([
    prisma.membership.findMany({
      where: { userId },
      select: { unitId: true, unit: { select: { name: true } } },
    }),
    prisma.noticeTarget.findMany({
      where: { noticeId },
      select: { unitId: true },
    }),
  ]);
  const targetIds = new Set(targets.map((t) => t.unitId));
  const candidates = memberships.filter((m) => targetIds.has(m.unitId));
  if (candidates.length === 0) return null;

  if (requestedUnitId) {
    const hit = candidates.find((c) => c.unitId === requestedUnitId);
    return hit ? { unitId: hit.unitId, unitName: hit.unit.name } : null;
  }
  // Default to the single (or first) targeted unit the user belongs to.
  return { unitId: candidates[0].unitId, unitName: candidates[0].unit.name };
}

/** All of the user's membership units that a notice targets (for read receipts). */
export async function userTargetedUnits(
  userId: string,
  noticeId: string
): Promise<string[]> {
  const [memberships, targets] = await Promise.all([
    prisma.membership.findMany({ where: { userId }, select: { unitId: true } }),
    prisma.noticeTarget.findMany({
      where: { noticeId },
      select: { unitId: true },
    }),
  ]);
  const targetIds = new Set(targets.map((t) => t.unitId));
  return memberships.map((m) => m.unitId).filter((id) => targetIds.has(id));
}

// ---------------------------------------------------------------------------
// Escalation (spec §3 + §7): deterministic, no AI. An unanswered notice walks
// the Unit.parentId chain up until it finds LEADERSHIP; final fallback is the
// whole LEADERSHIP tier (Registrar / VC / Principal).
// ---------------------------------------------------------------------------

export interface EscalationTarget {
  /** Users to notify (deduped). */
  recipients: { id: string; name: string; email: string; role: GlobalRole }[];
  /** Human-readable description of the path walked, e.g. "CSE → SOE → Registrar". */
  pathDescription: string;
  /** Where the target was found: an ancestor unit's name, or the leadership tier. */
  foundVia: string;
}

export async function getEscalationTarget(
  unitId: string
): Promise<EscalationTarget | null> {
  const visited = new Set<string>();
  const pathNames: string[] = [];

  let currentId: string | null = unitId;
  while (currentId && !visited.has(currentId)) {
    visited.add(currentId);
    const unit: {
      id: string;
      name: string;
      parentId: string | null;
      memberships: {
        user: { id: string; name: string; email: string; role: GlobalRole };
      }[];
    } | null = await prisma.unit.findUnique({
      where: { id: currentId },
      select: {
        id: true,
        name: true,
        parentId: true,
        memberships: {
          select: {
            user: {
              select: { id: true, name: true, email: true, role: true },
            },
          },
        },
      },
    });
    if (!unit) break;
    pathNames.push(unit.name);

    // Look for LEADERSHIP members above the starting unit (skip the unit itself —
    // escalation goes *up* the accountability tree).
    if (unit.id !== unitId) {
      const leaders = unit.memberships
        .map((m) => m.user)
        .filter((u) => u.role === "LEADERSHIP");
      if (leaders.length > 0) {
        return {
          recipients: dedupe(leaders),
          pathDescription: pathNames.join(" → "),
          foundVia: unit.name,
        };
      }
    }
    currentId = unit.parentId;
  }

  // Fallback: the global leadership tier.
  const leadership = await prisma.user.findMany({
    where: { role: "LEADERSHIP" },
    select: { id: true, name: true, email: true, role: true },
  });
  if (leadership.length === 0) return null;
  return {
    recipients: dedupe(leadership),
    pathDescription: [...pathNames, "Leadership"].join(" → "),
    foundVia: "the leadership tier",
  };
}

function dedupe<T extends { id: string }>(users: T[]): T[] {
  const seen = new Set<string>();
  return users.filter((u) => (seen.has(u.id) ? false : (seen.add(u.id), true)));
}
