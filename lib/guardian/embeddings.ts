import { prisma } from "@/lib/prisma";

/**
 * Phase 4 §5 — the pluggable embedding side of the hybrid stack.
 *
 * Groq does not serve embeddings, so the guardian pairs Groq's LLM with a
 * separate embedder behind one function: `embed(text)`. Point EMBEDDINGS_URL
 * at any service that accepts POST { texts: string[] } and returns
 * { embeddings: number[][] } — the bundled `ai_agent/embedder.py` serves a
 * 384-dim sentence-transformers MiniLM. If the embedder (or pgvector) is
 * down, everything degrades gracefully to deterministic/filter-only behaviour
 * (spec §1.7): embed() returns null and callers skip vector work.
 */

export const EMBED_DIM = 384;

export async function embed(text: string): Promise<number[] | null> {
  const url = process.env.EMBEDDINGS_URL;
  if (!url || process.env.ENABLE_AI !== "true") return null;
  try {
    const res = await fetch(`${url.replace(/\/$/, "")}/embed`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ texts: [text.slice(0, 4000)] }),
      signal: AbortSignal.timeout(10000),
    });
    if (!res.ok) return null;
    const data = await res.json();
    const v = Array.isArray(data?.embeddings) ? data.embeddings[0] : null;
    if (!Array.isArray(v) || v.length !== EMBED_DIM) return null;
    return v as number[];
  } catch {
    return null;
  }
}

/** Postgres vector literal: '[0.1,0.2,...]'. */
export function vectorLiteral(v: number[]): string {
  return `[${v.map((x) => Number(x).toFixed(6)).join(",")}]`;
}

// Tables that legitimately carry an embedding column (whitelist for raw SQL).
const EMBEDDABLE = new Set(["KnowledgeChunk", "HardshipFact", "NoticeOutcome"]);

/** Best-effort embedding write via raw SQL (Prisma can't address vector columns). */
export async function storeEmbedding(
  table: "KnowledgeChunk" | "HardshipFact" | "NoticeOutcome",
  id: string,
  text: string
): Promise<boolean> {
  if (!EMBEDDABLE.has(table)) return false;
  const v = await embed(text);
  if (!v) return false;
  try {
    await prisma.$executeRawUnsafe(
      `UPDATE "${table}" SET embedding = $1::vector WHERE id = $2`,
      vectorLiteral(v),
      id
    );
    return true;
  } catch {
    return false; // pgvector missing → stay degraded, never crash the caller
  }
}

let vectorReady: boolean | null = null;

/** Is the pgvector extension installed? (cached per process) */
export async function hasVectorSupport(): Promise<boolean> {
  if (vectorReady !== null) return vectorReady;
  try {
    const rows = await prisma.$queryRawUnsafe<{ ok: number }[]>(
      `SELECT 1 AS ok FROM pg_extension WHERE extname = 'vector'`
    );
    vectorReady = rows.length > 0;
  } catch {
    vectorReady = false;
  }
  return vectorReady;
}
