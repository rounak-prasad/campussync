import { redirect } from "next/navigation";
import { auth } from "@/lib/auth";
import { ClassroomHub } from "@/components/ClassroomHub";

export const dynamic = "force-dynamic";

export default async function DashboardClassroomPage({
  searchParams,
}: {
  searchParams?: { classId?: string };
}) {
  const session = await auth();
  if (!session?.user) redirect("/login?callbackUrl=/dashboard/classroom");
  if (session.user.role === "STUDENT") redirect("/student/classroom");

  return (
    <div className="mx-auto max-w-6xl">
      <ClassroomHub
        initialClassId={searchParams?.classId || null}
        isStudentPortal={false}
      />
    </div>
  );
}
