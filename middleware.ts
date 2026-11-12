import NextAuth from "next-auth";
import { NextResponse } from "next/server";
import { authConfig } from "@/lib/auth.config";

const { auth } = NextAuth(authConfig);

export default auth((req) => {
  const { nextUrl } = req;
  const path = nextUrl.pathname;
  const isLoggedIn = !!req.auth;
  const role = req.auth?.user?.role;

  // An account still on a temporary / default password can do nothing but
  // sign in or out and change that password.
  const mustChange = isLoggedIn && req.auth?.user?.mustChangePassword === true;

  // API routes manage their own auth (return JSON 401s). Never redirect them.
  if (path.startsWith("/api")) {
    if (
      mustChange &&
      !path.startsWith("/api/auth/") &&
      path !== "/api/account/change-password"
    ) {
      return NextResponse.json(
        { error: "Change your password before continuing." },
        { status: 403 }
      );
    }
    return NextResponse.next();
  }

  if (
    mustChange &&
    path !== "/account/password" &&
    path !== "/login" &&
    path !== "/forgot-password" &&
    path !== "/reset-password" &&
    path !== "/offline"
  ) {
    return NextResponse.redirect(new URL("/account/password", nextUrl));
  }

  // Fully public routes.
  const isPublic = path === "/" || path === "/student";

  if (path === "/login" || path === "/forgot-password" || path === "/reset-password") {
    return NextResponse.next();
  }

  if (isPublic) {
    return NextResponse.next();
  }

  // Everything else requires a session.
  if (!isLoggedIn) {
    const url = new URL("/login", nextUrl);
    url.searchParams.set("callbackUrl", path);
    return NextResponse.redirect(url);
  }

  // Role-based guards. Allow LEADERSHIP on /admin/integrations (sync health)
  // and /admin/notice-pdf (document generator).
  if (
    path.startsWith("/admin") &&
    role !== "SUPER_ADMIN" &&
    !(
      role === "LEADERSHIP" &&
      (path.startsWith("/admin/integrations") ||
        path.startsWith("/admin/notice-pdf"))
    )
  ) {
    return NextResponse.redirect(new URL("/dashboard", nextUrl));
  }

  if (
    (path.startsWith("/dashboard") || path.startsWith("/notices")) &&
    role === "STUDENT"
  ) {
    return NextResponse.redirect(new URL("/student", nextUrl));
  }

  return NextResponse.next();
});

export const config = {
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico)$).*)",
  ],
};
