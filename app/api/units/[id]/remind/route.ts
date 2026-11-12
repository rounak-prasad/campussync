import { NextResponse } from "next/server";

import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { sendReminderEmail } from "@/lib/mailer";
import { logActivity } from "@/lib/activity";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

// POST /api/units/[id]/remind — admin: email a unit the list of active
// notices it hasn't acknowledged, and log it on each notice.
export async function POST(
  _req: Request,
  { params }: { params: { id: string } }
) {
  const session = await auth();
  if (!session?.user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  if (session.user.role !== "SUPER_ADMIN") {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const unit = await prisma.unit.findUnique({
    where: { id: params.id },
    select: { id: true, name: true, email: true },
  });
  if (!unit) {
    return NextResponse.json({ error: "Unit not found" }, { status: 404 });
  }

  // Active notices targeting this unit that it has NOT acknowledged.
  const notices = await prisma.notice.findMany({
    where: {
      status: "ACTIVE",
      targets: { some: { unitId: unit.id } },
      acknowledgments: { none: { unitId: unit.id } },
    },
    select: { id: true, title: true },
    orderBy: { createdAt: "desc" },
  });

  if (notices.length === 0) {
    return NextResponse.json({
      ok: true,
      reminded: 0,
      message: "Nothing pending for this unit.",
    });
  }

  await sendReminderEmail(
    unit.email,
    unit.name,
    notices.map((n) => n.title)
  );

  await Promise.all(
    notices.map((n) =>
      logActivity(
        n.id,
        "REMINDER",
        `Reminder sent to ${unit.name} (still unacknowledged).`,
        session.user.name
      )
    )
  );

  return NextResponse.json({ ok: true, reminded: notices.length });
}
