import { NextResponse } from "next/server";
import type { GlobalRole } from "@prisma/client";

import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

/**
 * Session guard for the institution + operations APIs. Every one of those
 * routes requires a signed-in user; students are additionally pinned to their
 * OWN roll number (never one supplied by the client) and to a small allowlist
 * of self-service actions.
 */
export interface OpsViewer {
  id: string;
  role: GlobalRole;
  name: string | null;
  email: string | null;
  isStudent: boolean;
  /** The signed-in student's own roll number (null for staff / no profile). */
  rollNo: string | null;
}

export async function getOpsViewer(): Promise<OpsViewer | null> {
  const session = await auth().catch(() => null);
  if (!session?.user?.id) return null;

  const isStudent = session.user.role === "STUDENT";
  let rollNo: string | null = null;
  if (isStudent) {
    const profile = await prisma.studentProfile
      .findUnique({ where: { userId: session.user.id }, select: { rollNo: true } })
      .catch(() => null);
    rollNo = profile?.rollNo ?? null;
  }

  return {
    id: session.user.id,
    role: session.user.role,
    name: session.user.name ?? null,
    email: session.user.email ?? null,
    isStudent,
    rollNo,
  };
}

export const unauthorized = () =>
  NextResponse.json({ error: "Unauthorized" }, { status: 401 });

export const forbidden = (message = "Forbidden") =>
  NextResponse.json({ error: message }, { status: 403 });
