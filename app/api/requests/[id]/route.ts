import { NextResponse } from "next/server";

import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import {
  can,
  getPermissionUser,
  sodFlaggedTypes,
} from "@/lib/permissions";
import { logRequestEvent, resumeFromStudentHold } from "@/lib/requests";
import { notify } from "@/lib/notify";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

function forbid(reason: string) {
  return NextResponse.json({ error: reason }, { status: 403 });
}

/**
 * PATCH /api/requests/[id] — the deterministic lifecycle (Part 2 §3),
 * authorized by the Part-3 capability layer (§6) and wired to Phase 7c
 * multi-channel student notifications.
 */
export async function PATCH(
  req: Request,
  { params }: { params: { id: string } }
) {
  const session = await auth();
  if (!session?.user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const { id: userId, role, name } = session.user;
  const actorName = name ?? "User";

  const request = await prisma.request.findUnique({
    where: { id: params.id },
    include: {
      ownerUnit: { select: { id: true, name: true } },
      type: { select: { name: true, code: true, isOfficialRecord: true } },
    },
  });
  if (!request) {
    return NextResponse.json({ error: "Request not found" }, { status: 404 });
  }

  const body = await req.json().catch(() => ({}));
  const action = String(body.action || "");
  const terminal = request.status === "CLOSED" || request.status === "REJECTED";

  // ----- Student actions: confirm / reopen (requester-owned, §5) -----------
  if (action === "confirm" || action === "reopen") {
    if (role !== "STUDENT" || request.requesterId !== userId) {
      return forbid("Only the requester can do this");
    }
    if (request.status !== "RESOLVED") {
      return NextResponse.json(
        { error: "This request is not awaiting your confirmation" },
        { status: 409 }
      );
    }
    if (action === "confirm") {
      await prisma.request.update({
        where: { id: request.id },
        data: { status: "CLOSED", closedAt: new Date() },
      });
      await logRequestEvent(prisma, request.id, {
        type: "STATUS_CHANGE",
        message: "Student confirmed the resolution — request closed.",
        actorName,
        actorRole: role,
      });
      return NextResponse.json({ ok: true, status: "CLOSED" });
    }
    const note = typeof body.note === "string" ? body.note.trim().slice(0, 500) : "";
    await prisma.request.update({
      where: { id: request.id },
      data: { status: "IN_PROGRESS", resolvedAt: null },
    });
    await logRequestEvent(prisma, request.id, {
      type: "STATUS_CHANGE",
      message: `Student reopened the request${note ? ` — “${note}”` : ""}.`,
      actorName,
      actorRole: role,
    });
    return NextResponse.json({ ok: true, status: "IN_PROGRESS" });
  }

  // ----- Capability-gated actions (§6) --------------------------------------
  const user = await getPermissionUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const ctx = {
    request: {
      ownerUnitId: request.ownerUnitId,
      isConfidential: request.isConfidential,
    },
  };

  if (terminal) {
    return NextResponse.json(
      { error: "This request is closed" },
      { status: 409 }
    );
  }

  const ticketUrl = `/student/requests/${request.id}`;

  switch (action) {
    case "pickup": {
      if (!can(user, "request.process", ctx)) {
        return forbid("You don't have permission to process this request.");
      }
      if (request.status !== "SUBMITTED") {
        return NextResponse.json(
          { error: "Only submitted requests can be picked up" },
          { status: 409 }
        );
      }
      await prisma.request.update({
        where: { id: request.id },
        data: {
          status: "IN_PROGRESS",
          assigneeId: request.assigneeId ?? userId,
          processedById: request.processedById ?? userId,
        },
      });
      const msg = `Picked up by ${actorName} (${request.ownerUnit.name}) — in progress.`;
      await logRequestEvent(prisma, request.id, {
        type: "STATUS_CHANGE",
        message: msg,
        actorName,
        actorRole: role,
      });
      await notify(
        request.requesterId,
        { title: `Ticket ${request.ticketNo} In Progress`, body: msg, url: ticketUrl },
        "ROUTINE"
      ).catch(() => {});
      return NextResponse.json({ ok: true, status: "IN_PROGRESS" });
    }

    case "assign": {
      if (!can(user, "request.assign", ctx)) {
        return forbid("Assigning needs Deputy/Head authority in the owning unit.");
      }
      const assigneeId = String(body.assigneeId || "");
      if (!assigneeId) {
        return NextResponse.json({ error: "assigneeId is required" }, { status: 400 });
      }
      const member = await prisma.membership.findUnique({
        where: { userId_unitId: { userId: assigneeId, unitId: request.ownerUnitId } },
        include: { user: { select: { name: true } } },
      });
      if (!member) {
        return NextResponse.json(
          { error: "Assignee must be a member of the owning unit" },
          { status: 400 }
        );
      }
      const fromSubmitted = request.status === "SUBMITTED";
      await prisma.request.update({
        where: { id: request.id },
        data: {
          assigneeId,
          status: fromSubmitted ? "IN_PROGRESS" : request.status,
          processedById:
            request.processedById ?? (fromSubmitted ? assigneeId : null),
        },
      });
      await logRequestEvent(prisma, request.id, {
        type: "ASSIGNED",
        message: `Assigned to ${member.user.name}.`,
        actorName,
        actorRole: role,
      });
      return NextResponse.json({ ok: true });
    }

    case "hold": {
      if (!can(user, "request.process", ctx)) {
        return forbid("You don't have permission to process this request.");
      }
      if (request.status !== "IN_PROGRESS" && request.status !== "SUBMITTED") {
        return NextResponse.json(
          { error: "Only an active request can be put on hold" },
          { status: 409 }
        );
      }
      const note = typeof body.note === "string" ? body.note.trim().slice(0, 500) : "";
      const blockedByUnitId =
        typeof body.blockedByUnitId === "string" && body.blockedByUnitId
          ? body.blockedByUnitId
          : null;

      if (blockedByUnitId) {
        const blocker = await prisma.unit.findUnique({
          where: { id: blockedByUnitId },
          select: { id: true, name: true },
        });
        if (!blocker) {
          return NextResponse.json({ error: "Blocking unit not found" }, { status: 404 });
        }
        await prisma.request.update({
          where: { id: request.id },
          data: { status: "ON_HOLD", blockedByUnitId },
        });
        const msg = `Blocked — waiting on ${blocker.name}${note ? `: ${note}` : "."}`;
        await logRequestEvent(prisma, request.id, {
          type: "BLOCKED",
          message: msg,
          actorName,
          actorRole: role,
        });
        await notify(
          request.requesterId,
          { title: `Ticket ${request.ticketNo} Blocked on Prerequisite Unit`, body: msg, url: ticketUrl },
          "ROUTINE"
        ).catch(() => {});
        return NextResponse.json({ ok: true, status: "ON_HOLD" });
      }

      await prisma.request.update({
        where: { id: request.id },
        data: { status: "ON_HOLD", blockedByUnitId: null, heldSince: new Date() },
      });
      const msg = `On hold — waiting on the student${note ? `: ${note}` : "."} (SLA clock paused)`;
      await logRequestEvent(prisma, request.id, {
        type: "STATUS_CHANGE",
        message: msg,
        actorName,
        actorRole: role,
      });
      await notify(
        request.requesterId,
        { title: `Action Needed on Ticket ${request.ticketNo}`, body: msg, url: ticketUrl },
        "HIGH"
      ).catch(() => {});
      return NextResponse.json({ ok: true, status: "ON_HOLD" });
    }

    case "unblock": {
      if (!can(user, "request.process", ctx)) {
        return forbid("You don't have permission to process this request.");
      }
      if (request.status !== "ON_HOLD") {
        return NextResponse.json({ error: "Request is not on hold" }, { status: 409 });
      }
      const wasBlockedOnUnit = Boolean(request.blockedByUnitId);
      const resumed = resumeFromStudentHold(request);
      await prisma.request.update({
        where: { id: request.id },
        data: {
          status: "IN_PROGRESS",
          blockedByUnitId: null,
          heldMs: resumed.heldMs,
          heldSince: null,
          slaDueAt: resumed.slaDueAt,
        },
      });
      const msg = wasBlockedOnUnit
        ? "Unblocked — prerequisite cleared, back in progress."
        : "Back in progress (SLA clock resumed).";
      await logRequestEvent(prisma, request.id, {
        type: wasBlockedOnUnit ? "UNBLOCKED" : "STATUS_CHANGE",
        message: msg,
        actorName,
        actorRole: role,
      });
      return NextResponse.json({ ok: true, status: "IN_PROGRESS" });
    }

    case "resolve": {
      if (!can(user, "request.resolve", ctx)) {
        return forbid("Resolving needs Deputy/Head (or committee) authority in the owning unit.");
      }
      if (request.type.isOfficialRecord && !can(user, "record.release", ctx)) {
        return forbid("Official records require approver sign-off (record.release).");
      }
      if (
        sodFlaggedTypes().has(request.type.code) &&
        request.processedById &&
        request.processedById === userId
      ) {
        return forbid(
          "Separation of duties: the person who processed this request cannot also resolve it."
        );
      }
      if (request.status !== "IN_PROGRESS" && request.status !== "ON_HOLD") {
        return NextResponse.json(
          { error: "Only an active request can be resolved" },
          { status: 409 }
        );
      }
      const note = typeof body.note === "string" ? body.note.trim().slice(0, 1000) : "";
      const resumed = resumeFromStudentHold(request);
      await prisma.request.update({
        where: { id: request.id },
        data: {
          status: "RESOLVED",
          resolvedAt: new Date(),
          blockedByUnitId: null,
          heldMs: resumed.heldMs,
          heldSince: null,
        },
      });
      const msg = `Marked resolved by ${request.ownerUnit.name}${
        note ? ` — “${note}”` : ""
      }. Awaiting your confirmation (auto-closes if no response).`;
      await logRequestEvent(prisma, request.id, {
        type: "STATUS_CHANGE",
        message: msg,
        actorName,
        actorRole: role,
      });
      await notify(
        request.requesterId,
        { title: `Ticket ${request.ticketNo} Resolved`, body: msg, url: ticketUrl },
        "HIGH"
      ).catch(() => {});
      return NextResponse.json({ ok: true, status: "RESOLVED" });
    }

    case "reject": {
      if (!can(user, "request.reject", ctx)) {
        return forbid("Rejecting needs Head (or leadership) authority in the owning unit.");
      }
      const reason =
        typeof body.reason === "string" ? body.reason.trim().slice(0, 1000) : "";
      if (!reason) {
        return NextResponse.json(
          { error: "A reason is required to reject a request" },
          { status: 400 }
        );
      }
      await prisma.request.update({
        where: { id: request.id },
        data: { status: "REJECTED", closedAt: new Date() },
      });
      const msg = `Rejected by ${request.ownerUnit.name} — ${reason}`;
      await logRequestEvent(prisma, request.id, {
        type: "STATUS_CHANGE",
        message: msg,
        actorName,
        actorRole: role,
      });
      await notify(
        request.requesterId,
        { title: `Ticket ${request.ticketNo} Update`, body: msg, url: ticketUrl },
        "HIGH"
      ).catch(() => {});
      return NextResponse.json({ ok: true, status: "REJECTED" });
    }

    case "reroute": {
      if (!can(user, "request.reroute", ctx)) {
        return forbid("Rerouting needs Head (or leadership) authority in the owning unit.");
      }
      const ownerUnitId = String(body.ownerUnitId || "");
      if (!ownerUnitId || ownerUnitId === request.ownerUnitId) {
        return NextResponse.json({ error: "Pick a different unit" }, { status: 400 });
      }
      const target = await prisma.unit.findUnique({
        where: { id: ownerUnitId },
        select: { id: true, name: true, type: true, isActive: true },
      });
      if (!target || !target.isActive) {
        return NextResponse.json({ error: "Target unit not found" }, { status: 404 });
      }
      if (request.isConfidential && target.type !== "STATUTORY_COMMITTEE") {
        return forbid(
          "A confidential request cannot be rerouted to a non-committee unit."
        );
      }
      await prisma.request.update({
        where: { id: request.id },
        data: { ownerUnitId, assigneeId: null },
      });
      const msg = `Rerouted from ${request.ownerUnit.name} to ${target.name}. The SLA clock keeps running.`;
      await logRequestEvent(prisma, request.id, {
        type: "REROUTED",
        message: msg,
        actorName,
        actorRole: role,
      });
      await notify(
        request.requesterId,
        { title: `Ticket ${request.ticketNo} Rerouted`, body: msg, url: ticketUrl },
        "ROUTINE"
      ).catch(() => {});
      return NextResponse.json({ ok: true });
    }

    default:
      return NextResponse.json({ error: "Unknown action" }, { status: 400 });
  }
}
