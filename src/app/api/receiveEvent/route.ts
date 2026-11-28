// ═══════════════════════════════════════════════════════════════════════
//  POST /api/receiveEvent — รับข้อมูลจาก ESP32 + บันทึกลง Firestore
//  GET  /api/receiveEvent — health check
//
//  ESP32 ต้องส่ง header:  Authorization: Bearer <DEVICE_TOKEN>
// ═══════════════════════════════════════════════════════════════════════

import { NextRequest, NextResponse } from "next/server";
import { v2 as cloudinary } from "cloudinary";
import axios from "axios";
import { db } from "@/lib/firestore";
import { safeEqual } from "@/lib/session";

export const runtime = "nodejs";

cloudinary.config({
  cloud_name: process.env.CLOUDINARY_CLOUD_NAME,
  api_key: process.env.CLOUDINARY_API_KEY,
  api_secret: process.env.CLOUDINARY_API_SECRET,
});

const LINE_TOKEN = process.env.LINE_TOKEN || "";
const LINE_USER_ID = process.env.LINE_USER_ID || "";
const TG_TOKEN = process.env.TELEGRAM_TOKEN || "";
const TG_CHAT_ID = process.env.TELEGRAM_CHAT_ID || "";

// ─── Token ของ ESP32 — ตั้งใน Vercel env: DEVICE_TOKEN ────────────────
// ถ้ายังไม่ได้ตั้ง จะใช้ค่าเดิมเพื่อให้ firmware ตัวเก่ายังส่งข้อมูลได้
const LEGACY_TOKEN = "mailbox_secret_token_v1";
const DEVICE_TOKEN = process.env.DEVICE_TOKEN || LEGACY_TOKEN;

const MAX_IMAGE_BYTES = 300 * 1024;
const BATTERY_LOG_INTERVAL_MS = 30 * 60 * 1000; // เก็บประวัติแบตทุก 30 นาที

const ALERT_TEXT: Record<string, string> = {
  DOOR_OPENED: "⚠️ ตู้ถูกเปิด! ตรวจสอบทันที",
  GPS_NO_FIX: "🛰️ GPS ไม่สามารถจับสัญญาณได้",
  LOW_BATTERY: "🔋 แบตเตอรี่ต่ำ",
};

