import { redirect } from "next/navigation";
import { getPermissionUser } from "@/lib/permissions";
import { getEmployeeDailyGlance, getMyWork } from "@/lib/my-work";
import { MorningDeskClient } from "@/components/MorningDeskClient";
import { roleLabel } from "@/lib/utils";

export const dynamic = "force-dynamic";

export default async function MyWorkPage() {
  const user = await getPermissionUser();
  if (!user) redirect("/login");
  if (user.role === "STUDENT") redirect("/student");

  const [items, glance] = await Promise.all([
    getMyWork(user),
    getEmployeeDailyGlance(user),
  ]);

  const unitSummary =
    user.memberships.length > 0
      ? `${user.memberships.map((m) => `${m.code} (${m.role})`).join(" · ")}`
      : roleLabel(user.role);

  return (
    <MorningDeskClient
      employeeName={user.name || "Colleague"}
      unitSummary={unitSummary}
      initialItems={items}
      glance={glance}
    />
  );
}
