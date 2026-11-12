import { prisma } from "@/lib/prisma";
import { defaultLeadDays } from "@/lib/guardian/promulgation";

/**
 * Phase 7 §5 — accountability as accreditation evidence. A metrics service over
 * data we already generate, packaged as the compliance asset an OBE/NEP ERP
 * doesn't cover. The confidentiality wall extends here: confidential (ICC /
 * anti-ragging) requests never enter any metric, and no export carries a name
 * tied to confidential data.
 */

const DAY = 86_400_000;

function median(values: number[]): number | null {
  if (values.length === 0) return null;
  const s = [...values].sort((a, b) => a - b);
  const mid = Math.floor(s.length / 2);
  return s.length % 2 ? s[mid] : Math.round(((s[mid - 1] + s[mid]) / 2) * 10) / 10;
}

export interface AccountabilityMetrics {
  generatedAt: string;
  grievance: {
    total: number;
    resolved: number;
    resolutionRate: number; // 0–1
    medianResolutionHours: number | null;
    perUnit: { unitCode: string; unitName: string; total: number; resolved: number; resolutionRate: number; medianHours: number | null }[];
  };
  sla: { openOrClosed: number; escalated: number; breachRate: number; breachEvents: number; escalationEvents: number };
  promulgation: {
    studentBindingRules: number;
    announcedWithAdequateLead: number;
    compliancePct: number; // 0–100
    shortfalls: { ruleRef: string; title: string; leadDays: number | null; requiredLeadDays: number }[];
  };
  guardian: {
    findingsLogged: number;
    overrides: number;
    overrideLog: { notice: string; actor: string | null; message: string; at: string }[];
  };
  hardships: { active: number; byCategory: { category: string; count: number }[] };
  notices: { avgReadinessAtDeadline: number | null; outcomesComputed: number };
}

export async function computeAccountabilityMetrics(): Promise<AccountabilityMetrics> {
  const now = new Date();

  // --- Grievance / request resolution (confidential excluded) --------------
  const requests = await prisma.request.findMany({
    where: { isConfidential: false },
    select: {
      status: true, openedAt: true, closedAt: true, isEscalated: true,
      ownerUnit: { select: { code: true, name: true } },
    },
  });
  const resolvedStatuses = new Set(["RESOLVED", "CLOSED"]);
  const resolved = requests.filter((r) => resolvedStatuses.has(r.status));
  const resolutionHours = resolved
    .filter((r) => r.closedAt)
    .map((r) => (r.closedAt!.getTime() - r.openedAt.getTime()) / 3_600_000);

  const perUnitMap = new Map<string, { code: string; name: string; total: number; resolved: number; hours: number[] }>();
  for (const r of requests) {
    const code = r.ownerUnit.code;
    const e = perUnitMap.get(code) ?? { code, name: r.ownerUnit.name, total: 0, resolved: 0, hours: [] };
    e.total++;
    if (resolvedStatuses.has(r.status)) {
      e.resolved++;
      if (r.closedAt) e.hours.push((r.closedAt.getTime() - r.openedAt.getTime()) / 3_600_000);
    }
    perUnitMap.set(code, e);
  }

  // --- SLA breach + escalation ---------------------------------------------
  const escalated = requests.filter((r) => r.isEscalated).length;
  const [breachEvents, escalationEvents] = await Promise.all([
    prisma.requestEvent.count({ where: { type: "SLA_BREACH" } }),
    prisma.requestEvent.count({ where: { type: "ESCALATED" } }),
  ]);

  // --- Promulgation compliance ---------------------------------------------
  const bindingRules = await prisma.knowledgeChunk.findMany({
    where: { bindsStudents: true, lifecycle: { in: ["ANNOUNCED", "EFFECTIVE"] } },
    select: { sourceRef: true, title: true, content: true, announcedAt: true, effectiveFrom: true, requiredLeadDays: true },
  });
  let adequate = 0;
  const shortfalls: AccountabilityMetrics["promulgation"]["shortfalls"] = [];
  for (const r of bindingRules) {
    const need = r.requiredLeadDays ?? defaultLeadDays(r.content, r.title);
    const leadDays =
      r.announcedAt && r.effectiveFrom
        ? Math.floor((r.effectiveFrom.getTime() - r.announcedAt.getTime()) / DAY)
        : null;
    if (leadDays != null && leadDays >= need) adequate++;
    else shortfalls.push({ ruleRef: r.sourceRef, title: r.title, leadDays, requiredLeadDays: need });
  }

  // --- Guardian findings vs overrides (the override log: who/why) ----------
  const [findingsLogged, overrideRows] = await Promise.all([
    prisma.noticeActivity.count({ where: { type: "GUARDIAN" } }),
    prisma.noticeActivity.findMany({
      where: { type: "OVERRIDE" },
      orderBy: { createdAt: "desc" },
      take: 200,
      select: { message: true, actorName: true, createdAt: true, notice: { select: { title: true } } },
    }),
  ]);

  // --- Hardship trends by cohort/category (aggregate; ACTIVE only) ----------
  const activeHardships = await prisma.hardshipFact.findMany({
    where: { status: "ACTIVE" },
    select: { category: true },
  });
  const catMap = new Map<string, number>();
  for (const h of activeHardships) catMap.set(h.category, (catMap.get(h.category) ?? 0) + 1);

  // --- Notice readiness at deadline ----------------------------------------
  const outcomes = await prisma.noticeOutcome.findMany({ select: { readinessAtDeadline: true } });
  const readinessVals = outcomes.map((o) => o.readinessAtDeadline).filter((v): v is number => v != null);
  const avgReadiness =
    readinessVals.length > 0
      ? Math.round((readinessVals.reduce((a, b) => a + b, 0) / readinessVals.length) * 10) / 10
      : null;

  return {
    generatedAt: now.toISOString(),
    grievance: {
      total: requests.length,
      resolved: resolved.length,
      resolutionRate: requests.length ? Math.round((resolved.length / requests.length) * 1000) / 1000 : 0,
      medianResolutionHours: median(resolutionHours),
      perUnit: [...perUnitMap.values()]
        .map((e) => ({
          unitCode: e.code,
          unitName: e.name,
          total: e.total,
          resolved: e.resolved,
          resolutionRate: e.total ? Math.round((e.resolved / e.total) * 1000) / 1000 : 0,
          medianHours: median(e.hours),
        }))
        .sort((a, b) => b.total - a.total),
    },
    sla: {
      openOrClosed: requests.length,
      escalated,
      breachRate: requests.length ? Math.round((escalated / requests.length) * 1000) / 1000 : 0,
      breachEvents,
      escalationEvents,
    },
    promulgation: {
      studentBindingRules: bindingRules.length,
      announcedWithAdequateLead: adequate,
      compliancePct: bindingRules.length ? Math.round((adequate / bindingRules.length) * 1000) / 10 : 100,
      shortfalls,
    },
    guardian: {
      findingsLogged,
      overrides: overrideRows.length,
      overrideLog: overrideRows.map((o) => ({
        notice: o.notice?.title ?? "—",
        actor: o.actorName,
        message: o.message,
        at: o.createdAt.toISOString(),
      })),
    },
    hardships: {
      active: activeHardships.length,
      byCategory: [...catMap.entries()].map(([category, count]) => ({ category, count })).sort((a, b) => b.count - a.count),
    },
    notices: { avgReadinessAtDeadline: avgReadiness, outcomesComputed: outcomes.length },
  };
}

