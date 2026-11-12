import { NextResponse } from "next/server";

import { prisma } from "@/lib/prisma";
import {
  can,
  canConcludeDecision,
  getPermissionUser,
  type PermissionUser,
} from "@/lib/permissions";
import {
  STANCES,
  decisionInclude,
  decisionVisibleWhere,
  parseActions,
  serializeDecision,
  unitLeadIds,
  type Stance,
} from "@/lib/decisions";
import { notify, notifyMany } from "@/lib/notify";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const bad = (error: string, status = 400) => NextResponse.json({ error }, { status });

/** Load a decision only if this user is allowed to see it. */
async function loadVisible(id: string, user: PermissionUser) {
  return prisma.decision.findFirst({
    where: { AND: [{ id }, decisionVisibleWhere(user)] },
    include: decisionInclude,
  });
}

// GET /api/decisions/[id]
export async function GET(_req: Request, { params }: { params: { id: string } }) {
  const user = await getPermissionUser();
  if (!user) return bad("Unauthorized", 401);
  if (user.role === "STUDENT") return bad("Forbidden", 403);

  const decision = await loadVisible(params.id, user);
  if (!decision) return bad("Decision not found", 404);
  return NextResponse.json({ decision: serializeDecision(decision, user) });
}

/**
 * POST /api/decisions/[id] — { action, ... }
 *   respond        { unitId, stance, note? }       a unit's Head/Deputy records its position
 *   comment        { body }                         discussion
 *   conclude       { outcome, resolution, actions?} DECIDED or REJECTED, with action items
 *   withdraw       {}                               the person who raised it takes it back
 *   addAction      { title, ownerUnitId, dueDate? } after a decision
 *   completeAction { actionId, note }               the owning unit reports what it did
 *   reopenAction   { actionId }                     undo a completion
 */
