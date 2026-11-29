import { redirect } from "next/navigation";
import { auth } from "@/lib/auth";
import { DepartmentWorkrooms } from "@/components/DepartmentWorkrooms";

export const dynamic = "force-dynamic";

export default async function DepartmentChatPage({
  searchParams,
}: {
  searchParams?: { slug?: string; tab?: string };
}) {
  const session = await auth();
  if (!session?.user) redirect("/login");
  if (session.user.role === "STUDENT") redirect("/student");

  return (
    <DepartmentWorkrooms
      initialSlug={searchParams?.slug ?? null}
      initialTab={searchParams?.tab === "queue" ? "QUEUE" : "CHAT"}
    />
  );
}
