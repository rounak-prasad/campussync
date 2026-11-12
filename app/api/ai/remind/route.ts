import { NextResponse } from "next/server";

import { secretsMatch } from "@/lib/crypto-utils";

export const dynamic = "force-dynamic";

export interface AISuggestion {
  id: string;
  name: string;
  email: string | null;
  reason: string;
}

export async function POST(req: Request) {
  // Foundation layer is AI-free (spec: no AI until the guardian phase).
  if (process.env.ENABLE_AI !== "true") {
    return NextResponse.json({ disabled: true, suggestions: [] });
  }

  const body = await req.json().catch(() => null);
  if (!body) return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });

  const { noticeId, suggestions, secret } = body as {
    noticeId: string;
    suggestions: AISuggestion[];
    secret: string;
  };

  const agentSecret = process.env.AGENT_SECRET;
  if (!agentSecret || typeof secret !== "string" || !secretsMatch(secret, agentSecret)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  if (!noticeId || !Array.isArray(suggestions)) {
    return NextResponse.json({ error: "noticeId and suggestions are required" }, { status: 400 });
  }

  // Log the AI-generated reminders for auditing
  console.log(
    `[ai-remind] Notice "${noticeId}" — AI reminded ${suggestions.length} implicit department(s):`,
    suggestions.map((s) => `${s.name} → ${s.reason}`).join(" | ")
  );

  return NextResponse.json({ ok: true, reminded: suggestions.length });
}
