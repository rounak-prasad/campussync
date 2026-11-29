/**
 * Phase 13 — Engine 3: CSMOP e-Office Green-Sheet Governance Engine
 *  1. Delegation of Financial Powers (DoFP / GFR) Policy Matrix & Auto-Router
 *  2. Out-of-Office Acting-Charge Delegation Resolver
 *  3. Desk Turnaround SLA Escalation Calculator
 */

export interface DofpStepSpec {
  unitCode: string;
  deskLabel: string;
  slaHours: number;
  mandatoryReason: string;
}

export interface DofpRoutingPlan {
  dofpTier:
    | "ACADEMIC_COUNCIL_MEMO"
    | "IMPREST_FAST_TRACK"
    | "DEPARTMENTAL_SANCTION"
    | "GFR_COMMITTEE_SANCTION"
    | "EXECUTIVE_CAPITAL_SANCTION";
  tierTitle: string;
  gfrRuleCitation: string;
  recommendedSteps: DofpStepSpec[];
}

/**
 * Computes the statutory approval routing chain for a University Green-Sheet File
 * based on Delegation of Financial Powers (DoFP), General Financial Rules (GFR),
 * and Academic Governance Ordinances.
 */
export function computeDofpRoutingPlan(opts: {
  category: string;
  amountInr: number | null | undefined;
  originUnitCode?: string;
  availableUnitCodes?: Set<string>;
}): DofpRoutingPlan {
  const amt = Number(opts.amountInr || 0);
  const cat = (opts.category || "BUDGET_APPROVAL").toUpperCase();
  const hasUnit = (c: string) =>
    !opts.availableUnitCodes || opts.availableUnitCodes.has(c);

  // Case 1: Zero-Financial Academic / Syllabus / Examination Memo
  if (amt <= 0) {
    const steps: DofpStepSpec[] = [];
    if (hasUnit("IQAC")) {
      steps.push({
        unitCode: "IQAC",
        deskLabel: "IQAC OBE & NAAC Quality Audit (IQAC)",
        slaHours: 24,
        mandatoryReason: "Mandatory NAAC/OBE quality indexing for academic memos",
      });
    }
    if ((cat.includes("EXAM") || cat.includes("ACADEMIC")) && hasUnit("EXAM")) {
      steps.push({
        unitCode: "EXAM",
        deskLabel: "Controller of Examinations Concurrence (EXAM)",
        slaHours: 24,
        mandatoryReason: "Curriculum / credit / examination code verification",
      });
    }
    steps.push({
      unitCode: "REG",
      deskLabel: "Registrar Academic Council Order (REG)",
      slaHours: 36,
      mandatoryReason: "Custodian of statutory university notifications",
    });

    return {
      dofpTier: "ACADEMIC_COUNCIL_MEMO",
      tierTitle: "Non-Financial Academic / Statutory Governance Route",
      gfrRuleCitation: "Academic Ordinance §4.2 — IQAC & CoE Concurrence",
      recommendedSteps: steps,
    };
  }

  // Case 2: Petty / Imprest Contingency up to ₹15,000 (Fast-Track, no Registrar bottleneck!)
  if (amt <= 15000) {
    const steps: DofpStepSpec[] = [];
    if (cat === "ACADEMIC_MEMO" && hasUnit("IQAC")) {
      steps.push({
        unitCode: "IQAC",
        deskLabel: "IQAC Criterion-3 Indexing (IQAC)",
        slaHours: 18,
        mandatoryReason: "Visiting lecture / academic quality documentation",
      });
    }
    steps.push({
      unitCode: "ACCT",
      deskLabel: "Accounts Departmental Imprest Release (ACCT)",
      slaHours: 24,
      mandatoryReason: "DoFP Clause 1(a): Up to ₹15,000 settled via HoD + Finance Imprest",
    });

    return {
      dofpTier: "IMPREST_FAST_TRACK",
      tierTitle: "Fast-Track Departmental Imprest Power (≤ ₹15,000)",
      gfrRuleCitation: "DoFP Schedule-I §1(a) — Petty Expenditure & Speaker Honorarium",
      recommendedSteps: steps,
    };
  }

  // Case 3: Standard Departmental Budget Sanction (₹15,001 – ₹50,000)
  if (amt <= 50000) {
    const steps: DofpStepSpec[] = [];
    if (cat === "EVENT_PROPOSAL" && hasUnit("IQAC")) {
      steps.push({
        unitCode: "IQAC",
        deskLabel: "IQAC Event & Outcome Endorsement (IQAC)",
        slaHours: 24,
        mandatoryReason: "Event quality & NAAC Criterion-3/5 mapping",
      });
    }
    steps.push(
      {
        unitCode: "ACCT",
        deskLabel: "Finance & Budget Head Concurrence (ACCT)",
        slaHours: 24,
        mandatoryReason: "DoFP Schedule-I §2: Mandatory budget head verification > ₹15,000",
      },
      {
        unitCode: "REG",
        deskLabel: "Registrar Administrative Sanction (REG)",
        slaHours: 36,
        mandatoryReason: "DoFP Schedule-I §2: Registrar sanction required for ₹15k–₹50k",
      }
    );

    return {
      dofpTier: "DEPARTMENTAL_SANCTION",
      tierTitle: "Standard Administrative & Finance Sanction (₹15,001 – ₹50,000)",
      gfrRuleCitation: "DoFP Schedule-I §2 — Departmental Events & Minor Purchases",
      recommendedSteps: steps,
    };
  }

  // Case 4: Mid-Tier Institutional GFR 3-Quotation Sanction (₹50,001 – ₹2,00,000)
  if (amt <= 200000) {
    const steps: DofpStepSpec[] = [];
    if (hasUnit("SOE") && opts.originUnitCode !== "SOE") {
      steps.push({
        unitCode: "SOE",
        deskLabel: "School Dean Technical Recommendation (SOE)",
        slaHours: 24,
        mandatoryReason: "School-level technical scrutiny for proposals > ₹50,000",
      });
    } else if (hasUnit("IQAC")) {
      steps.push({
        unitCode: "IQAC",
        deskLabel: "IQAC Technical & Utilization Scrutiny (IQAC)",
        slaHours: 24,
        mandatoryReason: "Asset / laboratory utilization audit > ₹50,000",
      });
    }
    steps.push(
      {
        unitCode: "ACCT",
        deskLabel: "Finance Officer GFR 3-Quote Concurrence (ACCT)",
        slaHours: 36,
        mandatoryReason: "GFR Rule 155: 3-vendor comparative statement audit (> ₹50,000)",
      },
      {
        unitCode: "REG",
        deskLabel: "Registrar Purchase & Sanction Order (REG)",
        slaHours: 36,
        mandatoryReason: "Statutory Purchase Order authority up to ₹2,00,000",
      }
    );

    return {
      dofpTier: "GFR_COMMITTEE_SANCTION",
      tierTitle: "GFR 3-Quotation Purchase Committee Tier (₹50,001 – ₹2,00,000)",
      gfrRuleCitation: "GFR 2017 Rule 155 & DoFP §3 — Comparative Quotation Scrutiny",
      recommendedSteps: steps,
    };
  }

  // Case 5: Major Capital / Tender Executive Sanction (> ₹2,00,000)
  const execSteps: DofpStepSpec[] = [];
  if (hasUnit("SOE")) {
    execSteps.push({
      unitCode: "SOE",
      deskLabel: "Dean Capital Equipment Endorsement (SOE)",
      slaHours: 24,
      mandatoryReason: "Dean endorsement mandatory for capital outlay > ₹2,00,000",
    });
  }
  if (hasUnit("IQAC")) {
    execSteps.push({
      unitCode: "IQAC",
      deskLabel: "IQAC Infrastructure Criterion-4 Audit (IQAC)",
      slaHours: 24,
      mandatoryReason: "NAAC Criterion-4 Capital Infrastructure registry",
    });
  }
  execSteps.push(
    {
      unitCode: "ACCT",
      deskLabel: "Chief Finance Officer Tender & Capital Audit (ACCT)",
      slaHours: 48,
      mandatoryReason: "GFR Rule 158/161: e-Procurement / Capital Budget Concurrence",
    },
    {
      unitCode: "REG",
      deskLabel: "Registrar & Executive Council Final Sanction (REG)",
      slaHours: 48,
      mandatoryReason: "DoFP §4: High-value capital expenditure executive order",
    }
  );

  return {
    dofpTier: "EXECUTIVE_CAPITAL_SANCTION",
    tierTitle: "Major Capital / Tender Executive Sanction (> ₹2,00,000)",
    gfrRuleCitation: "GFR Rule 158 & DoFP §4 — Capital Outlay & Executive Sanction",
    recommendedSteps: execSteps,
  };
}

