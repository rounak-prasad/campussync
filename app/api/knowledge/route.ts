import { NextResponse } from "next/server";

import { can, getPermissionUser } from "@/lib/permissions";
import { prisma } from "@/lib/prisma";
import { chunkText, embedChunk } from "@/lib/guardian/memory";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const SOURCES = ["RULEBOOK", "STATUTORY", "POLICY", "DECISION"];

// Phase 4 §6: the rulebook / calendar / hard-rule flags are `knowledge.manage`
// (SUPER_ADMIN + IQAC committee members).
async function requireKnowledge() {
  const user = await getPermissionUser();
  if (!user) {
    return {
      ok: false as const,
      res: NextResponse.json({ error: "Unauthorized" }, { status: 401 }),
    };
  }
  if (!can(user, "knowledge.manage")) {
    return {
      ok: false as const,
      res: NextResponse.json(
        { error: "Managing institutional memory needs knowledge.manage (admin or IQAC)." },
        { status: 403 }
      ),
    };
  }
  return { ok: true as const, user };
}

// GET /api/knowledge — the chunk index
export async function GET() {
  const guard = await requireKnowledge();
  if (!guard.ok) return guard.res;

  const chunks = await prisma.knowledgeChunk.findMany({
    orderBy: [{ source: "asc" }, { createdAt: "desc" }],
    select: {
      id: true,
      source: true,
      title: true,
      content: true,
      sourceRef: true,
      ownerUnitId: true,
      effectiveFrom: true,
      effectiveTo: true,
      isActive: true,
      isHardRule: true,
      createdAt: true,
    },
  });
  // Which rows already carry an embedding? (vector columns are raw-SQL only)
  let embedded = new Set<string>();
  try {
    const rows = await prisma.$queryRawUnsafe<{ id: string }[]>(
      `SELECT id FROM "KnowledgeChunk" WHERE embedding IS NOT NULL`
    );
    embedded = new Set(rows.map((r) => r.id));
  } catch {
    /* pgvector missing — fine */
  }
  return NextResponse.json(
    chunks.map((c) => ({ ...c, hasEmbedding: embedded.has(c.id) }))
  );
}

// POST /api/knowledge — add a chunk, or bulk-load a document (§7 step 2:
// upload → chunk → embed → KnowledgeChunk).
export async function POST(req: Request) {
  const guard = await requireKnowledge();
  if (!guard.ok) return guard.res;

  const body = await req.json().catch(() => ({}));
  const source = SOURCES.includes(body.source) ? body.source : "RULEBOOK";
  const title = typeof body.title === "string" ? body.title.trim().slice(0, 200) : "";
  const sourceRef =
    typeof body.sourceRef === "string" ? body.sourceRef.trim().slice(0, 120) : "";
  const content = typeof body.content === "string" ? body.content.trim() : "";
  const isHardRule = Boolean(body.isHardRule);
  const ownerUnitId =
    typeof body.ownerUnitId === "string" && body.ownerUnitId ? body.ownerUnitId : null;

  if (!title || !sourceRef || content.length < 10) {
    return NextResponse.json(
      { error: "title, sourceRef and content (≥10 chars) are required" },
      { status: 400 }
    );
  }

  const pieces = body.bulk === true ? chunkText(content) : [content.slice(0, 6000)];
  const created: string[] = [];
  for (let i = 0; i < pieces.length; i++) {
    const chunk = await prisma.knowledgeChunk.create({
      data: {
        source,
        title: pieces.length > 1 ? `${title} (part ${i + 1}/${pieces.length})` : title,
        content: pieces[i],
        sourceRef,
        ownerUnitId,
        isHardRule: isHardRule && pieces.length === 1, // hard rules are single, precise chunks
        effectiveFrom: body.effectiveFrom ? new Date(body.effectiveFrom) : null,
        effectiveTo: body.effectiveTo ? new Date(body.effectiveTo) : null,
      },
    });
    await embedChunk(chunk.id, chunk.title, chunk.content); // best-effort
    created.push(chunk.id);
  }

  return NextResponse.json({ created: created.length, ids: created }, { status: 201 });
}

// PATCH /api/knowledge — edit / retire a chunk
export async function PATCH(req: Request) {
  const guard = await requireKnowledge();
  if (!guard.ok) return guard.res;

  const body = await req.json().catch(() => ({}));
  const id = typeof body.id === "string" ? body.id : "";
  if (!id) {
    return NextResponse.json({ error: "id is required" }, { status: 400 });
  }
  const existing = await prisma.knowledgeChunk.findUnique({ where: { id } });
  if (!existing) {
    return NextResponse.json({ error: "Chunk not found" }, { status: 404 });
  }

  const updated = await prisma.knowledgeChunk.update({
    where: { id },
    data: {
      ...(typeof body.title === "string" && body.title.trim()
        ? { title: body.title.trim().slice(0, 200) }
        : {}),
      ...(typeof body.content === "string" && body.content.trim()
        ? { content: body.content.trim().slice(0, 6000) }
        : {}),
      ...(typeof body.sourceRef === "string" && body.sourceRef.trim()
        ? { sourceRef: body.sourceRef.trim().slice(0, 120) }
        : {}),
      ...(SOURCES.includes(body.source) ? { source: body.source } : {}),
      ...(typeof body.isHardRule === "boolean" ? { isHardRule: body.isHardRule } : {}),
      ...(typeof body.isActive === "boolean" ? { isActive: body.isActive } : {}),
      ...(body.effectiveTo !== undefined
        ? { effectiveTo: body.effectiveTo ? new Date(body.effectiveTo) : null }
        : {}),
    },
  });
  if (typeof body.content === "string" && body.content.trim()) {
    await embedChunk(updated.id, updated.title, updated.content); // re-embed
  }
  return NextResponse.json({ ok: true });
}
