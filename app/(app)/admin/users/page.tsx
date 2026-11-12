import { prisma } from "@/lib/prisma";
import { UserManager } from "@/components/UserManager";

export const dynamic = "force-dynamic";

export default async function AdminUsersPage() {
  const [users, units] = await Promise.all([
    prisma.user.findMany({
      orderBy: { createdAt: "asc" },
      include: {
        memberships: {
          include: { unit: { select: { id: true, name: true, code: true } } },
        },
        studentProfile: {
          include: { branch: { select: { name: true } } },
        },
      },
    }),
    prisma.unit.findMany({
      where: { isActive: true },
      orderBy: [{ type: "asc" }, { name: "asc" }],
      select: { id: true, name: true, code: true, type: true },
    }),
  ]);

  const userRows = users.map((u) => ({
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
  }));

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Users</h1>
        <p className="text-sm text-muted-foreground">
          Create accounts, assign global roles, manage unit memberships and
          student profiles.
        </p>
      </div>
      <UserManager initial={userRows} units={units} />
    </div>
  );
}
