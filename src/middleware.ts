// ═══════════════════════════════════════════════════════════════════════
//  Middleware — บังคับล็อกอินก่อนเข้าหน้าเว็บและ API ข้อมูล
//  ยกเว้น: /login, /api/login, /api/receiveEvent (ESP32 ใช้ Bearer token แยก)
// ═══════════════════════════════════════════════════════════════════════

import { NextRequest, NextResponse } from "next/server";
import { SESSION_COOKIE, verifySessionToken } from "@/lib/session";

const PUBLIC_PATHS = ["/login", "/api/login", "/api/receiveEvent"];

export async function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl;

  if (PUBLIC_PATHS.some((p) => pathname === p || pathname.startsWith(p + "/"))) {
    return NextResponse.next();
  }

  const ok = await verifySessionToken(request.cookies.get(SESSION_COOKIE)?.value);
  if (ok) return NextResponse.next();

  if (pathname.startsWith("/api/")) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const loginUrl = request.nextUrl.clone();
  loginUrl.pathname = "/login";
  loginUrl.search = "";
  return NextResponse.redirect(loginUrl);
}

export const config = {
  // ไม่ต้องตรวจไฟล์ static ของ Next.js
  matcher: ["/((?!_next/static|_next/image|favicon.ico|icon.svg).*)"],
};
