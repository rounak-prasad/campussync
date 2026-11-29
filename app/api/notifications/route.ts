import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";

export async function GET() {
  const session = await auth();
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const rows = await prisma.inAppNotification
    .findMany({
      where: { userId: session.user.id },
      orderBy: { createdAt: "desc" },
      take: 30,
    })
    .catch(() => []);

  return NextResponse.json({
    notifications: rows.map((r) => ({
      id: r.id,
      kind: r.kind,
      title: r.title,
      message: r.body,
      href: r.href,
      unitCode: r.unitCode,
      isRead: r.isRead,
      createdAt: r.createdAt.toISOString(),
    })),
    unreadCount: rows.filter((r) => !r.isRead).length,
  });
}

export async function PATCH(req: Request) {
  const session = await auth();
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const body = await req.json().catch(() => ({}));
  if (body.markAll) {
    await prisma.inAppNotification
      .updateMany({
        where: { userId: session.user.id, isRead: false },
        data: { isRead: true },
      })
      .catch(() => {});
    return NextResponse.json({ ok: true });
  }

  if (typeof body.id === "string" && body.id) {
    await prisma.inAppNotification
      .updateMany({
        where: { id: body.id, userId: session.user.id },
        data: { isRead: true },
      })
      .catch(() => {});
  }

  return NextResponse.json({ ok: true });
}
