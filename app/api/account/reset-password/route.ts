import { NextResponse } from "next/server";
import bcrypt from "bcryptjs";

import { prisma } from "@/lib/prisma";
import { passwordProblem, resetTokenUserId, resetTokenValid } from "@/lib/password";
import { clientIp, rateLimit, tooManyRequests } from "@/lib/rate-limit";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const INVALID = "This reset link is invalid or has expired. Request a new one.";

/**
 * POST /api/account/reset-password — { token, password }. Sets a new password
 * from an emailed link. The link is tied to the old password, so it cannot be
 * used a second time.
 */
export async function POST(req: Request) {
  const limit = rateLimit(`reset:ip:${clientIp(req)}`, 10, 15 * 60_000);
  if (!limit.ok) return tooManyRequests(limit.retryAfter);

  const body = await req.json().catch(() => ({}));
  const token = typeof body.token === "string" ? body.token : "";

  const problem = passwordProblem(body.password);
  if (problem) return NextResponse.json({ error: problem }, { status: 400 });

  const userId = resetTokenUserId(token);
  const user = userId
    ? await prisma.user.findUnique({
        where: { id: userId },
        select: { id: true, password: true },
      })
    : null;
  if (!user || !resetTokenValid(token, user)) {
    return NextResponse.json({ error: INVALID }, { status: 400 });
  }

  await prisma.user.update({
    where: { id: user.id },
    data: {
      password: await bcrypt.hash(body.password as string, 10),
      mustChangePassword: false,
    },
  });
  return NextResponse.json({ ok: true });
}