/**
 * Validates employee-chosen routing steps against University Delegation of Financial
 * Powers (DoFP) and auto-injects any missing mandatory statutory desks (e.g. ACCT or REG)
 * so no file can accidentally bypass Finance or Registrar compliance!
 */
export function enforceDofpCompliance(opts: {
  submittedSteps: { unitCode: string; deskLabel?: string }[];
  category: string;
  amountInr: number | null | undefined;
  originUnitCode?: string;
  availableUnitCodes: Set<string>;
}): {
  finalSteps: { unitCode: string; deskLabel: string; slaHours: number }[];
  dofpTier: string;
  autoRoutedReason: string;
} {
  const plan = computeDofpRoutingPlan({
    category: opts.category,
    amountInr: opts.amountInr,
    originUnitCode: opts.originUnitCode,
    availableUnitCodes: opts.availableUnitCodes,
  });

  if (!opts.submittedSteps || opts.submittedSteps.length === 0) {
    return {
      finalSteps: plan.recommendedSteps.map((s) => ({
        unitCode: s.unitCode,
        deskLabel: s.deskLabel,
        slaHours: s.slaHours,
      })),
      dofpTier: plan.dofpTier,
      autoRoutedReason: `Auto-routed via ${plan.gfrRuleCitation}`,
    };
  }

  const finalSteps: { unitCode: string; deskLabel: string; slaHours: number }[] =
    opts.submittedSteps.map((s) => ({
      unitCode: s.unitCode.toUpperCase(),
      deskLabel: s.deskLabel?.trim() || `${s.unitCode.toUpperCase()} Sign-Off`,
      slaHours: 24,
    }));

  const existingCodes = new Set(finalSteps.map((s) => s.unitCode));
  const injected: string[] = [];

  const amt = Number(opts.amountInr || 0);
  // Statutory Guardrail 1: Any financial expenditure > ₹0 MUST pass through Accounts (ACCT)
  if (amt > 0 && opts.availableUnitCodes.has("ACCT") && !existingCodes.has("ACCT")) {
    const acctSpec = plan.recommendedSteps.find((x) => x.unitCode === "ACCT");
    const regIdx = finalSteps.findIndex((x) => x.unitCode === "REG");
    const stepToInsert = {
      unitCode: "ACCT",
      deskLabel: acctSpec?.deskLabel || "Finance & Budget Concurrence (ACCT)",
      slaHours: acctSpec?.slaHours || 24,
    };
    if (regIdx >= 0) {
      finalSteps.splice(regIdx, 0, stepToInsert);
    } else {
      finalSteps.push(stepToInsert);
    }
    existingCodes.add("ACCT");
    injected.push("ACCT (Finance Concurrence)");
  }

  // Statutory Guardrail 2: Any expenditure > ₹15,000 MUST end with Registrar (REG) administrative sanction
  if (amt > 15000 && opts.availableUnitCodes.has("REG") && !existingCodes.has("REG")) {
    const regSpec = plan.recommendedSteps.find((x) => x.unitCode === "REG");
    finalSteps.push({
      unitCode: "REG",
      deskLabel: regSpec?.deskLabel || "Registrar Administrative Sanction (REG)",
      slaHours: regSpec?.slaHours || 36,
    });
    existingCodes.add("REG");
    injected.push("REG (Registrar Sanction)");
  }

  // Statutory Guardrail 3: GFR > ₹50,000 requires Technical/Quality scrutiny (SOE or IQAC)
  if (
    amt > 50000 &&
    !existingCodes.has("SOE") &&
    !existingCodes.has("IQAC") &&
    (opts.availableUnitCodes.has("IQAC") || opts.availableUnitCodes.has("SOE"))
  ) {
    const code = opts.availableUnitCodes.has("IQAC") ? "IQAC" : "SOE";
    finalSteps.unshift({
      unitCode: code,
      deskLabel:
        code === "IQAC"
          ? "IQAC Technical & GFR Utilization Scrutiny (IQAC)"
          : "School Dean Technical Scrutiny (SOE)",
      slaHours: 24,
    });
    injected.push(`${code} (GFR >₹50k Scrutiny)`);
  }

  const autoRoutedReason =
    injected.length > 0
      ? `${plan.gfrRuleCitation} · Auto-injected mandatory desk(s): ${injected.join(", ")}`
      : `Verified compliant with ${plan.gfrRuleCitation}`;

  return {
    finalSteps,
    dofpTier: plan.dofpTier,
    autoRoutedReason,
  };
}
