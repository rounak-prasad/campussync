import { NextResponse } from "next/server";

import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { getPermissionUser } from "@/lib/permissions";
import { canActOnRequest, logRequestEvent } from "@/lib/requests";
import { notify } from "@/lib/notify";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const MAX_LENGTH = 4000;

/**
 * POST /api/requests/[id]/events — add a comment to a ticket's timeline.
 * Body: { body, visibility? }.
 *
 * The requester (student) may post PUBLIC replies on their own ticket. Staff
 * who can process the request (owning-unit members; the confidentiality wall
 * is enforced by `canActOnRequest`) may post PUBLIC replies or INTERNAL notes.
 * Posting a comment never changes the ticket's status.
 */
export async function POST(
  req: Request,
  { params }: { params: { id: string } }
) {
  const session = await auth();
  if (!session?.user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const { id: userId, role, name } = session.user;

  const request = await prisma.request.findUnique({
    where: { id: params.id },
    select: {
      id: true,
      ticketNo: true,
      requesterId: true,
      ownerUnitId: true,
      isConfidential: true,
      status: true,
    },
  });
  if (!request) {
    return NextResponse.json({ error: "Request not found" }, { status: 404 });
  }

  const isRequester = role === "STUDENT" && request.requesterId === userId;
  let isUnitActor = false;
  if (!isRequester) {
    const user = await getPermissionUser();
    isUnitActor = !!user && canActOnRequest(user, request);
  }
  if (!isRequester && !isUnitActor) {
    // Same answer as "not found" so ticket ids cannot be probed.
    return NextResponse.json({ error: "Request not found" }, { status: 404 });
  }

  if (request.status === "CLOSED" || request.status === "REJECTED") {
    return NextResponse.json({ error: "This request is closed" }, { status: 409 });
  }

  const body = await req.json().catch(() => ({}));
  const message = typeof body.body === "string" ? body.body.trim() : "";
  if (!message) {
    return NextResponse.json({ error: "Write a message first." }, { status: 400 });
  }
  if (message.length > MAX_LENGTH) {
    return NextResponse.json(
      { error: `Message is too long (max ${MAX_LENGTH} characters).` },
      { status: 400 }
    );
  }

  // Only staff can write internal notes; a student's reply is always public.
  const visibility =
    isUnitActor && body.visibility === "INTERNAL" ? "INTERNAL" : "PUBLIC";

  await logRequestEvent(prisma, request.id, {
    type: "COMMENT",
    message,
    actorName:
      request.isConfidential && isRequester ? "Student" : name ?? "User",
    actorRole: role,
    visibility,
  });

  // Tell the student when staff reply publicly (internal notes stay silent).
  if (isUnitActor && visibility === "PUBLIC") {
    await notify(
      request.requesterId,
      {
        title: `New reply on ${request.ticketNo}`,
        body: "The office handling your request posted an update.",
        url: `/student/requests/${request.id}`,
      },
      "ROUTINE"
    ).catch(() => {});
  }

  return NextResponse.json({ ok: true, visibility }, { status: 201 });
}
