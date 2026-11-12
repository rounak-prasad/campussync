import { NextResponse } from "next/server";
import bcrypt from "bcryptjs";

import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const MAX_ATTEMPTS = 5;

/**
 * POST /api/me/phone/verify — confirm the OTP and set phoneVerified = true.
 * Ownership-based. Codes are compared against a stored hash; they expire and
 * lock out after a few attempts. { code }
 */
export async function POST(req: Request) {
  const session = await auth();
  if (!session?.user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const body = await req.json().catch(() => ({}));
  const code = typeof body.code === "string" ? body.code.trim() : "";
  if (!code) return NextResponse.json({ error: "A verification code is required." }, { status: 400 });

  const pending = await prisma.phoneVerification.findUnique({ where: { userId: session.user.id } });
  if (!pending) {
    return NextResponse.json({ error: "No pending verification — request a code first." }, { status: 400 });
  }
  if (pending.expiresAt < new Date()) {
    await prisma.phoneVerification.delete({ where: { userId: session.user.id } }).catch(() => {});
    return NextResponse.json({ error: "The code has expired — request a new one." }, { status: 400 });
  }
  if (pending.attempts >= MAX_ATTEMPTS) {
    return NextResponse.json({ error: "Too many attempts — request a new code." }, { status: 429 });
  }

  const ok = await bcrypt.compare(code, pending.codeHash);
  if (!ok) {
    await prisma.phoneVerification.update({
      where: { userId: session.user.id },
      data: { attempts: { increment: 1 } },
    });
    return NextResponse.json({ error: "Incorrect code." }, { status: 400 });
  }

  // Verified: stamp the user and clear the challenge.
  await prisma.$transaction([
    prisma.user.update({
      where: { id: session.user.id },
      data: { phone: pending.phone, phoneVerified: true },
    }),
    prisma.phoneVerification.delete({ where: { userId: session.user.id } }),
  ]);

  return NextResponse.json({ ok: true, phoneVerified: true });
}
