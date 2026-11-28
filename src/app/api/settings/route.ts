// GET /api/settings — บอกว่าตั้งค่า env ไหนแล้วบ้าง (คืนแค่ true/false ไม่เปิดเผยค่า)
import { NextResponse } from "next/server";
import { db } from "@/lib/firestore";

export const dynamic = "force-dynamic";

export async function GET() {
  const has = (k: string) => !!process.env[k];
  return NextResponse.json({
    firestore: db !== null,
    cloudinary: has("CLOUDINARY_CLOUD_NAME") && has("CLOUDINARY_API_KEY") && has("CLOUDINARY_API_SECRET"),
    line: has("LINE_TOKEN") && has("LINE_USER_ID"),
    telegram: has("TELEGRAM_TOKEN") && has("TELEGRAM_CHAT_ID"),
    device_token_custom: has("DEVICE_TOKEN"),
    session_secret: has("SESSION_SECRET"),
  });
}
