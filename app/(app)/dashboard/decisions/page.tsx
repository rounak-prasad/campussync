import { redirect } from "next/navigation";

import { prisma } from "@/lib/prisma";
import { can, getPermissionUser } from "@/lib/permissions";
import { DecisionsManager } from "@/components/DecisionsManager";

export const dynamic = "force-dynamic";

/**
 * Joint decisions — one unit puts a matter to other units, each records a
 * position, it is concluded with a resolution, and the resolution becomes
 * action items that the responsible units report back on.
 */
export default async function DecisionsPage({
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
  const raiseUnits = units.filter((u) => can(user, "decision.raise", { unit: { id: u.id } }));

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Joint Decisions</h1>
        <p className="text-sm text-muted-foreground">
          Put a matter to other units, record each unit&apos;s position, conclude
          it with a resolution, and track who did what afterwards.
        </p>
      </div>
      <DecisionsManager
        units={units}
        raiseUnits={raiseUnits}
        initialOpenId={searchParams?.open ?? null}
      />
    </div>
  );
}
