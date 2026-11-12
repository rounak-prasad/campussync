import { NextResponse } from "next/server";

import { prisma } from "@/lib/prisma";
import { mailerConfigured, sendGenericEmail } from "@/lib/mailer";
import { createResetToken, RESET_TOKEN_TTL_MINUTES } from "@/lib/password";
import { clientIp, rateLimit, tooManyRequests } from "@/lib/rate-limit";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

/**
 * POST /api/account/forgot-password — { email }. Emails a single-use reset
 * link. The response is identical whether or not the address has an account,
 * so this endpoint cannot be used to discover who is registered.
 */
export async function POST(req: Request) {
  const byAddress = rateLimit(`forgot:ip:${clientIp(req)}`, 10, 15 * 60_000);
  if (!byAddress.ok) return tooManyRequests(byAddress.retryAfter);

  const body = await req.json().catch(() => ({}));
  const email = typeof body.email === "string" ? body.email.toLowerCase().trim() : "";
  if (!email || !email.includes("@")) {
    return NextResponse.json({ error: "Enter your email address." }, { status: 400 });
  }

  // At most 3 links per mailbox every 15 minutes; over that we stay silent
  // (same generic answer) rather than reveal anything about the account.
  const byAccount = rateLimit(`forgot:acct:${email}`, 3, 15 * 60_000);

  if (byAccount.ok) {
    const user = await prisma.user.findUnique({
      where: { email },
      select: { id: true, name: true, email: true, password: true },
    });
    if (user) {
      const appUrl = (process.env.NEXTAUTH_URL || "http://localhost:3000").replace(/\/$/, "");
      const link = `${appUrl}/reset-password?token=${encodeURIComponent(createResetToken(user))}`;

      if (mailerConfigured()) {
        await sendGenericEmail(
          user.email,
          "[CampusSync] Reset your password",
          `Hello ${user.name},\n\nUse the link below to choose a new CampusSync password. ` +
            `It works once and expires in ${RESET_TOKEN_TTL_MINUTES} minutes.\n\n${link}\n\n` +
            `If you did not ask for this, you can ignore this email — your password has not changed.`
        );
      } else if (process.env.NODE_ENV !== "production") {
        // No mail server in local development: print the link for testing.
        console.log(`[password-reset] (SMTP not configured) link for ${user.email}: ${link}`);
      } else {
        console.warn("[password-reset] SMTP is not configured — reset email not sent.");
      }
    }
  }

  return NextResponse.json({ ok: true });
}
