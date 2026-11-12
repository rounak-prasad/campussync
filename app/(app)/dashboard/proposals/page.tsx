import { redirect } from "next/navigation";
import { Scale, ShieldOff } from "lucide-react";

import { prisma } from "@/lib/prisma";
import { can, getPermissionUser } from "@/lib/permissions";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import {
  ProposalsManager,
  type ProposalListItem,
  type UnitItem,
} from "@/components/ProposalsManager";

export const dynamic = "force-dynamic";

/**
 * Phase 6 — Rule Deliberation & Accountable Adoption Page.
 * Any unit member (`proposal.create`) or Leadership can raise and view
 * proposals, deliberate across units, and adopt rules into Institutional Memory.
 */
export default async function ProposalsPage() {
  const user = await getPermissionUser();
  if (!user) redirect("/login");
  if (user.role === "STUDENT") redirect("/student");

  if (!can(user, "proposal.create")) {
    return (
      <div className="mx-auto max-w-2xl py-10">
        <Alert>
          <ShieldOff className="h-4 w-4" />
          <AlertTitle>Unit membership required</AlertTitle>
          <AlertDescription>
            Raising and deliberating on rule proposals requires membership in a
            campus unit or Leadership authority.
          </AlertDescription>
        </Alert>
      </div>
    );
  }

  const [proposals, units] = await Promise.all([
    prisma.ruleProposal.findMany({
      orderBy: [{ status: "asc" }, { updatedAt: "desc" }],
      include: {
        proposer: { select: { name: true } },
        originUnit: { select: { code: true, name: true } },
        _count: { select: { signals: true, comments: true, involvements: true } },
      },
    }),
    prisma.unit.findMany({
      where: { isActive: true },
      orderBy: [{ type: "asc" }, { name: "asc" }],
      select: { id: true, code: true, name: true, type: true },
    }),
  ]);

  const rows: ProposalListItem[] = proposals.map((p) => ({
    id: p.id,
    title: p.title,
    summary: p.summary,
    status: p.status,
    bindsStudents: p.bindsStudents,
    createdAt: p.createdAt.toISOString(),
    decidedAt: p.decidedAt ? p.decidedAt.toISOString() : null,
    proposerName: p.proposer.name,
    originUnit: p.originUnit,
    signalsCount: p._count.signals,
    commentsCount: p._count.comments,
    involvementsCount: p._count.involvements,
  }));

  const unitItems: UnitItem[] = units.map((u) => ({
    id: u.id,
    code: u.code,
    name: u.name,
    type: u.type,
  }));

  return (
    <div className="space-y-6">
      <div>
        <h1 className="flex items-center gap-2 text-2xl font-bold tracking-tight">
          <Scale className="h-6 w-6" />
          Rule Proposals &amp; Deliberation
        </h1>
        <p className="text-sm text-muted-foreground">
          Give every student-affecting rule a recorded birth: propose across
          units, gather advisory stances, review the Guardian &amp;
          Representative impact brief, and mint adopted rules into Institutional
          Memory for promulgation.
        </p>
      </div>

      <ProposalsManager
        proposals={rows}
        units={unitItems}
        myUnitIds={user.memberships.map((m) => m.unitId)}
      />
    </div>
  );
}
