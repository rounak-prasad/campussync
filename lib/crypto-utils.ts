import { timingSafeEqual } from "crypto";

/**
 * Constant-time secret comparison with a length guard. Used for inbound webhook
 * secrets and the outbound accountability API key — one implementation so the
 * comparison can't drift between call sites.
 */
export function secretsMatch(a: string, b: string): boolean {
  const ba = Buffer.from(a);
  const bb = Buffer.from(b);
  return ba.length === bb.length && timingSafeEqual(ba, bb);
}
