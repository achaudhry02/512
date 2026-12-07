import { NextResponse, type NextRequest } from "next/server";
import { DEMO_COOKIE, readDemoSession } from "@/lib/auth/demo-session";
import { supabaseConfigured } from "@/lib/env";

const APP = [
  "/dashboard",
  "/hunter",
  "/analyzer",
  "/suppliers",
  "/scanner",
  "/compare",
  "/profit",
  "/history",
  "/saved",
  "/monitoring",
  "/directory",
  "/settings",
  "/billing",
  "/admin",
];

export async function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;
  const needsSession = APP.some((path) => pathname === path || pathname.startsWith(`${path}/`)) || pathname.startsWith("/api/research") || pathname.startsWith("/api/import");
  if (!needsSession) return NextResponse.next();
  if (supabaseConfigured()) return NextResponse.next();
  const demo = readDemoSession(request.cookies.get(DEMO_COOKIE)?.value);
  if (demo) return NextResponse.next();
  if (pathname.startsWith("/api/")) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const url = request.nextUrl.clone();
  url.pathname = "/login";
  return NextResponse.redirect(url);
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico).*)"],
};
