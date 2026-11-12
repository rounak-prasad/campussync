import { NextResponse } from "next/server";
import { Prisma } from "@prisma/client";

import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

// GET /api/notices/mentionable?q= — notices available to @-mention.
//   • Super Admin  → any recent notice
//   • everyone else (incl. public student portal) → public active notices only
export async function GET(req: Request) {
  const session = await auth();
  const isAdmin = session?.user?.role === "SUPER_ADMIN";

  const { searchParams } = new URL(req.url);
  const q = (searchParams.get("q") || "").trim();

  const where: Prisma.NoticeWhereInput = isAdmin
    ? {}
    : { isPublic: true, status: "ACTIVE" };
  if (q) where.title = { contains: q, mode: "insensitive" };

  const notices = await prisma.notice.findMany({
    where,
    orderBy: { createdAt: "desc" },
    take: 30,
    select: { id: true, title: true },
  });

  return NextResponse.json(notices.map((n) => ({ id: n.id, title: n.title })));
}
