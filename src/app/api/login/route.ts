// ═══════════════════════════════════════════════════════════════════════
//  POST   /api/login  — ตรวจรหัสผ่าน แล้วตั้งคุกกี้ session
//  DELETE /api/login  — ออกจากระบบ
// ═══════════════════════════════════════════════════════════════════════

import { NextRequest, NextResponse } from "next/server";
import {
  SESSION_COOKIE,
  SESSION_MAX_AGE_SEC,
  createSessionToken,
  isPasswordConfigured,
  safeEqual,
} from "@/lib/session";

export async function POST(request: NextRequest) {
  if (!isPasswordConfigured()) {
    return NextResponse.json(
      { error: "ยังไม่ได้ตั้งค่า DASHBOARD_PASSWORD ใน Vercel" },
      { status: 503 }
    );
  }

  let password = "";
  try {
    const body = await request.json();
    password = typeof body?.password === "string" ? body.password : "";
  } catch {
    /* body ไม่ใช่ JSON */
  }

  if (!safeEqual(password, process.env.DASHBOARD_PASSWORD!)) {
    // หน่วงเวลาเล็กน้อย ลดการเดารหัสผ่านแบบรัว ๆ
    await new Promise((r) => setTimeout(r, 800));
    return NextResponse.json({ error: "รหัสผ่านไม่ถูกต้อง" }, { status: 401 });
  }

  const token = await createSessionToken();
  const res = NextResponse.json({ success: true });
  res.cookies.set(SESSION_COOKIE, token!, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: SESSION_MAX_AGE_SEC,
  });
  return res;
}

export async function DELETE() {
  const res = NextResponse.json({ success: true });
  res.cookies.set(SESSION_COOKIE, "", { path: "/", maxAge: 0 });
  return res;
}
