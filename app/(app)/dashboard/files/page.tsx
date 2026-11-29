import { redirect } from "next/navigation";
import { auth } from "@/lib/auth";
import { OfficialFileHub } from "@/components/OfficialFileHub";

export const dynamic = "force-dynamic";

export default async function OfficialFilesPage({
  searchParams,
}: {
  searchParams?: { open?: string };
}) {
  const session = await auth();
  if (!session?.user) redirect("/login");
  if (session.user.role === "STUDENT") redirect("/student");

  return <OfficialFileHub initialOpenId={searchParams?.open ?? null} />;
}
