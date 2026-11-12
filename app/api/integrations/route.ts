import { NextResponse } from "next/server";
import { randomBytes } from "crypto";

import { can, getPermissionUser } from "@/lib/permissions";
import { prisma } from "@/lib/prisma";
import { SOURCE_KINDS, type SourceKind } from "@/lib/integration/adapters";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

/**
 * Phase 7 §2 — manage integration sources. Configuring sources (and their
 * field mappings / secrets) is `integration.manage` (SUPER_ADMIN); viewing
 * sync health is `integration.view_sync` (SUPER_ADMIN, LEADERSHIP).
 */

// GET /api/integrations — list sources with their latest sync status.
export async function GET() {
  const user = await getPermissionUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (!can(user, "integration.view_sync")) {
    return NextResponse.json({ error: "Viewing integrations needs integration.view_sync." }, { status: 403 });
  }

  const sources = await prisma.integrationSource.findMany({
    orderBy: { createdAt: "desc" },
    select: {
      id: true, name: true, kind: true, isActive: true, status: true, lastSyncedAt: true, createdAt: true,
      // webhookSecret deliberately omitted from the list view
      syncRuns: {
        orderBy: { startedAt: "desc" },
        take: 1,
        select: { status: true, entityType: true, recordsIngested: true, finishedAt: true },
      },
      _count: { select: { refs: true, syncRuns: true } },
    },
  });
  return NextResponse.json(sources);
}

// POST /api/integrations — create a source.
//   { name, kind, config?, generateWebhookSecret? }
export async function POST(req: Request) {
  const user = await getPermissionUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (!can(user, "integration.manage")) {
    return NextResponse.json({ error: "Configuring integrations needs integration.manage (admin)." }, { status: 403 });
  }

  const body = await req.json().catch(() => ({}));
  const name = typeof body.name === "string" ? body.name.trim().slice(0, 120) : "";
  const kind = SOURCE_KINDS.includes(body.kind) ? (body.kind as SourceKind) : null;
  if (!name || !kind) {
    return NextResponse.json({ error: `name and a valid kind (${SOURCE_KINDS.join("|")}) are required` }, { status: 400 });
  }

  // A push source gets a webhook secret so an ERP can authenticate inbound pushes.
  const webhookSecret =
    kind === "WEBHOOK_PUSH" || body.generateWebhookSecret === true ? randomBytes(24).toString("hex") : null;

  const source = await prisma.integrationSource.create({
    data: {
      name,
      kind,
      config: typeof body.config === "object" && body.config ? body.config : {},
      webhookSecret,
    },
    select: { id: true, webhookSecret: true },
  });
  // The secret is returned ONCE on creation (store it in the ERP now).
  return NextResponse.json({ id: source.id, webhookSecret: source.webhookSecret }, { status: 201 });
}
