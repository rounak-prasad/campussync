import { prisma } from "@/lib/prisma";

export type ActivityType =
  | "CREATED"
  | "EDITED"
  | "CORRIGENDUM"
  | "ARCHIVED"
  | "CANCELLED"
  | "ACKNOWLEDGED"
  | "READINESS"
  | "REMINDER"
  | "ESCALATED"
  | "COMMENT"
  | "GUARDIAN" // Phase 4: the impact report attached to a draft/publish
  | "OVERRIDE" // Phase 4/5: acting despite a HIGH finding / unpromulgated rule — on the record
  | "REPRESENTATIVE"; // Phase 5: the Representative's cohort brief at a decision

/**
 * Append an entry to a notice's immutable activity log. Best-effort: a logging
 * failure must never break the underlying action.
 */
export async function logActivity(
  noticeId: string,
  type: ActivityType,
  message: string,
  actorName?: string | null
): Promise<void> {
  try {
    await prisma.noticeActivity.create({
      data: { noticeId, type, message, actorName: actorName ?? null },
    });
  } catch (err) {
    console.error("[activity] failed to log:", err);
  }
}
