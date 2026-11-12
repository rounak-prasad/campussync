import { NextResponse } from "next/server";
import { randomInt } from "crypto";
import bcrypt from "bcryptjs";
import { GlobalRole, UnitRole } from "@prisma/client";

import { can, getPermissionUser } from "@/lib/permissions";
import { prisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";

const ROLES = ["SUPER_ADMIN", "LEADERSHIP", "STAFF", "STUDENT"];
const UNIT_ROLES = ["HEAD", "DEPUTY", "STAFF", "MEMBER"];

// Part 3 §6: account creation, global roles and cross-unit membership edits
// are `member.manage_any`. (Per-unit membership ops live on /api/units/[id]/members.)
async function requireManageAny() {
  const user = await getPermissionUser();
  if (!user) {
    return {
      ok: false as const,
      res: NextResponse.json({ error: "Unauthorized" }, { status: 401 }),
    };
  }
  if (!can(user, "member.manage_any")) {
    return {
      ok: false as const,
      res: NextResponse.json(
        { error: "User management needs member.manage_any." },
        { status: 403 }
      ),
    };
  }
  return { ok: true as const };
}

function genTempPassword(): string {
  const upper = "ABCDEFGHJKLMNPQRSTUVWXYZ";
  const lower = "abcdefghijkmnpqrstuvwxyz";
  const digits = "23456789";
  const symbols = "!@#$%&*";
  const all = upper + lower + digits + symbols;
  const pick = (set: string) => set[randomInt(0, set.length)];

  const chars = [pick(upper), pick(lower), pick(digits), pick(symbols)];
  for (let i = 0; i < 6; i++) chars.push(pick(all));

  // Fisher–Yates shuffle
  for (let i = chars.length - 1; i > 0; i--) {
    const j = randomInt(0, i + 1);
    [chars[i], chars[j]] = [chars[j], chars[i]];
  }
  return chars.join("");
}

interface MembershipInput {
  unitId: string;
  role?: string;
  title?: string;
}

function sanitizeMemberships(raw: unknown): MembershipInput[] {
  if (!Array.isArray(raw)) return [];
  const seen = new Set<string>();
  const out: MembershipInput[] = [];
  for (const m of raw as MembershipInput[]) {
    if (!m || typeof m.unitId !== "string" || !m.unitId) continue;
    if (seen.has(m.unitId)) continue;
    seen.add(m.unitId);
    out.push({
      unitId: m.unitId,
      role: UNIT_ROLES.includes(m.role ?? "") ? m.role : "STAFF",
      title:
        typeof m.title === "string" && m.title.trim()
          ? m.title.trim().slice(0, 120)
          : undefined,
    });
  }
  return out.slice(0, 30);
}

interface StudentProfileInput {
  rollNo: string;
  branchUnitId: string;
  batchYear: number;
  currentSemester: number;
  section?: string | null;
  isHosteller?: boolean;
  homeState?: string | null;
}

function sanitizeProfile(raw: unknown): StudentProfileInput | null {
  if (!raw || typeof raw !== "object") return null;
  const p = raw as Record<string, unknown>;
  const rollNo = typeof p.rollNo === "string" ? p.rollNo.trim().slice(0, 40) : "";
  const branchUnitId = typeof p.branchUnitId === "string" ? p.branchUnitId : "";
  const batchYear = Number(p.batchYear);
  const currentSemester = Number(p.currentSemester);
  if (!rollNo || !branchUnitId) return null;
  if (!Number.isInteger(batchYear) || batchYear < 1950 || batchYear > 2100) return null;
  if (!Number.isInteger(currentSemester) || currentSemester < 1 || currentSemester > 10)
    return null;
  return {
    rollNo,
    branchUnitId,
    batchYear,
    currentSemester,
    section:
      typeof p.section === "string" && p.section.trim()
        ? p.section.trim().slice(0, 10)
        : null,
    isHosteller: Boolean(p.isHosteller),
    homeState:
      typeof p.homeState === "string" && p.homeState.trim()
        ? p.homeState.trim().slice(0, 60)
        : null,
  };
}

// GET /api/users — list all users with memberships + student profile
export async function GET() {
  const guard = await requireManageAny();
  if (!guard.ok) return guard.res;

  const users = await prisma.user.findMany({
    orderBy: { createdAt: "asc" },
    include: {
      memberships: {
        include: { unit: { select: { id: true, name: true, code: true } } },
      },
      studentProfile: {
        include: { branch: { select: { id: true, name: true, code: true } } },
      },
    },
  });

  return NextResponse.json(
    users.map((u) => ({
      id: u.id,
      name: u.name,
      email: u.email,
      role: u.role,
      memberships: u.memberships.map((m) => ({
        unitId: m.unit.id,
        unitName: m.unit.name,
        unitCode: m.unit.code,
        role: m.role,
        title: m.title,
      })),
      studentProfile: u.studentProfile
        ? {
            rollNo: u.studentProfile.rollNo,
            branchUnitId: u.studentProfile.branchUnitId,
            branchName: u.studentProfile.branch.name,
            batchYear: u.studentProfile.batchYear,
            currentSemester: u.studentProfile.currentSemester,
            section: u.studentProfile.section,
            isHosteller: u.studentProfile.isHosteller,
            homeState: u.studentProfile.homeState,
          }
        : null,
    }))
  );
}

// POST /api/users — create user (+ memberships / student profile) with a
// generated temporary password
export async function POST(req: Request) {
  const guard = await requireManageAny();
  if (!guard.ok) return guard.res;

  const body = await req.json();
  const { name, email, role } = body;

  if (!name || typeof name !== "string" || !name.trim()) {
    return NextResponse.json({ error: "Name is required" }, { status: 400 });
  }
  if (!email || typeof email !== "string" || !email.includes("@")) {
    return NextResponse.json(
      { error: "A valid email is required" },
      { status: 400 }
    );
  }
  if (!ROLES.includes(role)) {
    return NextResponse.json({ error: "Invalid role" }, { status: 400 });
  }

  const normalizedEmail = email.toLowerCase().trim();
  const existing = await prisma.user.findUnique({
    where: { email: normalizedEmail },
  });
  if (existing) {
    return NextResponse.json(
      { error: "A user with that email already exists" },
      { status: 409 }
    );
  }

  const memberships =
    role === "STUDENT" ? [] : sanitizeMemberships(body.memberships);
  const profile = role === "STUDENT" ? sanitizeProfile(body.studentProfile) : null;
  if (role === "STUDENT" && body.studentProfile && !profile) {
    return NextResponse.json(
      { error: "Invalid student profile (roll no, branch, batch year and semester 1–10 are required)" },
      { status: 400 }
    );
  }

  const tempPassword = genTempPassword();
  const hashed = await bcrypt.hash(tempPassword, 10);

  try {
    const user = await prisma.user.create({
      data: {
        name: name.trim(),
        email: normalizedEmail,
        password: hashed,
        mustChangePassword: true, // issued a temporary password
        role: role as GlobalRole,
        memberships: {
          create: memberships.map((m) => ({
            unitId: m.unitId,
            role: (m.role ?? "STAFF") as UnitRole,
            title: m.title ?? null,
          })),
        },
        ...(profile
          ? {
              studentProfile: {
                create: {
                  rollNo: profile.rollNo,
                  branchUnitId: profile.branchUnitId,
                  batchYear: profile.batchYear,
                  currentSemester: profile.currentSemester,
                  section: profile.section,
                  isHosteller: profile.isHosteller ?? false,
                  homeState: profile.homeState,
                },
              },
            }
          : {}),
      },
    });
    return NextResponse.json({ id: user.id, tempPassword }, { status: 201 });
  } catch {
    return NextResponse.json(
      { error: "Could not create user (duplicate roll number or invalid unit?)" },
      { status: 409 }
    );
  }
}

// PATCH /api/users — update role, replace memberships, upsert student profile
export async function PATCH(req: Request) {
  const guard = await requireManageAny();
  if (!guard.ok) return guard.res;

  const body = await req.json();
  const { id, role } = body;
  if (!id) {
    return NextResponse.json({ error: "id is required" }, { status: 400 });
  }
  if (role !== undefined && !ROLES.includes(role)) {
    return NextResponse.json({ error: "Invalid role" }, { status: 400 });
  }

  const user = await prisma.user.findUnique({ where: { id } });
  if (!user) {
    return NextResponse.json({ error: "User not found" }, { status: 404 });
  }
  const nextRole = (role ?? user.role) as GlobalRole;

  try {
    await prisma.$transaction(async (tx) => {
      if (role !== undefined) {
        await tx.user.update({ where: { id }, data: { role: nextRole } });
      }

      // Replace memberships when provided (and always clear them for students).
      if (body.memberships !== undefined || nextRole === "STUDENT") {
        const memberships =
          nextRole === "STUDENT" ? [] : sanitizeMemberships(body.memberships);
        await tx.membership.deleteMany({ where: { userId: id } });
        if (memberships.length > 0) {
          await tx.membership.createMany({
            data: memberships.map((m) => ({
              userId: id,
              unitId: m.unitId,
              role: (m.role ?? "STAFF") as UnitRole,
              title: m.title ?? null,
            })),
          });
        }
      }

      // Student profile: upsert when provided, remove when leaving STUDENT.
      if (nextRole !== "STUDENT") {
        await tx.studentProfile.deleteMany({ where: { userId: id } });
      } else if (body.studentProfile !== undefined) {
        const profile = sanitizeProfile(body.studentProfile);
        if (!profile) throw new Error("invalid-profile");
        await tx.studentProfile.upsert({
          where: { userId: id },
          update: {
            rollNo: profile.rollNo,
            branchUnitId: profile.branchUnitId,
            batchYear: profile.batchYear,
            currentSemester: profile.currentSemester,
            section: profile.section,
            isHosteller: profile.isHosteller ?? false,
            homeState: profile.homeState,
          },
          create: {
            userId: id,
            rollNo: profile.rollNo,
            branchUnitId: profile.branchUnitId,
            batchYear: profile.batchYear,
            currentSemester: profile.currentSemester,
            section: profile.section,
            isHosteller: profile.isHosteller ?? false,
            homeState: profile.homeState,
          },
        });
      }
    });
  } catch (e) {
    const msg =
      e instanceof Error && e.message === "invalid-profile"
        ? "Invalid student profile (roll no, branch, batch year and semester 1–10 are required)"
        : "Could not update user (duplicate roll number or invalid unit?)";
    return NextResponse.json({ error: msg }, { status: 409 });
  }

  return NextResponse.json({ ok: true });
}
