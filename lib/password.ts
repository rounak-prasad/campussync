import { createHmac } from "crypto";

import { secretsMatch } from "@/lib/crypto-utils";

/**
 * Password rules and stateless password-reset tokens.
 *
 * A reset token is `<userId>.<expiry>.<signature>`, where the signature is an
 * HMAC (keyed with the app's AUTH_SECRET) over the user id, the expiry and the
 * user's CURRENT password hash. Because the current hash is part of the
 * signature, a token stops working the moment the password changes — so each
 * link is single-use — and no database table is needed to track tokens.
 */

export const RESET_TOKEN_TTL_MINUTES = 30;
export const MIN_PASSWORD_LENGTH = 8;
const MAX_PASSWORD_BYTES = 72; // bcrypt ignores anything past 72 bytes

/** Returns an error message, or null when the password is acceptable. */
export function passwordProblem(password: unknown): string | null {
  if (typeof password !== "string" || password.length < MIN_PASSWORD_LENGTH) {
    return `Password must be at least ${MIN_PASSWORD_LENGTH} characters.`;
  }
  if (Buffer.byteLength(password, "utf8") > MAX_PASSWORD_BYTES) {
    return "Password is too long (72 characters at most).";
  }
  if (!/[A-Za-z]/.test(password) || !/\d/.test(password)) {
    return "Password must contain at least one letter and one number.";
  }
  return null;
}

function signingKey(): string {
  const key = process.env.AUTH_SECRET || process.env.NEXTAUTH_SECRET;
  if (!key) throw new Error("AUTH_SECRET is not set");
  return key;
}

function sign(userId: string, expiresAt: number, passwordHash: string): string {
  return createHmac("sha256", signingKey())
    .update(`pwreset:${userId}:${expiresAt}:${passwordHash}`)
    .digest("base64url");
}

export function createResetToken(user: { id: string; password: string }): string {
  const expiresAt = Date.now() + RESET_TOKEN_TTL_MINUTES * 60_000;
  return `${user.id}.${expiresAt}.${sign(user.id, expiresAt, user.password)}`;
}

/** The user id a token claims to be for (unverified), or null if malformed. */
export function resetTokenUserId(token: string): string | null {
  const parts = token.split(".");
  return parts.length === 3 && parts[0] ? parts[0] : null;
}

/** True only for an unexpired token issued for this user's current password. */
export function resetTokenValid(
  token: string,
  user: { id: string; password: string }
): boolean {
  const [userId, expiry, signature] = token.split(".");
  const expiresAt = Number(expiry);
  if (userId !== user.id || !signature || !Number.isFinite(expiresAt)) return false;
  if (expiresAt < Date.now()) return false;
  return secretsMatch(signature, sign(user.id, expiresAt, user.password));
}
