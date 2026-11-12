import { NextResponse } from "next/server";

import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { clientIp, rateLimit, tooManyRequests } from "@/lib/rate-limit";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

// POST /api/voices — PUBLIC: a student raises a voice about a unit.
export async function POST(req: Request) {
  // Public endpoint: 5 submissions per address every 10 minutes.
  const limit = rateLimit(`voices:${clientIp(req)}`, 5, 10 * 60_000);
  if (!limit.ok) return tooManyRequests(limit.retryAfter);

  const body = await req.json().catch(() => null);
  if (!body) {
    return NextResponse.json({ error: "Invalid request" }, { status: 400 });
  }

  // Accept `unitId` (current) and `departmentId` (legacy clients).
  const unitId =
    typeof body.unitId === "string"
      ? body.unitId
      : typeof body.departmentId === "string"
        ? body.departmentId
        : "";
  const message = typeof body.message === "string" ? body.message.trim() : "";
  const authorName =
    typeof body.authorName === "string"
      ? body.authorName.trim().slice(0, 80)
      : "";

  if (!unitId) {
    return NextResponse.json({ error: "unitId is required" }, { status: 400 });
  }
  if (message.length < 3) {
    return NextResponse.json({ error: "Please write a bit more." }, { status: 400 });
  }
  if (message.length > 2000) {
    return NextResponse.json(
      { error: "Message is too long (max 2000 characters)." },
      { status: 400 }
    );
  }

  const unit = await prisma.unit.findUnique({
    where: { id: unitId },
    select: { id: true },
  });
  if (!unit) {
    return NextResponse.json({ error: "Unit not found" }, { status: 404 });
  }

  await prisma.unitVoice.create({
    data: { unitId, message, authorName: authorName || null },
  });

  return NextResponse.json({ ok: true }, { status: 201 });
}

// GET /api/voices — admin: list submitted voices (optionally by unit).
export async function GET(req: Request) {
  const session = await auth();
  if (!session?.user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  if (session.user.role !== "SUPER_ADMIN") {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const { searchParams } = new URL(req.url);
  const unitId = searchParams.get("unitId") ?? searchParams.get("departmentId");

  const voices = await prisma.unitVoice.findMany({
    where: unitId ? { unitId } : {},
    orderBy: { createdAt: "desc" },
    take: 100,
    include: { unit: { select: { name: true } } },
  });

  return NextResponse.json(
    voices.map((v) => ({
      id: v.id,
      unitId: v.unitId,
      unitName: v.unit.name,
      authorName: v.authorName,
      message: v.message,
      createdAt: v.createdAt.toISOString(),
    }))
  );
}
