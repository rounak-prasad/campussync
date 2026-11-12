import { redirect } from "next/navigation";

import { auth } from "@/lib/auth";
import { DepartmentFormGenerator } from "@/components/DepartmentFormGenerator";

export const dynamic = "force-dynamic";

export default async function DepartmentFormsPage() {
  const session = await auth();
  if (!session?.user) redirect("/login");
  if (session.user.role === "STUDENT") redirect("/student");

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">
          Department Data Studio, Student Grouping &amp; Form Generator
        </h1>
        <p className="text-sm text-muted-foreground">
          Group and chart students by Semester, Section, Branch, Recta/Remedial
          status, or Custom Batches (Airtable-style), or generate official
          Examination Sitting Arrangements, Exam Schedules (FM - EX - 02), and
          Notice Letterhead PDFs — and attach them to CampusSync notices in one
          click.
        </p>
      </div>

      <DepartmentFormGenerator />
    </div>
  );
}
