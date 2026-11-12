import { NextResponse } from "next/server";

import { can, getPermissionUser } from "@/lib/permissions";
import { runSync } from "@/lib/integration/sync";
import { parseCsv, ENTITY_TYPES, type EntityType, type RawRecord } from "@/lib/integration/adapters";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

/**
 * POST /api/integrations/[sourceId]/sync — trigger a sync for one entity type.
 * CSV / push sources supply rows in the body (`csv` text or `records`); REST /
 * Google-Sheet sources fetch since their last sync. Auth: a signed-in
 * `integration.manage` holder, or the cron secret (same convention as the SLA
 * sweep) so the scheduler can pull on a timer.
 *   { entityType, csv?: string, records?: object[] }
 */
export async function POST(req: Request, { params }: { params: { sourceId: string } }) {
  const body = await req.json().catch(() => ({} as Record<string, unknown>));

  // Auth: cron secret OR integration.manage.
  let authorized = false;
  const expected = process.env.CRON_SECRET || process.env.AGENT_SECRET;
  const url = new URL(req.url);
  const secret =
    (typeof body.secret === "string" ? body.secret : null) ??
    url.searchParams.get("secret") ??
    (req.headers.get("authorization")?.startsWith("Bearer ")
      ? req.headers.get("authorization")!.slice(7)
      : null);
  if (expected && secret === expected) authorized = true;
  if (!authorized) {
    const user = await getPermissionUser();
    authorized = !!user && can(user, "integration.manage");
  }
  if (!authorized) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const entityType = String(body.entityType ?? url.searchParams.get("entityType") ?? "").toUpperCase();
  if (!ENTITY_TYPES.includes(entityType as EntityType)) {
    return NextResponse.json({ error: `entityType must be one of ${ENTITY_TYPES.join("|")}` }, { status: 400 });
  }

  // Push payloads: CSV text or an array of raw records. Pull sources omit both.
  let records: RawRecord[] | undefined;
  if (typeof body.csv === "string" && body.csv.trim()) records = parseCsv(body.csv);
  else if (Array.isArray(body.records)) records = body.records as RawRecord[];

  try {
    const result = await runSync(params.sourceId, entityType as EntityType, records ? { records } : {});
    return NextResponse.json({ ok: true, ...result });
  } catch (err) {
    return NextResponse.json({ error: (err as Error).message }, { status: 400 });
  }
}
