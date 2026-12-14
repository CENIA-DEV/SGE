import { NextResponse, type NextRequest } from "next/server";
import { AUTH_COOKIE } from "@/lib/api";

const PROTECTED_PREFIXES = [
  "/admin",
  "/panel",
  "/procesos",
  "/perfil",
  "/onboarding",
  "/grupo-de-trabajo",
];

function matchesPrefix(pathname: string, prefix: string) {
  return pathname === prefix || pathname.startsWith(`${prefix}/`);
}

/**
 * Lightweight guard: only checks that the auth cookie exists and redirects
 * unauthenticated users to the login page. Role-based access (admin vs
 * evaluador) is enforced in the server layouts, which validate the session
 * against the backend.
 */
export function proxy(req: NextRequest) {
  const { pathname } = req.nextUrl;

  const authed = Boolean(req.cookies.get(AUTH_COOKIE)?.value);
  const isProtected = PROTECTED_PREFIXES.some((p) =>
    matchesPrefix(pathname, p),
  );

  if (!authed && isProtected) {
    return NextResponse.redirect(new URL("/login", req.url));
  }

  return NextResponse.next();
}

export const config = {
  matcher: [
    "/admin",
    "/admin/:path*",
    "/panel",
    "/panel/:path*",
    "/procesos",
    "/procesos/:path*",
    "/perfil",
    "/perfil/:path*",
    "/onboarding",
    "/onboarding/:path*",
    "/grupo-de-trabajo",
    "/grupo-de-trabajo/:path*",
  ],
};
