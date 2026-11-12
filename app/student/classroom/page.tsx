import Link from "next/link";
import { redirect } from "next/navigation";
import { GraduationCap, BookOpen, Ticket } from "lucide-react";

import { auth } from "@/lib/auth";
import { roleHome } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { ThemeToggle } from "@/components/ThemeToggle";
import { ClassroomHub } from "@/components/ClassroomHub";

export const dynamic = "force-dynamic";

export default async function StudentClassroomPage({
  searchParams,
}: {
  searchParams?: { classId?: string };
}) {
  const session = await auth();
  if (!session?.user) redirect("/login?callbackUrl=/student/classroom");
  if (session.user.role !== "STUDENT") {
    redirect(
      `/dashboard/classroom${
        searchParams?.classId ? `?classId=${searchParams.classId}` : ""
      }`
    );
  }

  return (
    <div className="min-h-screen">
      <header className="border-b bg-background/95 backdrop-blur">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-4">
          <Link
            href="/student"
            className="flex items-center gap-2 text-lg font-bold tracking-tight"
          >
            <GraduationCap className="h-6 w-6 text-primary" />
            CampusSync
          </Link>
          <div className="flex items-center gap-2">
            <ThemeToggle />
            <Button asChild variant="outline" size="sm">
              <Link href="/student">Notice Board</Link>
            </Button>
            <Button asChild variant="outline" size="sm">
              <Link href="/student/requests">
                <Ticket className="mr-1.5 h-4 w-4" />
                My Requests
              </Link>
            </Button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-4 py-8">
        <ClassroomHub
          initialClassId={searchParams?.classId || null}
          isStudentPortal={true}
        />
      </main>
    </div>
  );
}
