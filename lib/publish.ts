import { prisma } from "@/lib/prisma";
import { triggerPusher } from "@/lib/pusher-server";
import { channels, events } from "@/lib/realtime";
import { sendNoticeAlert } from "@/lib/mailer";
import { notifyMany } from "@/lib/notify";
import { studentsTargetedByNotice } from "@/lib/awareness";
import { logActivity } from "@/lib/activity";

/**
 * Publish a DRAFT/SCHEDULED notice: flip it ACTIVE and fire the same side effects
 * a "publish now" creation does — Pusher, unit emails, multi-channel student &
 * staff notifications (Phase 7c), the AI implicit-target reminder, and an
 * activity-log entry. Used by manual publish and the scheduled-publish cron.
 */
export async function publishNotice(
  noticeId: string,
  actorName?: string | null
): Promise<boolean> {
  const notice = await prisma.notice.findUnique({
    where: { id: noticeId },
    include: { targets: { include: { unit: true } } },
  });
  if (!notice) return false;

  await prisma.notice.update({
    where: { id: noticeId },
    data: { status: "ACTIVE", publishAt: null },
  });

  const payload = {
    noticeId: notice.id,
    title: notice.title,
    priority: notice.priority,
    deadline: notice.deadline ? notice.deadline.toISOString() : null,
  };

  await Promise.all(
    notice.targets.map((t) =>
      triggerPusher(channels.unit(t.unitId), events.newNotice, payload)
    )
  );

  await Promise.all(
    notice.targets.map((t) =>
      sendNoticeAlert(t.unit.email, {
        id: notice.id,
        title: notice.title,
        content: notice.content,
        priority: notice.priority,
        deadline: notice.deadline,
      })
    )
  );

  // Phase 7c — Multi-channel reach: notify targeted unit staff and (if public)
  // the targeted student cohorts via their opted-in channels (Push/SMS/WhatsApp).
  const importance =
    notice.priority === "URGENT" || notice.priority === "HIGH"
      ? "HIGH"
      : "ROUTINE";
  const unitMembers = await prisma.membership.findMany({
    where: { unitId: { in: notice.targets.map((t) => t.unitId) } },
    select: { userId: true },
  });
  const staffIds = Array.from(new Set(unitMembers.map((m) => m.userId)));
  if (staffIds.length > 0) {
    await notifyMany(
      staffIds,
      {
        title: `Action Required: ${notice.title}`,
        body: notice.content.slice(0, 180),
        url: `/notices/${notice.id}`,
      },
      importance
    ).catch(() => {});
  }

  if (notice.isPublic) {
    const studentIds = await studentsTargetedByNotice(notice.id).catch(
      () => [] as string[]
    );
    if (studentIds.length > 0) {
      await notifyMany(
        studentIds,
        {
          title: `New Notice: ${notice.title}`,
          body: notice.content.slice(0, 180),
          url: "/student",
        },
        "HIGH"
      ).catch(() => {});
    }

    const agentUrl = process.env.AI_AGENT_URL;
    if (agentUrl) {
      const allUnits = await prisma.unit.findMany({
        where: { isActive: true },
        select: { id: true, name: true, description: true, email: true },
      });
      fetch(`${agentUrl}/analyze-notice`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          noticeId: notice.id,
          title: notice.title,
          content: notice.content,
          priority: notice.priority,
          deadline: notice.deadline ? notice.deadline.toISOString() : null,
          targetedDeptIds: notice.targets.map((t) => t.unitId),
          allDepts: allUnits,
        }),
      }).catch(() => {});
    }
  }

  await logActivity(
    notice.id,
    "CREATED",
    `Notice published to ${notice.targets.length} unit(s)${
      notice.isPublic ? " (public)" : ""
    }.`,
    actorName
  );
  return true;
}
