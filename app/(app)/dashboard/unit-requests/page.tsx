import { redirect } from "next/navigation";

import { prisma } from "@/lib/prisma";
import { can, getPermissionUser } from "@/lib/permissions";
import { UnitRequestsManager } from "@/components/UnitRequestsManager";

export const dynamic = "force-dynamic";

/**
 * Department-to-department requests — one unit formally asks another for
 * something, and both sides see where it stands until it is confirmed done.
 */
export default async function UnitRequestsPage({
  searchParams,
}: {
  searchParams?: { open?: string };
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
        <h1 className="text-2xl font-bold tracking-tight">Department Requests</h1>
        <p className="text-sm text-muted-foreground">
          Ask another unit for something and track it until it is done, or
          handle what other units have asked of yours.
        </p>
      </div>
      <UnitRequestsManager
        units={units}
        raiseUnits={units.filter((u) => can(user, "unitrequest.raise", { unit: { id: u.id } }))}
        seesAll={user.role === "LEADERSHIP" || user.role === "SUPER_ADMIN"}
        initialOpenId={searchParams?.open ?? null}
      />
    </div>
  );
}
