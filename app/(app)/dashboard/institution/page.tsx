import { redirect } from "next/navigation";
import { auth } from "@/lib/auth";
import { InstitutionSetupHub } from "@/components/InstitutionSetupHub";

export const dynamic = "force-dynamic";

export default async function InstitutionSetupPage() {
  const session = await auth();
  if (!session?.user) redirect("/login");
  if (session.user.role === "STUDENT") redirect("/student");

  return <InstitutionSetupHub />;
}