// ═══════════════════════════════════════════════════════════════════════
export async function POST(request: NextRequest) {
  const auth = request.headers.get("authorization") || "";
  if (!safeEqual(auth, `Bearer ${DEVICE_TOKEN}`)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const contentType = request.headers.get("content-type") || "";
  const url = new URL(request.url);

  try {
    // ─── ภาพ JPEG ───────────────────────────────────────────────────────
    if (contentType.includes("image/jpeg")) {
      const captureIndex = parseInt(url.searchParams.get("capture") || "1") || 1;
      const weight = url.searchParams.get("weight");
      const buffer = Buffer.from(await request.arrayBuffer());
      if (buffer.length === 0 || buffer.length > MAX_IMAGE_BYTES) {
        return NextResponse.json({ error: "Invalid image size" }, { status: 413 });
      }
      const result = await handleImageUpload(buffer, captureIndex, weight);
      return NextResponse.json({ success: true, ...result });
    }

    // ─── JSON ───────────────────────────────────────────────────────────
    const data = await request.json().catch(() => ({}));
    const eventType = String(url.searchParams.get("type") || data.type || "");

    switch (eventType) {
      case "GPS_UPDATE":
        await handleGPSUpdate(data);
        break;
      case "BATTERY_UPDATE":
        await handleBatteryUpdate(data);
        break;
      case "MAIL_EVENT":
        await handleMailMetadata(data);
        break;
      case "DOOR_OPENED":
      case "GPS_NO_FIX":
      case "LOW_BATTERY":
        await handleAlert(eventType, String(data.message || ""));
        break;
      default:
        await touchStatus({});
        return NextResponse.json({ success: true, ignored: eventType || "empty" });
    }

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("[API Error]", error);
    return NextResponse.json({ error: "Internal Server Error" }, { status: 500 });
  }
}

export async function GET() {
  return NextResponse.json({
    status: "OK",
    timestamp: new Date().toISOString(),
    version: "5.0-vercel-firestore",
    firestore_connected: db !== null,
  });
}

// ═══════════════════════════════════════════════════════════════════════
//  Helpers
// ═══════════════════════════════════════════════════════════════════════

/** แปลงค่าแบต: คืน null ถ้าไม่ใช่ตัวเลข 0 < x <= 100
 *  (firmware ส่ง 0 เมื่ออ่านแรงดันไม่ได้ จึงไม่นับ 0 เป็นค่าจริง) */
function parseBattery(v: any): number | null {
  const n = typeof v === "number" ? v : parseFloat(v);
  if (!Number.isFinite(n) || n <= 0 || n > 100) return null;
  return Math.round(n * 10) / 10;
}

/** แรงดันแบต (V): ระบบ LiFePO4 12V — รับเฉพาะ 5–20 V (นอกช่วง = เซ็นเซอร์ผิดปกติ) */
function parseVoltage(v: any): number | null {
  const n = typeof v === "number" ? v : parseFloat(v);
  if (!Number.isFinite(n) || n < 5 || n > 20) return null;
  return Math.round(n * 100) / 100;
}

/** อัปเดตเอกสาร mailbox_status/current พร้อม last_seen ทุกครั้ง */
async function touchStatus(fields: Record<string, any>) {
  if (!db) return;
  await db
    .collection("mailbox_status")
    .doc("current")
    .set({ ...fields, last_seen: new Date() }, { merge: true });
}

async function logBattery(battery: number, voltage: number | null, source: string) {
  if (!db) return;
  const statusRef = db.collection("mailbox_status").doc("current");
  const snap = await statusRef.get();
  const last = snap.get("last_battery_log")?.toDate?.() as Date | undefined;
  if (last && Date.now() - last.getTime() < BATTERY_LOG_INTERVAL_MS) return;

  const now = new Date();
  await db.collection("battery_logs").add({ battery, voltage, source, timestamp: now });
  await statusRef.set({ last_battery_log: now }, { merge: true });
}

// ═══════════════════════════════════════════════════════════════════════
//  Handlers
// ═══════════════════════════════════════════════════════════════════════

async function handleBatteryUpdate(data: any) {
  const battery = parseBattery(data.battery);
  const voltage = parseVoltage(data.voltage);
  await touchStatus(
    battery !== null
      ? { battery_level: battery, battery_voltage: voltage, last_battery_update: new Date(), battery_sensor_error: false }
      : { battery_sensor_error: true, ...(data.voltage !== undefined ? { battery_voltage_raw: Number(data.voltage) || 0 } : {}) }
  );
  if (battery !== null) await logBattery(battery, voltage, "BATTERY_UPDATE");
}

async function handleGPSUpdate(data: any) {
  const lat = Number(data.lat);
  const lon = Number(data.lon);
  const battery = parseBattery(data.battery);
  const voltage = parseVoltage(data.voltage);
  const validFix =
    Number.isFinite(lat) && Number.isFinite(lon) && !(lat === 0 && lon === 0) &&
    Math.abs(lat) <= 90 && Math.abs(lon) <= 180;

  if (!validFix) {
    await handleAlert("GPS_NO_FIX", "invalid coordinates");
    return;
  }

  if (db) {
    await db.collection("gps_logs").add({
      lat,
      lon,
      satellites: Number(data.satellites) || 0,
      hdop: Number(data.hdop) || 0,
      battery,
      voltage,
      timestamp: new Date(),
    });
  }

  await touchStatus({
    last_gps_lat: lat,
    last_gps_lon: lon,
    last_gps_time: new Date(),
    ...(battery !== null ? { battery_level: battery, battery_voltage: voltage, last_battery_update: new Date() } : {}),
  });
}

async function handleMailMetadata(data: any) {
  const battery = parseBattery(data.battery);
  const voltage = parseVoltage(data.voltage);
  if (db) {
    await db.collection("mail_events").add({
      type: "metadata",
      weight: Number(data.weight) || 0,
      battery,
      voltage,
      timestamp: new Date(),
    });
  }
  await touchStatus(battery !== null ? { battery_level: battery, battery_voltage: voltage, last_battery_update: new Date() } : {});
}

async function handleImageUpload(buffer: Buffer, captureIndex: number, weight: string | null) {
  const timestamp = Date.now();

  const result = await new Promise<any>((resolve, reject) => {
    const stream = cloudinary.uploader.upload_stream(
      {
        folder: "smartmailbox/mail_events",
        public_id: `${timestamp}_capture${captureIndex}`,
        resource_type: "image",
        format: "jpg",
        overwrite: false,
      },
      (error, res) => (error ? reject(error) : resolve(res))
    );
    stream.end(buffer);
  });

  if (db) {
    await db.collection("mail_events").add({
      type: "image",
      timestamp: new Date(),
      capture_index: captureIndex,
      image_url: result.secure_url,
      cloudinary_public_id: result.public_id,
      image_width: result.width,
      image_height: result.height,
      image_bytes: result.bytes,
      weight: weight && !isNaN(Number(weight)) ? Number(weight) : null,
    });
  }
  await touchStatus({ last_image_time: new Date() });

  // ─── แจ้งเตือนทุกภาพ (เดิมส่งเฉพาะ capture #2 ซึ่ง firmware ไม่เคยส่ง) ───
  const time = new Date().toLocaleString("th-TH", { timeZone: "Asia/Bangkok" });
  const text = `📬 มีการเปิดตู้จดหมาย\nเวลา: ${time}`;
  await Promise.allSettled([
    sendLINE([
      { type: "text", text },
      { type: "image", originalContentUrl: result.secure_url, previewImageUrl: result.secure_url },
    ]),
    TG_TOKEN && TG_CHAT_ID
      ? axios.post(`https://api.telegram.org/bot${TG_TOKEN}/sendPhoto`, {
          chat_id: TG_CHAT_ID,
          photo: result.secure_url,
          caption: text,
        })
      : Promise.resolve(),
  ]);

  return { image_url: result.secure_url, bytes: result.bytes };
}

async function handleAlert(type: string, detail: string) {
  const base = ALERT_TEXT[type] || `⚠️ ${type}`;
  const msg = type === "LOW_BATTERY" && detail ? `${base}: ${detail.replace(/^Battery:\s*/i, "")}` : base;

  if (db) {
    await db.collection("alerts").add({ type, message: msg, detail, timestamp: new Date() });
  }
  await touchStatus({});

  await Promise.allSettled([
    sendLINE([{ type: "text", text: msg }]),
    TG_TOKEN && TG_CHAT_ID
      ? axios.post(`https://api.telegram.org/bot${TG_TOKEN}/sendMessage`, { chat_id: TG_CHAT_ID, text: msg })
      : Promise.resolve(),
  ]);
}

async function sendLINE(messages: any[]) {
  if (!LINE_TOKEN || !LINE_USER_ID) return;
  await axios.post(
    "https://api.line.me/v2/bot/message/push",
    { to: LINE_USER_ID, messages },
    { headers: { Authorization: `Bearer ${LINE_TOKEN}` } }
  );
}
