import { NextResponse } from "next/server";

import { prisma } from "@/lib/prisma";
import { publishNotice } from "@/lib/publish";
import { getNoticeHealth, getUnresponsiveUnits } from "@/lib/health";
import { sendDigestEmail } from "@/lib/mailer";
import { runFreshnessSweep, type FreshnessSweepResult } from "@/lib/guardian/freshness";
import { runRuleSweep, type RuleSweepResult } from "@/lib/guardian/promulgation";
import { runSync } from "@/lib/integration/sync";
import { ENTITY_TYPES, type EntityType } from "@/lib/integration/adapters";
import { runSlaSweep, type SlaSweepResult } from "@/lib/requests";
import { executeAutopilot, type AutopilotRunSummary } from "@/lib/autopilot";
import { secretsMatch } from "@/lib/crypto-utils";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

// Cron tasks:
//   task=publish (default) → publish SCHEDULED notices whose publishAt has passed
//   task=digest            → email the weekly ops digest to PRINCIPAL_EMAIL
//   task=freshness         → Phase 5 §3: notice-expiry + hardship-retirement sweep
//   task=rules             → Phase 5 §4: advance PROMULGATED rules ANNOUNCED→EFFECTIVE
//   task=sync              → Phase 7 §2: pull active REST/Google-Sheet sources
//   task=sla               → Part 2 §4: SLA breach escalation + auto-close sweep
//   task=all               → all of the above
async function runCron(secret: string | null, task: string | null) {
  const expected = process.env.CRON_SECRET || process.env.AGENT_SECRET;
  if (!expected || !secret || !secretsMatch(secret, expected)) {
    return { status: 401, body: { error: "Unauthorized" } as const };
  }

  const t = task || "publish";
  const result: {
    ok: true;
    published?: number;
    digest?: string;
    freshness?: FreshnessSweepResult;
    rules?: RuleSweepResult;
    sla?: SlaSweepResult;
    autopilot?: AutopilotRunSummary[];
    sync?: { sourceId: string; entityType: string; status: string; recordsIngested: number }[];
  } = { ok: true };

  if (t === "autopilot" || t === "all") {
    result.autopilot = await executeAutopilot({ triggeredBy: "Cron Scheduler" });
  }

  if (t === "freshness" || t === "all") {
    result.freshness = await runFreshnessSweep();
  }

  if (t === "rules" || t === "all") {
    result.rules = await runRuleSweep();
  }

  if (t === "sla" || t === "all") {
    result.sla = await runSlaSweep();
  }

  if (t === "sync" || t === "all") {
    const sources = await prisma.integrationSource.findMany({
      where: { isActive: true, kind: { in: ["REST_PULL", "GOOGLE_SHEET"] } },
      select: { id: true, config: true },
    });
    const runs: NonNullable<typeof result.sync> = [];
    for (const s of sources) {
      const entities = (s.config as { syncEntities?: string[] })?.syncEntities ?? [];
      for (const e of entities) {
        if (!ENTITY_TYPES.includes(e as EntityType)) continue;
        const r = await runSync(s.id, e as EntityType, {});
        runs.push({ sourceId: s.id, entityType: e, status: r.status, recordsIngested: r.recordsIngested });
      }
    }
    result.sync = runs;
  }

  if (t === "publish" || t === "all") {
    const due = await prisma.notice.findMany({
      where: { status: "SCHEDULED", publishAt: { lte: new Date() } },
      select: { id: true },
    });
    let published = 0;
    for (const n of due) {
      if (await publishNotice(n.id, "Scheduler")) published += 1;
    }
    result.published = published;
  }

  if (t === "digest" || t === "all") {
    const [health, unresponsive, openHardships] = await Promise.all([
      getNoticeHealth(),
      getUnresponsiveUnits(),
      prisma.complianceReport.count({
        where: {
          adminStatus: "OPEN",
          verifierStatus: { in: ["VERIFIED", "PLAUSIBLE"] },
        },
      }),
    ]);
    await sendDigestEmail(process.env.PRINCIPAL_EMAIL, {
      activeNotices: health.totals.activeNotices,
      overdue: health.totals.overdue,
      pendingAcknowledgments: health.totals.pendingAcknowledgments,
      unitsNotReady: health.totals.unitsNotReady,
      openHardships,
      unresponsive: unresponsive.map((u) => ({
        name: u.name,
        count: u.unacknowledgedCount,
      })),
    });
    result.digest = "sent-or-logged";
  }

  return { status: 200, body: result };
}

function secretFromHeader(req: Request): string | null {
  const a = req.headers.get("authorization");
  return a?.startsWith("Bearer ") ? a.slice(7) : null;
}

export async function POST(req: Request) {
  let secret: string | null = null;
  let task: string | null = null;
  try {
    const b = await req.json();
    if (typeof b?.secret === "string") secret = b.secret;
    if (typeof b?.task === "string") task = b.task;
  } catch {
    /* no body */
  }
  const url = new URL(req.url);
  // The secret travels in the Authorization header or the JSON body only,
  // never the query string (URLs end up in access logs).
  if (!secret) secret = secretFromHeader(req);
  if (!task) task = url.searchParams.get("task");
  const { status, body } = await runCron(secret, task);
  return NextResponse.json(body, { status });
}

export async function GET(req: Request) {
  const url = new URL(req.url);
  const secret = secretFromHeader(req);
  const { status, body } = await runCron(secret, url.searchParams.get("task"));
  return NextResponse.json(body, { status });
}
