import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getOpsViewer, unauthorized, forbidden } from "@/lib/ops-auth";
import { ensureWorkspaceTables } from "@/lib/workspace-bootstrap";
import { executeAutopilot } from "@/lib/autopilot";

export const dynamic = "force-dynamic";

export async function GET() {
  const viewer = await getOpsViewer();
  if (!viewer) return unauthorized();
  if (viewer.isStudent) return forbidden();

  await ensureWorkspaceTables();
  const [rules, logs] = await Promise.all([
    prisma.autopilotRule.findMany({ orderBy: { createdAt: "asc" } }),
    prisma.autopilotLog.findMany({
      orderBy: { createdAt: "desc" },
      take: 20,
      include: { rule: { select: { code: true, name: true } } },
    }),
  ]);

  return NextResponse.json({
    rules: rules.map((r) => ({
      ...r,
      lastRunAt: r.lastRunAt?.toISOString() ?? null,
    })),
    logs: logs.map((l) => ({
      id: l.id,
      ruleCode: l.rule.code,
      ruleName: l.rule.name,
      triggeredBy: l.triggeredBy,
      itemsAffected: l.itemsAffected,
      summary: l.summary,
      createdAt: l.createdAt.toISOString(),
    })),
  });
}

export async function POST(req: Request) {
  const viewer = await getOpsViewer();
  if (!viewer) return unauthorized();
  if (viewer.isStudent) return forbidden();

  await ensureWorkspaceTables();
  const body = await req.json().catch(() => ({}));
  const action = String(body.action || "runAutopilot");
  const actorName = viewer.name || viewer.email || "University Staff";

  if (action === "toggleRule") {
    const id = String(body.id || "");
    const isEnabled = Boolean(body.isEnabled);
    const updated = await prisma.autopilotRule.update({
      where: { id },
      data: { isEnabled },
    });
    return NextResponse.json({ rule: updated });
  }

  if (action === "runAutopilot") {
    const ruleCode = body.ruleCode ? String(body.ruleCode) : null;
    const results = await executeAutopilot({
      ruleCode,
      triggeredBy: actorName,
    });
    return NextResponse.json({ results });
  }

  return NextResponse.json({ error: "Unknown action" }, { status: 400 });
}
