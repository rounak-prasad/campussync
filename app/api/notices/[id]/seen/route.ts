import { NextResponse } from "next/server";

import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { userTargetedUnits } from "@/lib/units";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

// POST /api/notices/[id]/seen — record that a targeted unit has opened the
// notice (a read receipt, distinct from acknowledging). Receipts are recorded
// for every unit the caller belongs to that the notice targets. Silently
// no-ops for non-staff users or notices not targeting the caller's units.
export async function POST(
  _req: Request,
  { params }: { params: { id: string } }
) {
  const session = await auth();
  if (!session?.user) {
    return NextResponse.json({ ok: false }, { status: 200 });
  }
  const { role, id: userId, name } = session.user;
  if (role !== "STAFF") {
    return NextResponse.json({ ok: false }, { status: 200 });
  }

  const unitIds = await userTargetedUnits(userId, params.id);
  if (unitIds.length === 0) {
    return NextResponse.json({ ok: false }, { status: 200 });
  }

  await Promise.all(
    unitIds.map((unitId) =>
      prisma.noticeSeen.upsert({
        where: { noticeId_unitId: { noticeId: params.id, unitId } },
        update: { userName: name ?? null },
        create: { noticeId: params.id, unitId, userName: name ?? null },
      })
    )
  );

  return NextResponse.json({ ok: true });
}
