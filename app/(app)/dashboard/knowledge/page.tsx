import { redirect } from "next/navigation";
import { ShieldOff } from "lucide-react";

import { prisma } from "@/lib/prisma";
import { can, getPermissionUser } from "@/lib/permissions";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import {
  KnowledgeManager,
  type CalendarRow,
  type ChunkRow,
  type PublishedNoticeOpt,
} from "@/components/KnowledgeManager";

export const dynamic = "force-dynamic";

// Phase 4 §7 & Phase 5 §4: loading the guardian's memory (`knowledge.manage`)
// and managing rule promulgation (`rule.promulgate`).
export default async function KnowledgePage() {
  const user = await getPermissionUser();
  if (!user) redirect("/login");
  if (user.role === "STUDENT") redirect("/student");

  if (!can(user, "knowledge.manage") && !can(user, "rule.promulgate")) {
    return (
      <div className="mx-auto max-w-2xl py-10">
        <Alert>
          <ShieldOff className="h-4 w-4" />
          <AlertTitle>knowledge.manage or rule.promulgate required</AlertTitle>
          <AlertDescription>
            The rulebook, calendar, and promulgation lifecycle are managed by
            the platform admin, Registrar/Leadership, and IQAC committee
            members.
          </AlertDescription>
        </Alert>
      </div>
    );
  }

  const [chunks, calendar, branches, publishedNotices] = await Promise.all([
    prisma.knowledgeChunk.findMany({
      orderBy: [{ source: "asc" }, { createdAt: "desc" }],
      include: {
        cohortBindings: {
          select: { branchUnitId: true, semester: true, section: true },
        },
      },
    }),
    prisma.academicCalendarEntry.findMany({
      orderBy: { startDate: "asc" },
      take: 200,
    }),
    prisma.unit.findMany({
      where: { type: "ACADEMIC", isActive: true },
      orderBy: { name: "asc" },
      select: { id: true, code: true, name: true },
    }),
    prisma.notice.findMany({
      where: { status: { in: ["ACTIVE", "ARCHIVED"] } },
      orderBy: { createdAt: "desc" },
      take: 100,
      select: { id: true, title: true },
    }),
  ]);

  let embedded = new Set<string>();
  try {
    const rows = await prisma.$queryRawUnsafe<{ id: string }[]>(
      `SELECT id FROM "KnowledgeChunk" WHERE embedding IS NOT NULL`
    );
    embedded = new Set(rows.map((r) => r.id));
  } catch {
    /* pgvector unavailable — show filter-only */
  }

  const unitCodes = new Map(
    (
      await prisma.unit.findMany({
        where: {
          id: {
            in: calendar.map((e) => e.branchUnitId).filter(Boolean) as string[],
          },
        },
        select: { id: true, code: true },
      })
    ).map((u) => [u.id, u.code])
  );

  const chunkRows: ChunkRow[] = chunks.map((c) => ({
    id: c.id,
    source: c.source,
    title: c.title,
    content: c.content,
    sourceRef: c.sourceRef,
    isActive: c.isActive,
    isHardRule: c.isHardRule,
    hasEmbedding: embedded.has(c.id),
    lifecycle: c.lifecycle,
    bindsStudents: c.bindsStudents,
    requiredLeadDays: c.requiredLeadDays,
    effectiveFrom: c.effectiveFrom ? c.effectiveFrom.toISOString() : null,
    announcementNoticeId: c.announcementNoticeId,
    cohortBindings: c.cohortBindings,
  }));

  const calendarRows: CalendarRow[] = calendar.map((e) => ({
    id: e.id,
    kind: e.kind,
    title: e.title,
    branchCode: e.branchUnitId ? unitCodes.get(e.branchUnitId) ?? null : null,
    semester: e.semester,
    startDate: e.startDate.toISOString(),
    endDate: e.endDate.toISOString(),
  }));

  const noticeOpts: PublishedNoticeOpt[] = publishedNotices.map((n) => ({
    id: n.id,
    title: n.title,
  }));

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">
          Institutional Memory &amp; Rule Promulgation
        </h1>
        <p className="text-sm text-muted-foreground">
          Manage the rulebook and precedent index (retrieved with citations),
          the academic calendar (deterministic date checks), and Phase 5 rule
          promulgation so student-binding rules are announced with proper lead
          time before taking effect.
        </p>
      </div>
      <KnowledgeManager
        chunks={chunkRows}
        calendar={calendarRows}
        branches={branches}
        notices={noticeOpts}
        canPromulgate={can(user, "rule.promulgate")}
      />
    </div>
  );
}
