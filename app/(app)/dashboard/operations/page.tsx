import { redirect } from "next/navigation";
import { auth } from "@/lib/auth";
import { UniversityOperationsHub } from "@/components/UniversityOperationsHub";

export const dynamic = "force-dynamic";

export default async function UniversityOperationsPage() {
  const session = await auth();
  if (!session?.user) redirect("/login");
  if (session.user.role === "STUDENT") redirect("/student");

  return <UniversityOperationsHub />;
}
