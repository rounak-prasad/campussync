import { NextResponse } from "next/server";

import { secretsMatch } from "@/lib/crypto-utils";

import { prisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";

const VALID = [
  "VERIFIED",
  "PLAUSIBLE",
  "UNVERIFIABLE",
  "LIKELY_FALSE",
  "IGNORE",
  "ERROR",
];

interface EvidenceItem {
  title?: unknown;
  url?: unknown;
  snippet?: unknown;
}

// POST /api/ai/verify-report — the deep-research verifier agent posts its verdict
// back here (secured by the shared AGENT_SECRET).
export async function POST(req: Request) {
  const body = await req.json().catch(() => null);
  if (!body) {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }
  const agentSecret = process.env.AGENT_SECRET;
  if (
    !agentSecret ||
    typeof body.secret !== "string" ||
    !secretsMatch(body.secret, agentSecret)
  ) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const reportId = typeof body.reportId === "string" ? body.reportId : "";
  if (!reportId) {
    return NextResponse.json({ error: "reportId is required" }, { status: 400 });
  }

  const status: string = VALID.includes(body.status) ? body.status : "UNVERIFIABLE";
  const confidence =
    typeof body.confidence === "number"
      ? Math.max(0, Math.min(100, Math.round(body.confidence)))
      : null;
  const reasoning =
    typeof body.reasoning === "string" ? body.reasoning.slice(0, 2000) : null;
  const recommendation =
    typeof body.recommendation === "string"
      ? body.recommendation.slice(0, 500)
      : null;

  let evidence: string | null = null;
  if (Array.isArray(body.evidence)) {
    try {
      evidence = JSON.stringify(
        (body.evidence as EvidenceItem[]).slice(0, 5).map((e) => ({
          title: String(e?.title ?? "").slice(0, 200),
          url: String(e?.url ?? "").slice(0, 500),
          snippet: String(e?.snippet ?? "").slice(0, 500),
        }))
      );
    } catch {
      evidence = null;
    }
  }

  try {
    await prisma.complianceReport.update({
      where: { id: reportId },
      data: {
        verifierStatus: status,
        verifierConfidence: confidence,
        verifierReasoning: reasoning,
        verifierRecommendation: recommendation,
        verifierEvidence: evidence,
        verifiedAt: new Date(),
      },
    });
  } catch {
    return NextResponse.json({ error: "Report not found" }, { status: 404 });
  }

  console.log(
    `[ai-verify] report ${reportId} → ${status} (${confidence ?? "?"}%)`
  );
  return NextResponse.json({ ok: true });
}
