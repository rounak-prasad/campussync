import { redirect } from "next/navigation";
import { auth } from "@/lib/auth";
import { EmployeeAutomationHub } from "@/components/EmployeeAutomationHub";

export const dynamic = "force-dynamic";

export default async function EmployeeAutomationPage() {
  const session = await auth();
  if (!session?.user) redirect("/login");
  if (session.user.role === "STUDENT") redirect("/student");

  return <EmployeeAutomationHub />;
}
