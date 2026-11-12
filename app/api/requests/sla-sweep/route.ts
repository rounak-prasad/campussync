import { NextResponse } from "next/server";
import { secretsMatch } from "@/lib/crypto-utils";

import { can, getPermissionUser } from "@/lib/permissions";
import { runSlaSweep } from "@/lib/requests";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

/**
 * POST /api/requests/sla-sweep — the deterministic SLA checker (spec §4):
 * breach + escalate every open request past its slaDueAt (reusing the Part-1
 * parent-chain escalation), and auto-close stale RESOLVED requests.
 *
 * Auth: shared secret (CRON_SECRET, else AGENT_SECRET) via JSON body { secret },
 * or `Authorization: Bearer <secret>` (never the query string) — same convention
 * as /api/cron/run. A signed-in user with `sla.run` (Part 3 §6) may also
 * trigger it manually. (It additionally runs lazily on the oversight queue.)
 */
export async function POST(req: Request) {
  let secret: string | null = null;
  try {
    const b = await req.json();
    if (typeof b?.secret === "string") secret = b.secret;
  } catch {
    /* no body */
  }
  if (!secret) {
    const a = req.headers.get("authorization");
    secret = a?.startsWith("Bearer ") ? a.slice(7) : null;
  }

  const expected = process.env.CRON_SECRET || process.env.AGENT_SECRET;
  let authorized = Boolean(expected && secret && secretsMatch(secret, expected));

  if (!authorized) {
    const user = await getPermissionUser();
    authorized = !!user && can(user, "sla.run");
  }
  if (!authorized) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const result = await runSlaSweep();
  return NextResponse.json({ ok: true, ...result });
}
