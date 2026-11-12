import { prisma } from "@/lib/prisma";
import {
  RequestTypesManager,
  type RequestTypeRow,
} from "@/components/RequestTypesManager";

export const dynamic = "force-dynamic";

export default async function AdminRequestTypesPage() {
  const [types, units] = await Promise.all([
    prisma.requestType.findMany({
      orderBy: [{ category: "asc" }, { name: "asc" }],
      include: {
        ownerUnit: { select: { id: true, name: true, code: true } },
        _count: { select: { requests: true } },
      },
    }),
    prisma.unit.findMany({
      where: { isActive: true },
      orderBy: [{ type: "asc" }, { name: "asc" }],
      select: { id: true, name: true, code: true },
    }),
  ]);

  const rows: RequestTypeRow[] = types.map((t) => ({
    id: t.id,
    code: t.code,
    name: t.name,
    category: t.category,
    ownerUnitId: t.ownerUnitId,
    ownerUnitName: t.ownerUnit.name,
    ownerUnitCode: t.ownerUnit.code,
    slaHours: t.slaHours,
    description: t.description,
    requiresAttachment: t.requiresAttachment,
    isConfidential: t.isConfidential,
    isActive: t.isActive,
    requestCount: t._count.requests,
  }));

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Request Types</h1>
        <p className="text-sm text-muted-foreground">
          The student request catalog: each type names its owning unit and the
          SLA clock that starts the moment a ticket is raised.
        </p>
      </div>
      <RequestTypesManager initial={rows} units={units} />
    </div>
  );
}
