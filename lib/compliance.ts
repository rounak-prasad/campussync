// Shared reasons for the student "I can't comply" hardship signal.
// Pure constants — safe to import on both client and server.

export const COMPLIANCE_REASONS = [
  { value: "TRAVEL_TICKETS", label: "Can't get travel tickets in time" },
  { value: "DISTANCE", label: "Too far — not enough notice to travel" },
  { value: "FINANCIAL", label: "Financial constraints" },
  { value: "HEALTH", label: "Health / medical reason" },
  { value: "COMMITMENTS", label: "Clashes with exams / other commitments" },
  { value: "OTHER", label: "Other" },
] as const;

export type ComplianceReasonValue = (typeof COMPLIANCE_REASONS)[number]["value"];

export const COMPLIANCE_REASON_VALUES: string[] = COMPLIANCE_REASONS.map(
  (r) => r.value
);

export function complianceReasonLabel(value: string): string {
  return COMPLIANCE_REASONS.find((r) => r.value === value)?.label ?? value;
}

// ── Deep-research verifier verdicts ─────────────────────────────────────────
export const VERDICT_META: Record<
  string,
  { label: string; className: string }
> = {
  PENDING: {
    label: "Verifying…",
    className:
      "bg-slate-100 text-slate-600 border-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700",
  },
  VERIFIED: {
    label: "✅ Verified genuine",
    className:
      "bg-green-100 text-green-700 border-green-200 dark:bg-green-950 dark:text-green-300 dark:border-green-900",
  },
  PLAUSIBLE: {
    label: "🟦 Plausible",
    className:
      "bg-blue-100 text-blue-700 border-blue-200 dark:bg-blue-950 dark:text-blue-300 dark:border-blue-900",
  },
  UNVERIFIABLE: {
    label: "🟡 Unverifiable",
    className:
      "bg-amber-100 text-amber-800 border-amber-200 dark:bg-amber-950 dark:text-amber-300 dark:border-amber-900",
  },
  LIKELY_FALSE: {
    label: "🔴 Likely false",
    className:
      "bg-red-100 text-red-700 border-red-200 dark:bg-red-950 dark:text-red-300 dark:border-red-900",
  },
  IGNORE: {
    label: "⬜ Can be ignored",
    className:
      "bg-slate-200 text-slate-600 border-slate-300 dark:bg-slate-800 dark:text-slate-400 dark:border-slate-700",
  },
  ERROR: {
    label: "Check failed",
    className:
      "bg-slate-100 text-slate-500 border-slate-200 dark:bg-slate-800 dark:text-slate-400 dark:border-slate-700",
  },
};

export function verdictMeta(status: string | null | undefined) {
  return VERDICT_META[status || "PENDING"] ?? VERDICT_META.PENDING;
}

