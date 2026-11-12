import { NextResponse } from "next/server";

import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { fileResponse } from "@/lib/file-response";
import { getUserMemberships } from "@/lib/units";
import { requestAccessWhere } from "@/lib/requests";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

// GET /api/request-attachments/[id] — stream a ticket attachment.
// Access mirrors the request access model (spec §5): the requester, owning-unit
// members, and (for non-confidential tickets) leadership / super admin.
export async function GET(
  _req: Request,
  { params }: { params: { id: string } }
) {
  const session = await auth();
  if (!session?.user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const { id: userId, role } = session.user;

  const memberships =
    role === "STAFF" || role === "LEADERSHIP" || role === "SUPER_ADMIN"
      ? await getUserMemberships(userId)
      : [];

  // The hard confidentiality filter lives in the query itself (spec §5).
  const attachment = await prisma.requestAttachment.findFirst({
    where: {
      id: params.id,
      request: requestAccessWhere(role, userId, memberships.map((m) => m.unitId)),
    },
  });

  if (!attachment) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }

  return fileResponse({
    data: attachment.data,
    filename: attachment.filename,
    mimeType: attachment.mimeType,
  });
}
