import type { NextAuthConfig } from "next-auth";
import type { GlobalRole } from "@prisma/client";

/**
 * Edge-safe NextAuth configuration shared by `middleware.ts` and `lib/auth.ts`.
 * It intentionally contains NO Node-only imports (bcrypt / Prisma) so it can run
 * in the Edge middleware runtime. The Credentials provider with its `authorize`
 * (which needs bcrypt + Prisma) is added in `lib/auth.ts`.
 *
 * The JWT carries only `id` + global `role`. Unit memberships are *data*
 * (Membership rows) and are looked up from the database per request, so they
 * are never stale in the token.
 */
export const authConfig = {
  pages: {
    signIn: "/login",
  },
  session: {
    strategy: "jwt",
  },
  trustHost: true,
  providers: [], // populated in lib/auth.ts (Node runtime)
  callbacks: {
    jwt({ token, user }) {
      if (user) {
        token.id = user.id as string;
        token.role = (user as { role: GlobalRole }).role;
        token.mustChangePassword = Boolean(
          (user as { mustChangePassword?: boolean }).mustChangePassword
        );
      }
      return token;
    },
    session({ session, token }) {
      if (session.user) {
        session.user.id = token.id as string;
        session.user.role = token.role as GlobalRole;
        session.user.mustChangePassword = Boolean(token.mustChangePassword);
      }
      return session;
    },
  },
} satisfies NextAuthConfig;
