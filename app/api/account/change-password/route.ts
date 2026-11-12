import { NextResponse } from "next/server";
import bcrypt from "bcryptjs";

import { auth, unstable_update } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { passwordProblem } from "@/lib/password";
import { rateLimit, tooManyRequests } from "@/lib/rate-limit";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

/**
 * POST /api/account/change-password — { currentPassword, newPassword }.
 * A signed-in user changes their own password; the current one is required.
 */
export async function POST(req: Request) {
  const session = await auth();
  if (!session?.user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  // Guessing the current password from a hijacked session is throttled too.
  const limit = rateLimit(`change-pw:${session.user.id}`, 5, 15 * 60_000);
  if (!limit.ok) return tooManyRequests(limit.retryAfter);

  const body = await req.json().catch(() => ({}));
  const currentPassword = typeof body.currentPassword === "string" ? body.currentPassword : "";

  const problem = passwordProblem(body.newPassword);
  if (problem) return NextResponse.json({ error: problem }, { status: 400 });
  const newPassword = body.newPassword as string;

  const user = await prisma.user.findUnique({
    where: { id: session.user.id },
    select: { id: true, password: true },
  });
  if (!user || !(await bcrypt.compare(currentPassword, user.password))) {
    return NextResponse.json({ error: "Your current password is incorrect." }, { status: 400 });
  }
  if (currentPassword === newPassword) {
    return NextResponse.json(
      { error: "Choose a password different from your current one." },
      { status: 400 }
    );
  }

  await prisma.user.update({
    where: { id: user.id },
    data: { password: await bcrypt.hash(newPassword, 10), mustChangePassword: false },
  });

  // Re-issue the session cookie so the "must change password" hold lifts at
  // once (the flag is re-read from the database, not taken from this call).
  let sessionRefreshed = true;
  if (session.user.mustChangePassword) {
    try {
      await unstable_update({});
    } catch (err) {
      console.error("[change-password] session refresh failed:", err);
      sessionRefreshed = false;
    }
  }
  return NextResponse.json({ ok: true, sessionRefreshed });
}