/** Flatten the metrics into CSV sections for the IQAC export (§5). */
export function metricsToCsv(m: AccountabilityMetrics): string {
  const lines: string[] = [];
  const esc = (v: unknown) => {
    const s = String(v ?? "");
    return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  lines.push(`CampusSync Accountability Evidence,${m.generatedAt}`);
  lines.push("");
  lines.push("# Grievance resolution");
  lines.push("metric,value");
  lines.push(`total,${m.grievance.total}`);
  lines.push(`resolved,${m.grievance.resolved}`);
  lines.push(`resolution_rate,${m.grievance.resolutionRate}`);
  lines.push(`median_resolution_hours,${m.grievance.medianResolutionHours ?? ""}`);
  lines.push("");
  lines.push("# Grievance resolution per unit");
  lines.push("unit_code,unit_name,total,resolved,resolution_rate,median_hours");
  for (const u of m.grievance.perUnit) {
    lines.push([u.unitCode, u.unitName, u.total, u.resolved, u.resolutionRate, u.medianHours ?? ""].map(esc).join(","));
  }
  lines.push("");
  lines.push("# SLA");
  lines.push("metric,value");
  lines.push(`requests,${m.sla.openOrClosed}`);
  lines.push(`escalated,${m.sla.escalated}`);
  lines.push(`breach_rate,${m.sla.breachRate}`);
  lines.push(`breach_events,${m.sla.breachEvents}`);
  lines.push(`escalation_events,${m.sla.escalationEvents}`);
  lines.push("");
  lines.push("# Promulgation compliance");
  lines.push("metric,value");
  lines.push(`student_binding_rules,${m.promulgation.studentBindingRules}`);
  lines.push(`announced_with_adequate_lead,${m.promulgation.announcedWithAdequateLead}`);
  lines.push(`compliance_pct,${m.promulgation.compliancePct}`);
  lines.push("");
  lines.push("# Guardian override log");
  lines.push("at,actor,notice,message");
  for (const o of m.guardian.overrideLog) {
    lines.push([o.at, o.actor ?? "", o.notice, o.message].map(esc).join(","));
  }
  lines.push("");
  lines.push("# Hardship trends (by category, aggregate)");
  lines.push("category,count");
  for (const h of m.hardships.byCategory) lines.push([h.category, h.count].map(esc).join(","));
  lines.push("");
  lines.push("# Notice readiness");
  lines.push(`avg_readiness_at_deadline,${m.notices.avgReadinessAtDeadline ?? ""}`);
  lines.push(`outcomes_computed,${m.notices.outcomesComputed}`);
  return lines.join("\n");
}
