import { NextResponse } from "next/server";

import { prisma } from "@/lib/prisma";
import { can, getPermissionUser } from "@/lib/permissions";
import {
  nextUnitRequestRef,
  serializeUnitRequest,
  unitRequestInclude,
  unitRequestVisibleWhere,
} from "@/lib/unit-requests";
import { unitLeadIds } from "@/lib/decisions";
import { notifyMany } from "@/lib/notify";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const bad = (error: string, status = 400) => NextResponse.json({ error }, { status });

// GET /api/unit-requests — every department request this user may see.
export async function GET() {
  const user = await getPermissionUser();
  if (!user) return bad("Unauthorized", 401);
  if (user.role === "STUDENT") return bad("Forbidden", 403);

  const rows = await prisma.unitRequest.findMany({
    where: unitRequestVisibleWhere(user),
    include: unitRequestInclude,
    orderBy: { updatedAt: "desc" },
    take: 300,
  });
  return NextResponse.json({ requests: rows.map((r) => serializeUnitRequest(r, user)) });
}

// POST /api/unit-requests — { fromUnitId, toUnitId, title, details, priority?, neededBy? }
export async function POST(req: Request) {
  const user = await getPermissionUser();
  if (!user) return bad("Unauthorized", 401);

  const body = await req.json().catch(() => ({}));
  const fromUnitId = typeof body.fromUnitId === "string" ? body.fromUnitId : "";
  const toUnitId = typeof body.toUnitId === "string" ? body.toUnitId : "";
  const title = typeof body.title === "string" ? body.title.trim() : "";
  const details = typeof body.details === "string" ? body.details.trim() : "";
  const priority = body.priority === "URGENT" ? "URGENT" : "NORMAL";

  if (!fromUnitId) return bad("Choose the unit you are asking on behalf of.");
  if (!can(user, "unitrequest.raise", { unit: { id: fromUnitId } })) {
    return bad("You can only raise a request on behalf of a unit you belong to.", 403);
  }
  if (!toUnitId) return bad("Choose the unit you are asking.");
  if (toUnitId === fromUnitId) return bad("Choose a different unit to ask.");
  if (title.length < 5 || title.length > 200) return bad("Give the request a title of 5 to 200 characters.");
  if (details.length < 10 || details.length > 6000) {
    return bad("Describe what you need (at least 10 characters).");
  }

  let neededBy: Date | null = null;
  if (body.neededBy) {
    neededBy = new Date(String(body.neededBy));
    if (Number.isNaN(neededBy.getTime())) return bad("The needed-by date is not valid.");
    if (neededBy.getTime() < Date.now() - 24 * 60 * 60 * 1000) {
      return bad("The needed-by date has already passed.");
    }
  }

  const units = await prisma.unit.findMany({
    where: { id: { in: [fromUnitId, toUnitId] }, isActive: true },
    select: { id: true, code: true },
  });
  if (units.length !== 2) return bad("One of the chosen units no longer exists.");
  const fromCode = units.find((u) => u.id === fromUnitId)!.code;

  const created = await prisma.$transaction(async (tx) =>
    tx.unitRequest.create({
      data: {
        refNo: await nextUnitRequestRef(tx),
        fromUnitId,
        toUnitId,
        raisedById: user.id,
        title,
        details,
        priority,
        neededBy,
      },
      include: unitRequestInclude,
    })
  );

  await notifyMany(
    (await unitLeadIds([toUnitId])).filter((id) => id !== user.id),
    {
      title: `${created.refNo}: ${fromCode} has asked your unit for something`,
      body: title,
      url: `/dashboard/unit-requests?open=${created.id}`,
    },
    priority === "URGENT" ? "HIGH" : "ROUTINE"
  ).catch(() => {});

  return NextResponse.json({ request: serializeUnitRequest(created, user) }, { status: 201 });
}