export async function POST(req: Request, { params }: { params: { id: string } }) {
  const user = await getPermissionUser();
  if (!user) return bad("Unauthorized", 401);
  if (user.role === "STUDENT") return bad("Forbidden", 403);

  const decision = await loadVisible(params.id, user);
  if (!decision) return bad("Decision not found", 404);

  const body = await req.json().catch(() => ({}));
  const action = String(body.action || "");
  const actor = user.name ?? "User";
  const open = decision.status === "OPEN";
  const link = `/dashboard/decisions?open=${decision.id}`;
  const done = async () => {
    const fresh = await loadVisible(decision.id, user);
    return NextResponse.json({ decision: fresh ? serializeDecision(fresh, user) : null });
  };

  switch (action) {
    case "respond": {
      if (!open) return bad("This matter is already closed.", 409);
      const unitId = String(body.unitId || "");
      const stance = String(body.stance || "") as Stance;
      const note = typeof body.note === "string" ? body.note.trim().slice(0, 2000) : "";
      const row = decision.units.find((u) => u.unitId === unitId);
      if (!row) return bad("That unit was not asked to weigh in.");
      if (!STANCES.includes(stance)) return bad("Choose Agree, Object or Abstain.");
      if (!can(user, "decision.respond", { unit: { id: unitId } })) {
        return bad("Only the Head or a Deputy of that unit can record its position.", 403);
      }
      if (stance === "OBJECT" && note.length < 5) {
        return bad("An objection needs a reason, so the others can address it.");
      }
      await prisma.decisionUnit.update({
        where: { id: row.id },
        data: { stance, note: note || null, respondedByName: actor, respondedAt: new Date() },
      });
      await prisma.decision.update({ where: { id: decision.id }, data: { updatedAt: new Date() } });
      if (decision.raisedById !== user.id) {
        await notify(
          decision.raisedById,
          {
            title: `${decision.refNo}: ${row.unit.code} ${stance === "AGREE" ? "agrees" : stance === "OBJECT" ? "objects" : "abstains"}`,
            body: note || `${row.unit.name} recorded its position on "${decision.title}".`,
            url: link,
          },
          "ROUTINE"
        ).catch(() => {});
      }
      return done();
    }

    case "comment": {
      if (!open) return bad("This matter is already closed.", 409);
      if (user.role === "SUPER_ADMIN") return bad("The platform administrator does not take part in decisions.", 403);
      const text = typeof body.body === "string" ? body.body.trim() : "";
      if (!text) return bad("Write a comment first.");
      if (text.length > 4000) return bad("Comment is too long (4000 characters at most).");
      await prisma.decisionComment.create({
        data: { decisionId: decision.id, authorId: user.id, authorName: actor, body: text },
      });
      await prisma.decision.update({ where: { id: decision.id }, data: { updatedAt: new Date() } });
      return done();
    }

    case "conclude": {
      if (!open) return bad("This matter is already closed.", 409);
      const outcome = body.outcome === "REJECTED" ? "REJECTED" : body.outcome === "DECIDED" ? "DECIDED" : "";
      if (!outcome) return bad("Choose whether the matter is decided or not taken forward.");
      const resolution = typeof body.resolution === "string" ? body.resolution.trim() : "";
      if (resolution.length < 10) return bad("Write the resolution: what was decided and why (at least 10 characters).");
      if (resolution.length > 8000) return bad("Resolution is too long.");

      if (
        !canConcludeDecision(user, {
          originUnitId: decision.originUnitId,
          stances: decision.units.map((u) => u.stance),
        })
      ) {
        const pending = decision.units.filter((u) => u.stance === "PENDING").map((u) => u.unit.code);
        const objecting = decision.units.filter((u) => u.stance === "OBJECT").map((u) => u.unit.code);
        return bad(
          objecting.length
            ? `${objecting.join(", ")} objected, so only Leadership can conclude this matter.`
            : pending.length
              ? `Waiting for a position from ${pending.join(", ")}. Only Leadership can conclude before then.`
              : "Only Leadership or the Head of the raising unit can conclude this matter.",
          403
        );
      }

      let actions: { title: string; ownerUnitId: string; dueDate: Date | null }[] = [];
      if (outcome === "DECIDED") {
        const activeUnits = await prisma.unit.findMany({ where: { isActive: true }, select: { id: true } });
        const parsed = parseActions(body.actions, new Set(activeUnits.map((u) => u.id)));
        if (typeof parsed === "string") return bad(parsed);
        actions = parsed;
      }

      await prisma.decision.update({
        where: { id: decision.id },
        data: {
          status: outcome,
          resolution,
          decidedById: user.id,
          decidedAt: new Date(),
          actions: { create: actions },
        },
      });

      const everyone = new Set<string>([
        decision.raisedById,
        ...(await unitLeadIds([
          decision.originUnitId,
          ...decision.units.map((u) => u.unitId),
          ...actions.map((a) => a.ownerUnitId),
        ])),
      ]);
      everyone.delete(user.id);
      await notifyMany(
        Array.from(everyone),
        {
          title: `${decision.refNo} ${outcome === "DECIDED" ? "decided" : "not taken forward"}`,
          body:
            `"${decision.title}" — ${resolution.slice(0, 300)}` +
            (actions.length ? ` (${actions.length} action item(s) assigned.)` : ""),
          url: link,
        },
        "ROUTINE"
      ).catch(() => {});
      return done();
    }

    case "withdraw": {
      if (!open) return bad("This matter is already closed.", 409);
      if (decision.raisedById !== user.id) return bad("Only the person who raised it can withdraw it.", 403);
      await prisma.decision.update({
        where: { id: decision.id },
        data: { status: "WITHDRAWN", decidedById: user.id, decidedAt: new Date() },
      });
      return done();
    }

    case "addAction": {
      if (decision.status !== "DECIDED") return bad("Action items belong to a decided matter.", 409);
      const mayManage =
        user.role === "LEADERSHIP" ||
        can(user, "decision.conclude", { unit: { id: decision.originUnitId } });
      if (!mayManage) return bad("Only Leadership or the Head of the raising unit can add action items.", 403);
      const activeUnits = await prisma.unit.findMany({ where: { isActive: true }, select: { id: true } });
      const parsed = parseActions([body], new Set(activeUnits.map((u) => u.id)));
      if (typeof parsed === "string") return bad(parsed);
      if (parsed.length === 0) return bad("Describe the action and choose the unit responsible.");
      await prisma.decisionAction.create({ data: { decisionId: decision.id, ...parsed[0] } });
      await prisma.decision.update({ where: { id: decision.id }, data: { updatedAt: new Date() } });
      await notifyMany(
        (await unitLeadIds([parsed[0].ownerUnitId])).filter((id) => id !== user.id),
        {
          title: `${decision.refNo}: action assigned to your unit`,
          body: parsed[0].title,
          url: link,
        },
        "ROUTINE"
      ).catch(() => {});
      return done();
    }

    case "completeAction":
    case "reopenAction": {
      if (decision.status !== "DECIDED") return bad("This matter has no open actions.", 409);
      const item = decision.actions.find((a) => a.id === String(body.actionId || ""));
      if (!item) return bad("Action item not found.", 404);
      if (!can(user, "decision.act", { unit: { id: item.ownerUnitId } })) {
        return bad(`Only members of ${item.ownerUnit.code} can report on this action.`, 403);
      }
      if (action === "completeAction") {
        if (item.status === "DONE") return bad("This action is already reported done.", 409);
        const note = typeof body.note === "string" ? body.note.trim().slice(0, 2000) : "";
        if (note.length < 5) return bad("Say briefly what was done — this becomes the action taken report.");
        await prisma.decisionAction.update({
          where: { id: item.id },
          data: { status: "DONE", completionNote: note, completedByName: actor, completedAt: new Date() },
        });
        if (decision.raisedById !== user.id) {
          await notify(
            decision.raisedById,
            {
              title: `${decision.refNo}: ${item.ownerUnit.code} completed an action`,
              body: `${item.title} — ${note.slice(0, 300)}`,
              url: link,
            },
            "ROUTINE"
          ).catch(() => {});
        }
      } else {
        if (item.status !== "DONE") return bad("This action is still open.", 409);
        await prisma.decisionAction.update({
          where: { id: item.id },
          data: { status: "OPEN", completionNote: null, completedByName: null, completedAt: null },
        });
      }
      await prisma.decision.update({ where: { id: decision.id }, data: { updatedAt: new Date() } });
      return done();
    }

    default:
      return bad("Unknown action");
  }
}
