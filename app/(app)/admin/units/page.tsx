import { prisma } from "@/lib/prisma";
import { UnitManager, type UnitRow } from "@/components/UnitManager";

export const dynamic = "force-dynamic";

export default async function AdminUnitsPage() {
  const units = await prisma.unit.findMany({
    orderBy: [{ type: "asc" }, { name: "asc" }],
    include: {
      _count: { select: { memberships: true, branchStudents: true } },
      parent: { select: { name: true } },
      dependsOn: {
        include: {
          prerequisite: { select: { id: true, name: true, code: true } },
        },
      },
    },
  });

  const data: UnitRow[] = units.map((u) => ({
    id: u.id,
    name: u.name,
    code: u.code,
    type: u.type,
    parentId: u.parentId,
    parentName: u.parent?.name ?? null,
    description: u.description,
    location: u.location,
    phone: u.phone,
    email: u.email,
    isActive: u.isActive,
    memberCount: u._count.memberships,
    studentCount: u._count.branchStudents,
    dependsOn: u.dependsOn.map((d) => ({
      id: d.id,
      prerequisiteId: d.prerequisiteId,
      prerequisiteName: d.prerequisite.name,
      prerequisiteCode: d.prerequisite.code,
      type: d.type,
      note: d.note,
    })),
  }));

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Units</h1>
        <p className="text-sm text-muted-foreground">
          Academic branches, administrative offices, support services and
          statutory committees — plus the coordination graph connecting them.
        </p>
      </div>
      <UnitManager initial={data} />
    </div>
  );
}
