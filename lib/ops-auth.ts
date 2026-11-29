import { NextResponse } from "next/server";
import type { GlobalRole, UnitRole, UnitType } from "@prisma/client";

import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { getUserMemberships } from "@/lib/units";

export interface OpsMembership {
  unitId: string;
  unitCode: string;
  unitName: string;
  unitType: UnitType;
  role: UnitRole;
  title: string | null;
}

/**
 * Session guard for the institution + operations APIs. Every one of those
 * routes requires a signed-in user; students are additionally pinned to their
 * OWN roll number (never one supplied by the client) and to a small allowlist
 * of self-service actions. Staff carry their unit memberships so department-scoped
 * actions (Accounts, Library, Hostel, Exam, Registrar, T&P, Proctor) stay protected.
 */
export interface OpsViewer {
  id: string;
  role: GlobalRole;
  name: string | null;
  email: string | null;
  isStudent: boolean;
  isOversight: boolean;
  /** The signed-in student's own roll number (null for staff / no profile). */
  rollNo: string | null;
  memberships: OpsMembership[];
  unitCodes: Set<string>;
}

export async function getOpsViewer(): Promise<OpsViewer | null> {
  const session = await auth().catch(() => null);
  if (!session?.user?.id) return null;

  const isStudent = session.user.role === "STUDENT";
  const isOversight =
    session.user.role === "SUPER_ADMIN" || session.user.role === "LEADERSHIP";
  let rollNo: string | null = null;
  let memberships: OpsMembership[] = [];

  if (isStudent) {
    const profile = await prisma.studentProfile
      .findUnique({ where: { userId: session.user.id }, select: { rollNo: true } })
      .catch(() => null);
    rollNo = profile?.rollNo ?? null;
  } else {
    const raw = await getUserMemberships(session.user.id).catch(() => []);
    memberships = raw.map((m) => ({
      unitId: m.unitId,
      unitCode: m.unitCode.toUpperCase(),
      unitName: m.unitName,
      unitType: m.unitType,
      role: m.role,
      title: m.title,
    }));
  }

  return {
    id: session.user.id,
    role: session.user.role,
    name: session.user.name ?? null,
    email: session.user.email ?? null,
    isStudent,
    isOversight,
    rollNo,
    memberships,
    unitCodes: new Set(memberships.map((m) => m.unitCode)),
  };
}

/**
 * Department-level RBAC helper:
 * - SUPER_ADMIN and LEADERSHIP always pass (smooth cross-unit administration).
 * - STAFF pass if they belong to any of `allowedCodes` OR match `allowedTypes`
 *   (and optionally hold HEAD/DEPUTY when `requireLead` is true).
 */
export function canOpsUnit(
  viewer: OpsViewer,
  opts: {
    codes?: string[];
    types?: UnitType[];
    requireLead?: boolean;
  }
): boolean {
  if (viewer.isStudent) return false;
  if (viewer.isOversight) return true;

  const codeSet = new Set((opts.codes ?? []).map((c) => c.toUpperCase()));
  const typeSet = new Set(opts.types ?? []);

  return viewer.memberships.some((m) => {
    if (opts.requireLead && m.role !== "HEAD" && m.role !== "DEPUTY") {
      return false;
    }
    if (codeSet.has(m.unitCode)) return true;
    if (typeSet.has(m.unitType)) return true;
    return false;
  });
}

export const unauthorized = () =>
  NextResponse.json({ error: "Unauthorized" }, { status: 401 });

export const forbidden = (message = "Forbidden") =>
  NextResponse.json({ error: message }, { status: 403 });
