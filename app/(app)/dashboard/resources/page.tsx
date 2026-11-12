import { redirect } from "next/navigation";

import { prisma } from "@/lib/prisma";
import { can, getPermissionUser } from "@/lib/permissions";
import { ResourceDesk } from "@/components/ResourceDesk";

export const dynamic = "force-dynamic";

/**
 * Shared resource desk — units list what they can share (labs, halls, rooms,
 * equipment, vehicles); other units request a time slot; the owning unit
 * approves or declines. A slot is never approved twice.
 */
export default async function ResourcesPage({
  searchParams,
}: {
  searchParams?: { tab?: string };
}) {
  const user = await getPermissionUser();
  if (!user) redirect("/login");
  if (user.role === "STUDENT") redirect("/student");

  const units = await prisma.unit.findMany({
    where: { isActive: true },
    orderBy: [{ type: "asc" }, { name: "asc" }],
    select: { id: true, code: true, name: true },
  });

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Shared Resources</h1>
        <p className="text-sm text-muted-foreground">
          See what other units can share, request a time slot, and approve
          requests for your own unit&apos;s resources.
        </p>
      </div>
      <ResourceDesk
        bookUnits={units.filter((u) => can(user, "resource.book", { unit: { id: u.id } }))}
        manageUnits={units.filter((u) => can(user, "resource.manage", { unit: { id: u.id } }))}
        initialTab={searchParams?.tab ?? null}
      />
    </div>
  );
}
