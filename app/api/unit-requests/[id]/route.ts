import { NextResponse } from "next/server";

import { prisma } from "@/lib/prisma";
import { getPermissionUser, type PermissionUser } from "@/lib/permissions";
import {
  serializeUnitRequest,
  unitRequestInclude,
  unitRequestPowers,
  unitRequestVisibleWhere,
} from "@/lib/unit-requests";
import { unitLeadIds } from "@/lib/decisions";
import { notify, notifyMany } from "@/lib/notify";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const bad = (error: string, status = 400) => NextResponse.json({ error }, { status });

async function loadVisible(id: string, user: PermissionUser) {
  return prisma.unitRequest.findFirst({
    where: { AND: [{ id }, unitRequestVisibleWhere(user)] },
    include: unitRequestInclude,
  });
}

// GET /api/unit-requests/[id]
export async function GET(_req: Request, { params }: { params: { id: string } }) {
  const user = await getPermissionUser();
  if (!user) return bad("Unauthorized", 401);
  if (user.role === "STUDENT") return bad("Forbidden", 403);
  const row = await loadVisible(params.id, user);
  if (!row) return bad("Request not found", 404);
  return NextResponse.json({ request: serializeUnitRequest(row, user) });
}

/**
 * POST /api/unit-requests/[id] — { action, note? }
 *   Receiving unit:  start | complete (note) | decline (note; Head or Deputy)
 *   Asking unit:     confirm | reopen (note) | cancel
 *   Either side:     message (note)
 */
export async function POST(req: Request, { params }: { params: { id: string } }) {
  const user = await getPermissionUser();
  if (!user) return bad("Unauthorized", 401);
  if (user.role === "STUDENT") return bad("Forbidden", 403);

  const row = await loadVisible(params.id, user);
  if (!row) return bad("Request not found", 404);

  const body = await req.json().catch(() => ({}));
  const action = String(body.action || "");
  const note = typeof body.note === "string" ? body.note.trim().slice(0, 4000) : "";
  const powers = unitRequestPowers(row, user);
  const actor = user.name ?? "User";
  const link = `/dashboard/unit-requests?open=${row.id}`;
  const needNote = (what: string) => (note.length < 5 ? bad(what) : null);

  // The side the actor speaks for (the receiving unit wins for a member of both).
  const actorUnit = powers.inTo ? row.toUnit.code : powers.inFrom ? row.fromUnit.code : null;
  const log = (kind: "MESSAGE" | "STATUS", text: string) =>
    prisma.unitRequestMessage.create({
      data: { requestId: row.id, authorName: actor, unitCode: actorUnit, kind, body: text },
    });
  const tellRaiser = (title: string, text: string) =>
    row.raisedById === user.id
      ? Promise.resolve()
      : notify(row.raisedById, { title, body: text, url: link }, "ROUTINE")
          .then(() => undefined)
          .catch(() => undefined);
  const tellReceivers = async (title: string, text: string) =>
    notifyMany(
      (await unitLeadIds([row.toUnitId])).filter((id) => id !== user.id),
      { title, body: text, url: link },
      "ROUTINE"
    ).catch(() => undefined);

  switch (action) {
    case "start": {
      if (!powers.start) return bad(`Only members of ${row.toUnit.code} can pick up a request that is still open.`, 403);
      await prisma.unitRequest.update({
        where: { id: row.id },
        data: { status: "IN_PROGRESS", handledByName: actor },
      });
      await log("STATUS", `${actor} picked this up.`);
      await tellRaiser(`${row.refNo}: ${row.toUnit.code} is working on it`, row.title);
      break;
    }
    case "complete": {
      if (!powers.complete) return bad(`Only members of ${row.toUnit.code} can complete an open request.`, 403);
      const missing = needNote("Say what was done, so the asking unit can check it.");
      if (missing) return missing;
      await prisma.unitRequest.update({
        where: { id: row.id },
        data: { status: "DONE", outcomeNote: note, handledByName: row.handledByName ?? actor },
      });
      await log("STATUS", `Marked done: ${note}`);
      await tellRaiser(`${row.refNo}: ${row.toUnit.code} says it is done`, note.slice(0, 300));
      break;
    }
    case "decline": {
      if (!powers.decline) {
        return bad(`Only the Head or a Deputy of ${row.toUnit.code} can decline, and only before work starts.`, 403);
      }
      const missing = needNote("Give a reason, so the asking unit can find another way.");
      if (missing) return missing;
      await prisma.unitRequest.update({
        where: { id: row.id },
        data: { status: "DECLINED", outcomeNote: note, closedAt: new Date() },
      });
      await log("STATUS", `Declined: ${note}`);
      await tellRaiser(`${row.refNo}: declined by ${row.toUnit.code}`, note.slice(0, 300));
      break;
    }
    case "confirm": {
      if (!powers.confirm) return bad(`Only ${row.fromUnit.code} can confirm, once the work is marked done.`, 403);
      await prisma.unitRequest.update({
        where: { id: row.id },
        data: { status: "CLOSED", closedAt: new Date() },
      });
      await log("STATUS", `${actor} confirmed and closed this request.`);
      await tellReceivers(`${row.refNo}: confirmed by ${row.fromUnit.code}`, row.title);
      break;
    }
    case "reopen": {
      if (!powers.reopen) return bad(`Only ${row.fromUnit.code} can reopen, once the work is marked done.`, 403);
      const missing = needNote("Say what is still missing.");
      if (missing) return missing;
      await prisma.unitRequest.update({ where: { id: row.id }, data: { status: "IN_PROGRESS" } });
      await log("STATUS", `Reopened: ${note}`);
      await tellReceivers(`${row.refNo}: reopened by ${row.fromUnit.code}`, note.slice(0, 300));
      break;
    }
    case "cancel": {
      if (!powers.cancel) return bad(`Only ${row.fromUnit.code} can cancel a request that is still open.`, 403);
      await prisma.unitRequest.update({
        where: { id: row.id },
        data: { status: "CANCELLED", closedAt: new Date() },
      });
      await log("STATUS", `${actor} cancelled this request.${note ? ` ${note}` : ""}`);
      await tellReceivers(`${row.refNo}: cancelled by ${row.fromUnit.code}`, row.title);
      break;
    }
    case "message": {
      if (!powers.message) return bad("You cannot reply on this request.", 403);
      if (!note) return bad("Write a message first.");
      await log("MESSAGE", note);
      await prisma.unitRequest.update({ where: { id: row.id }, data: { updatedAt: new Date() } });
      if (powers.inTo) await tellRaiser(`${row.refNo}: reply from ${row.toUnit.code}`, note.slice(0, 300));
      else await tellReceivers(`${row.refNo}: reply from ${row.fromUnit.code}`, note.slice(0, 300));
      break;
    }
    default:
      return bad("Unknown action");
  }

  const fresh = await loadVisible(row.id, user);
  return NextResponse.json({ request: fresh ? serializeUnitRequest(fresh, user) : null });
}
