import { NextResponse } from "next/server";

import { prisma } from "@/lib/prisma";
import { runSync } from "@/lib/integration/sync";
import { ENTITY_TYPES, type EntityType, type RawRecord } from "@/lib/integration/adapters";
import { secretsMatch } from "@/lib/crypto-utils";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

/**
 * POST /api/integrations/[sourceId]/webhook — Phase 7 §2.4 inbound push. Lets an
 * ERP push events (fee paid, student added) into CampusSync. Authenticated by
 * the per-source `webhookSecret` (header `x-webhook-secret` or `?secret=`), NOT
 * by a user session. Body: { entityType, records: object[] } (or a single record).
 */
export async function POST(req: Request, { params }: { params: { sourceId: string } }) {
  const source = await prisma.integrationSource.findUnique({
    where: { id: params.sourceId },
    select: { id: true, isActive: true, webhookSecret: true },
  });
  if (!source) return NextResponse.json({ error: "Source not found" }, { status: 404 });
  if (!source.isActive) return NextResponse.json({ error: "Source is inactive" }, { status: 403 });
  if (!source.webhookSecret) {
    return NextResponse.json({ error: "This source has no webhook secret configured." }, { status: 400 });
  }

  const url = new URL(req.url);
  const provided = req.headers.get("x-webhook-secret") ?? url.searchParams.get("secret") ?? "";
  if (!provided || !secretsMatch(provided, source.webhookSecret)) {
    return NextResponse.json({ error: "Invalid webhook secret" }, { status: 401 });
  }

  const body = await req.json().catch(() => ({} as Record<string, unknown>));
  const entityType = String(body.entityType ?? "").toUpperCase();
  if (!ENTITY_TYPES.includes(entityType as EntityType)) {
    return NextResponse.json({ error: `entityType must be one of ${ENTITY_TYPES.join("|")}` }, { status: 400 });
  }

  const records: RawRecord[] = Array.isArray(body.records)
    ? (body.records as RawRecord[])
    : body.record && typeof body.record === "object"
      ? [body.record as RawRecord]
      : [];
  if (records.length === 0) {
    return NextResponse.json({ error: "Provide records[] or a single record." }, { status: 400 });
  }

  const result = await runSync(source.id, entityType as EntityType, { records });
  return NextResponse.json({ ok: true, ...result });
}
