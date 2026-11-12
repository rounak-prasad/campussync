import { NextResponse } from "next/server";

import { auth } from "@/lib/auth";
import { assessFeasibility, type FeasibilityCategory } from "@/lib/feasibility";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const TRAVEL_KEYWORDS = [
  "reopen",
  "re-open",
  "return to campus",
  "report to campus",
  "back to campus",
  "college will open",
  "campus will open",
  "resume classes",
  "rejoin",
  "vacate hostel",
  "occupy hostel",
  "arrive at campus",
];

interface AgentFeasibility {
  ok: boolean;
  requiresTravel?: boolean;
  category?: FeasibilityCategory;
  actionDate?: string | null;
  recommendedLeadDays?: number | null;
  rationale?: string;
  suggestedGuidance?: string;
}

// POST /api/notices/assess-feasibility — admin: judge real-world lead time
export async function POST(req: Request) {
  const session = await auth();
  if (!session?.user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  if (session.user.role !== "SUPER_ADMIN") {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const body = await req.json();
  const subject = typeof body.subject === "string" ? body.subject : "";
  const content = typeof body.content === "string" ? body.content : "";
  const deadlineRaw = body.deadline ? new Date(body.deadline) : null;
  const deadlineISO =
    deadlineRaw && !Number.isNaN(deadlineRaw.getTime())
      ? deadlineRaw.toISOString().slice(0, 10)
      : null;
  const todayISO = new Date().toISOString().slice(0, 10);

  // 1. Ask the agent to classify the action + recommended lead time.
  let agent: AgentFeasibility | null = null;
  const url = process.env.AI_AGENT_URL;
  if (url) {
    try {
      const res = await fetch(`${url}/assess-feasibility`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          subject,
          content,
          deadline: deadlineISO,
          today: todayISO,
        }),
        signal: AbortSignal.timeout(15000),
      });
      if (res.ok) {
        const data = (await res.json()) as AgentFeasibility;
        if (data.ok) agent = data;
      }
    } catch {
      /* fall through to heuristic */
    }
  }

  let category: FeasibilityCategory = "GENERAL";
  let actionDateISO: string | null = null;
  let recommendedLeadDays: number | null = null;
  let requiresTravel = false;
  let suggestedGuidance = "";
  let rationale = "";

  if (agent) {
    category = (agent.category as FeasibilityCategory) || "GENERAL";
    actionDateISO = agent.actionDate ?? deadlineISO;
    recommendedLeadDays = agent.recommendedLeadDays ?? null;
    requiresTravel = Boolean(agent.requiresTravel);
    suggestedGuidance = agent.suggestedGuidance ?? "";
    rationale = agent.rationale ?? "";
  } else {
    // Heuristic fallback when the agent is unavailable.
    const hay = `${subject}\n${content}`.toLowerCase();
    const travel = TRAVEL_KEYWORDS.some((k) => hay.includes(k));
    category = travel ? "CAMPUS_RETURN" : "GENERAL";
    requiresTravel = travel;
    actionDateISO = deadlineISO;
  }

  const assessment = assessFeasibility({
    category,
    actionDateISO,
    recommendedLeadDays,
    requiresTravel,
    todayISO,
  });

  return NextResponse.json({
    ...assessment,
    rationale,
    suggestedGuidance,
    agentUsed: Boolean(agent),
  });
}
