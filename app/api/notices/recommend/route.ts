import { NextResponse } from "next/server";

import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { complianceReasonLabel } from "@/lib/compliance";
import { getUnresponsiveUnits } from "@/lib/health";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

interface AgentReco {
  title?: string;
  content?: string;
  priority?: string;
  rationale?: string;
  targetDepartments?: string[];
}

// POST /api/notices/recommend — admin: AI-recommended notices to publish.
// (The external agent's request/response contract is unchanged in this layer;
// units map onto its `departments` fields.)
export async function POST() {
  // Foundation layer is AI-free (spec: no AI until the guardian phase).
  if (process.env.ENABLE_AI !== "true") {
    return NextResponse.json({ disabled: true, suggestions: [] });
  }

  const session = await auth();
  if (!session?.user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  if (session.user.role !== "SUPER_ADMIN") {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const [units, voices, hardships, unresponsive, recent] =
    await Promise.all([
      prisma.unit.findMany({
        where: { isActive: true },
        orderBy: { name: "asc" },
        select: { id: true, name: true, description: true },
      }),
      prisma.unitVoice.findMany({
        orderBy: { createdAt: "desc" },
        take: 15,
        include: { unit: { select: { name: true } } },
      }),
      prisma.complianceReport.findMany({
        orderBy: { createdAt: "desc" },
        take: 20,
        include: { notice: { select: { title: true } } },
      }),
      getUnresponsiveUnits(),
      prisma.notice.findMany({
        where: { status: "ACTIVE" },
        orderBy: { createdAt: "desc" },
        take: 15,
        include: { targets: true, acknowledgments: true },
      }),
    ]);

  const recentNotices = recent.map((n) => {
    const ackByUnit = new Map(
      n.acknowledgments.map((a) => [a.unitId, a.readinessStatus])
    );
    let ready = 0;
    let notReady = 0;
    let unack = 0;
    for (const t of n.targets) {
      const st = ackByUnit.get(t.unitId);
      if (!st) {
        unack += 1;
        notReady += 1;
      } else if (st === "READY") ready += 1;
      else notReady += 1;
    }
    return {
      title: n.title,
      priority: n.priority,
      status: n.status,
      deadline: n.deadline ? n.deadline.toISOString().slice(0, 10) : null,
      ready,
      notReady,
      unacknowledged: unack,
    };
  });

  const payload = {
    today: new Date().toISOString().slice(0, 10),
    departments: units.map((u) => ({
      name: u.name,
      description: u.description,
    })),
    voices: voices.map((v) => ({
      department: v.unit.name,
      message: v.message,
    })),
    hardships: hardships.map((h) => ({
      noticeTitle: h.notice.title,
      reason: complianceReasonLabel(h.reason),
      note: h.note,
      verdict: h.verifierStatus,
      canComplyBy: h.canComplyBy
        ? h.canComplyBy.toISOString().slice(0, 10)
        : null,
    })),
    unresponsive: unresponsive.map((u) => ({
      name: u.name,
      unacknowledgedCount: u.unacknowledgedCount,
    })),
    recentNotices,
  };

  const url = process.env.AI_AGENT_URL;
  if (!url) {
    return NextResponse.json({ recommendations: [], agentAvailable: false });
  }

  let agentRecos: AgentReco[] = [];
  try {
    const res = await fetch(`${url}/recommend-notices`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(30000),
    });
    if (!res.ok) {
      return NextResponse.json({ recommendations: [], agentAvailable: false });
    }
    const data = await res.json();
    agentRecos = Array.isArray(data?.recommendations) ? data.recommendations : [];
  } catch {
    return NextResponse.json({ recommendations: [], agentAvailable: false });
  }

  // Map unit names → ids.
  const nameToId = new Map(units.map((u) => [u.name.toLowerCase(), u.id]));
  const idToName = new Map(units.map((u) => [u.id, u.name]));

  const recommendations = agentRecos.map((r) => {
    const ids: string[] = [];
    for (const n of r.targetDepartments ?? []) {
      const id = nameToId.get(String(n).toLowerCase());
      if (id && !ids.includes(id)) ids.push(id);
    }
    return {
      title: r.title ?? "",
      content: r.content ?? "",
      priority: r.priority ?? "NORMAL",
      rationale: r.rationale ?? "",
      unitIds: ids,
      unitNames: ids.map((id) => idToName.get(id) ?? ""),
    };
  });

  return NextResponse.json({ recommendations, agentAvailable: true });
}
