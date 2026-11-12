import NextAuth from "next-auth";
import Credentials from "next-auth/providers/credentials";
import bcrypt from "bcryptjs";
import { prisma } from "@/lib/prisma";
import { authConfig } from "@/lib/auth.config";
import { clientIp, rateLimit } from "@/lib/rate-limit";

export const { handlers, auth, signIn, signOut, unstable_update } = NextAuth({
  ...authConfig,
  callbacks: {
    ...authConfig.callbacks,
    async jwt(params) {
      const token = authConfig.callbacks.jwt(params);
      // A session refresh re-reads the flag from the database. Whatever the
      // caller sent is ignored, so the flag cannot be cleared from the browser.
      if (params.trigger === "update" && token.id) {
        const row = await prisma.user.findUnique({
          where: { id: token.id as string },
          select: { mustChangePassword: true },
        });
        token.mustChangePassword = Boolean(row?.mustChangePassword);
      }
      return token;
    },
  },
  providers: [
    Credentials({
      name: "Credentials",
      credentials: {
        email: { label: "Email", type: "email" },
        password: { label: "Password", type: "password" },
      },
      async authorize(credentials, request) {
        const email = (credentials?.email as string | undefined)?.toLowerCase().trim();
        const password = credentials?.password as string | undefined;
        if (!email || !password) return null;

        // Slow down password guessing: 10 tries per account and 50 per
        // address in 15 minutes. Over the limit looks like a failed sign-in.
        const WINDOW = 15 * 60_000;
        const byAccount = rateLimit(`login:acct:${email}`, 10, WINDOW);
        const byAddress = rateLimit(`login:ip:${clientIp(request)}`, 50, WINDOW);
        if (!byAccount.ok || !byAddress.ok) return null;

        const user = await prisma.user.findUnique({ where: { email } });
        if (!user) return null;

        const valid = await bcrypt.compare(password, user.password);
        if (!valid) return null;

        return {
          id: user.id,
          name: user.name,
          email: user.email,
          role: user.role,
          mustChangePassword: user.mustChangePassword,
        };
      },
    }),
  ],
});
