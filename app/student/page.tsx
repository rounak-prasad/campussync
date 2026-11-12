import Link from "next/link";
import { GraduationCap, BookOpen } from "lucide-react";

import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { ensureMasterTablesExist } from "@/lib/institution-registry";
import { Button } from "@/components/ui/button";
import { ThemeToggle } from "@/components/ThemeToggle";
import {
  StudentPortal,
  type ActiveNotice,
  type ViewerCohort,
  type StudentFeeItem,
  type StudentAttendanceItem,
} from "@/components/StudentPortal";
import type { StudentUnitCard } from "@/components/UnitReadinessBoard";

export const dynamic = "force-dynamic";

export default async function StudentPage() {
  await ensureMasterTablesExist();
  const session = await auth().catch(() => null);

  const [units, activeNotices, branches] = await Promise.all([
    prisma.unit.findMany({
      where: { isActive: true },
      orderBy: [{ type: "asc" }, { name: "asc" }],
      include: {
        noticeTargets: {
          where: { notice: { isPublic: true, status: "ACTIVE" } },
          include: { notice: { select: { id: true, title: true } } },
        },
        acknowledgments: true,
      },
    }),
    prisma.notice.findMany({
      where: { isPublic: true, status: "ACTIVE" },
      orderBy: { createdAt: "desc" },
      include: {
        targets: { include: { unit: { select: { id: true, name: true } } } },
        cohortTargets: {
          include: { branch: { select: { code: true } } },
        },
        attachments: {
          select: { id: true, filename: true, mimeType: true, size: true },
          orderBy: { createdAt: "asc" },
        },
        revisions: {
          orderBy: { createdAt: "desc" },
          take: 1,
          select: { note: true },
        },
      },
    }),
    prisma.unit.findMany({
      where: { type: "ACADEMIC", isActive: true },
      orderBy: { name: "asc" },
      select: { id: true, name: true, code: true },
    }),
  ]);

  // Signed-in students get the cohort filter pre-set from their profile +
  // their synced ERP operational records (Phase 7a: FeeRecord & AttendanceSummary).
  let viewerCohort: ViewerCohort | null = null;
  let studentFees: StudentFeeItem[] = [];
  let studentAttendance: StudentAttendanceItem[] = [];
  const isSignedInStudent = session?.user?.role === "STUDENT";

  if (isSignedInStudent && session?.user?.id) {
    const [profile, fees, attendance] = await Promise.all([
      prisma.studentProfile.findUnique({
        where: { userId: session.user.id },
        select: { branchUnitId: true, currentSemester: true, section: true },
      }),
      prisma.feeRecord.findMany({
        where: { studentId: session.user.id },
        orderBy: { syncedAt: "desc" },
        take: 10,
      }),
      prisma.attendanceSummary.findMany({
        where: { studentId: session.user.id },
        orderBy: { syncedAt: "desc" },
        take: 10,
      }),
    ]);
    if (profile) {
      viewerCohort = {
        branchUnitId: profile.branchUnitId,
        semester: profile.currentSemester,
        section: profile.section,
      };
    }
    studentFees = fees.map((f) => ({
      id: f.id,
      term: f.term,
      amountDue: f.amountDue,
      amountPaid: f.amountPaid,
      dueDate: f.dueDate ? f.dueDate.toISOString() : null,
      status: f.status,
      syncedAt: f.syncedAt.toISOString(),
    }));
    studentAttendance = attendance.map((a) => ({
      id: a.id,
      term: a.term,
      percentage: a.percentage,
      syncedAt: a.syncedAt.toISOString(),
    }));
  }

  const cards: StudentUnitCard[] = units.map((u) => ({
    unitId: u.id,
    name: u.name,
    code: u.code,
    type: u.type,
    location: u.location,
    phone: u.phone,
    notices: u.noticeTargets.map((t) => {
      const ack = u.acknowledgments.find((a) => a.noticeId === t.noticeId);
      return {
        noticeId: t.notice.id,
        noticeTitle: t.notice.title,
        readinessStatus: ack?.readinessStatus ?? "NOT_READY",
        readinessNote: ack?.readinessNote ?? null,
      };
    }),
  }));

  const notices: ActiveNotice[] = activeNotices.map((n) => ({
    id: n.id,
    title: n.title,
    content: n.content,
    priority: n.priority,
    deadline: n.deadline ? n.deadline.toISOString() : null,
    units: n.targets.map((t) => ({ id: t.unit.id, name: t.unit.name })),
    cohorts: n.cohortTargets.map((c) => ({
      branchUnitId: c.branchUnitId,
      branchCode: c.branch?.code ?? null,
      semester: c.semester,
      section: c.section,
      batchYear: c.batchYear,
    })),
    attachments: n.attachments,
    audienceTags: n.audienceTags,
    latestUpdate: n.revisions[0]?.note ?? null,
  }));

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
            <Button
              asChild
              size="sm"
              className="bg-indigo-600 text-white hover:bg-indigo-700"
            >
              <Link href="/student/classroom">
                <BookOpen className="mr-1.5 h-4 w-4" />
                My Classrooms
              </Link>
            </Button>
            <Button asChild variant="secondary" size="sm">
              <Link href="/student/requests">My Requests</Link>
            </Button>
            {isSignedInStudent && (
              <Button asChild variant="ghost" size="sm">
                <Link href="/account/password">Change password</Link>
              </Button>
            )}
            <Button asChild variant="outline" size="sm">
              <Link href="/login">
                {isSignedInStudent ? "Switch account" : "Sign in"}
              </Link>
            </Button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl space-y-8 px-4 py-8">
        <div className="rounded-xl border bg-gradient-to-br from-primary/5 to-transparent p-6 sm:p-8">
          <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">
            Notices for your cohort. Classrooms for your courses. Readiness before your visit.
          </h1>
          <p className="mt-2 max-w-2xl text-muted-foreground">
            Pick your branch, semester and section to see exactly what concerns
            you — access lecture materials and turn in assignments in{" "}
            <Link
              href="/student/classroom"
              className="font-semibold text-indigo-600 underline-offset-2 hover:underline dark:text-indigo-400"
            >
              CampusSync Classroom →
            </Link>{" "}
            and check which offices, services and committees are ready before making the trip.
          </p>
          <p className="mt-3 text-sm">
            Need something from the college — a certificate, a refund, a hostel
            fix, a grievance?{" "}
            <Link
              href="/student/requests"
              className="font-medium text-primary underline-offset-2 hover:underline"
            >
              Raise a tracked request →
            </Link>{" "}
            <span className="text-muted-foreground">
              Every ticket gets an owner, an SLA clock and an escalation path.
            </span>
          </p>
        </div>

        <StudentPortal
          notices={notices}
          cards={cards}
          branches={branches}
          viewerCohort={viewerCohort}
          isSignedInStudent={isSignedInStudent}
          studentFees={studentFees}
          studentAttendance={studentAttendance}
        />
      </main>
    </div>
  );
}
