import { NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import { randomInt } from "crypto";

import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { sendOtpSms } from "@/lib/channels";
import { rateLimit, tooManyRequests } from "@/lib/rate-limit";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

/**
 * Phase 7 §4c — a user's own phone + the OTP send step. Ownership-based: a user
 * manages only their own phone; no capability needed. Setting a phone always
 * resets phoneVerified to false — verification happens only via the OTP at
 * /api/me/phone/verify. The phone is PII and never leaves via any export/API.
 */

const E164 = /^\+[1-9]\d{7,14}$/; // require a country code, Twilio-ready

// GET — the caller's phone status (never reveals the OTP).
export async function GET() {
  const session = await auth();
  if (!session?.user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const [user, pending] = await Promise.all([
    prisma.user.findUnique({ where: { id: session.user.id }, select: { phone: true, phoneVerified: true } }),
    prisma.phoneVerification.findUnique({ where: { userId: session.user.id }, select: { expiresAt: true } }),
  ]);
  return NextResponse.json({
    phone: user?.phone ?? null,
    phoneVerified: user?.phoneVerified ?? false,
    pendingVerification: Boolean(pending && pending.expiresAt > new Date()),
  });
}

// PUT — set/update the phone and send a fresh OTP. { phone }
export async function PUT(req: Request) {
  const session = await auth();
  if (!session?.user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  // Each send costs an SMS: 3 codes per user every 15 minutes.
  const limit = rateLimit(`otp-send:${session.user.id}`, 3, 15 * 60_000);
  if (!limit.ok) return tooManyRequests(limit.retryAfter);

  const body = await req.json().catch(() => ({}));
  const phone = typeof body.phone === "string" ? body.phone.trim() : "";
  if (!E164.test(phone)) {
    return NextResponse.json({ error: "Enter a phone in E.164 format, e.g. +919876543210." }, { status: 400 });
  }

  // Save the number unverified; verification is gated behind the OTP step.
  await prisma.user.update({
    where: { id: session.user.id },
    data: { phone, phoneVerified: false },
  });

  // Generate a 6-digit code, store only its hash, expire in 10 minutes.
  const code = String(randomInt(100000, 1000000));
  const codeHash = await bcrypt.hash(code, 10);
  await prisma.phoneVerification.upsert({
    where: { userId: session.user.id },
    update: { phone, codeHash, expiresAt: new Date(Date.now() + 10 * 60_000), attempts: 0 },
    create: { userId: session.user.id, phone, codeHash, expiresAt: new Date(Date.now() + 10 * 60_000) },
  });

  const sent = await sendOtpSms(phone, `Your CampusSync verification code is ${code}. It expires in 10 minutes.`);
  if (!sent) {
    // No SMS provider in this environment — log for local testing only.
    console.log(`[phone-otp] (SMS not configured) code for ${session.user.id}: ${code}`);
  }
  return NextResponse.json({ ok: true, sent });
}
