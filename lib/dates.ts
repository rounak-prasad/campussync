// Pure, dependency-light date-conflict logic. No DB / React imports so it can
// be unit-tested and reused on both server and client.

export type DateKind = "DEADLINE" | "EVENT" | "PERIOD";

/** A date item extracted from a notice (by the AI agent) or from an explicit field. */
export interface DateEntryInput {
  label: string;
  start: string; // "YYYY-MM-DD"
  end?: string | null; // "YYYY-MM-DD" for ranges; null/undefined for single dates
  kind: DateKind;
  source?: string; // "content" | "attachment" | "deadline"
}

export interface ExistingNoticeDates {
  noticeId: string;
  noticeTitle: string;
  entries: DateEntryInput[];
}

export interface ConflictItem {
  noticeId: string;
  noticeTitle: string;
  candidateLabel: string;
  existingLabel: string;
  overlapStart: string; // ISO yyyy-mm-dd
  overlapEnd: string;
  description: string;
}

interface Normalized {
  label: string;
  kind: DateKind;
  startMs: number;
  endMs: number;
}

const DAY = 24 * 60 * 60 * 1000;

function parseDayStart(s: string): number | null {
  if (!s) return null;
  // Accept YYYY-MM-DD (optionally with time) — use UTC midnight for stable day math.
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(s.trim());
  if (!m) {
    const t = Date.parse(s);
    return Number.isNaN(t) ? null : t;
  }
  const ms = Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]), 0, 0, 0);
  return Number.isNaN(ms) ? null : ms;
}

export function toDayString(d: Date | string | null | undefined): string {
  if (!d) return "";
  const date = typeof d === "string" ? new Date(d) : d;
  if (Number.isNaN(date.getTime())) return "";
  return date.toISOString().slice(0, 10);
}

function normalize(e: DateEntryInput): Normalized | null {
  const startMs = parseDayStart(e.start);
  if (startMs === null) return null;
  let endMs = e.end ? parseDayStart(e.end) : startMs;
  if (endMs === null) endMs = startMs;
  // Treat each entry as spanning whole calendar days; end = end-of-day.
  if (endMs < startMs) {
    const t = endMs;
    endMs = startMs;
    // keep ordering sane
    void t;
  }
  return { label: e.label || "Date", kind: e.kind, startMs, endMs: endMs + (DAY - 1) };
}

const MONTHS = [
  "Jan", "Feb", "Mar", "Apr", "May", "Jun",
  "Jul", "Aug", "Sep", "Oct", "Nov", "Dec",
];

export function formatDay(ms: number): string {
  const d = new Date(ms);
  return `${String(d.getUTCDate()).padStart(2, "0")} ${MONTHS[d.getUTCMonth()]} ${d.getUTCFullYear()}`;
}

function formatRange(n: Normalized): string {
  const startDay = n.startMs;
  const endDay = n.endMs - (DAY - 1);
  if (startDay === endDay) return formatDay(startDay);
  return `${formatDay(startDay)} – ${formatDay(endDay)}`;
}

/** Find all overlaps between candidate date entries and existing notices' entries. */
export function computeConflicts(
  candidate: DateEntryInput[],
  existingNotices: ExistingNoticeDates[]
): ConflictItem[] {
  const cand = candidate
    .map(normalize)
    .filter((x): x is Normalized => x !== null);
  const conflicts: ConflictItem[] = [];

  for (const notice of existingNotices) {
    const ex = notice.entries
      .map(normalize)
      .filter((x): x is Normalized => x !== null);

    for (const c of cand) {
      for (const x of ex) {
        // Inclusive overlap test on day ranges.
        if (c.startMs <= x.endMs && x.startMs <= c.endMs) {
          const overlapStart = Math.max(c.startMs, x.startMs);
          const overlapEnd = Math.min(c.endMs, x.endMs);
          conflicts.push({
            noticeId: notice.noticeId,
            noticeTitle: notice.noticeTitle,
            candidateLabel: c.label,
            existingLabel: x.label,
            overlapStart: toDayString(new Date(overlapStart)),
            overlapEnd: toDayString(new Date(overlapEnd)),
            description: `“${c.label}” (${formatRange(c)}) overlaps “${x.label}” (${formatRange(x)})`,
          });
        }
      }
    }
  }

  // Cap to keep the warning readable.
  return conflicts.slice(0, 25);
}

/** Build a short, human-readable summary of why the notice conflicts. */
export function buildConflictSummary(conflicts: ConflictItem[]): string {
  if (conflicts.length === 0) return "";

  const byNotice = new Map<string, ConflictItem[]>();
  for (const c of conflicts) {
    const arr = byNotice.get(c.noticeTitle) ?? [];
    arr.push(c);
    byNotice.set(c.noticeTitle, arr);
  }

  const lines: string[] = [];
  for (const [title, items] of byNotice) {
    const detail = items
      .map((i) =>
        i.overlapStart === i.overlapEnd
          ? `${i.candidateLabel} clashes on ${formatDay(Date.parse(i.overlapStart + "T00:00:00Z"))}`
          : `${i.candidateLabel} overlaps ${formatDay(
              Date.parse(i.overlapStart + "T00:00:00Z")
            )} – ${formatDay(Date.parse(i.overlapEnd + "T00:00:00Z"))}`
      )
      .slice(0, 3)
      .join("; ");
    lines.push(`“${title}” → ${detail}`);
  }

  const noticeCount = byNotice.size;
  const header = `This notice's dates overlap with ${noticeCount} active notice${
    noticeCount === 1 ? "" : "s"
  }. Students would have to handle overlapping tasks at the same time:`;

  return `${header}\n` + lines.map((l) => `• ${l}`).join("\n");
}
