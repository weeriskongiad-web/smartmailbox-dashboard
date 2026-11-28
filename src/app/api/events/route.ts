// ═══════════════════════════════════════════════════════════════════════
//  GET /api/events — ข้อมูลหน้าภาพรวม (ต้องล็อกอิน — ตรวจใน middleware)
// ═══════════════════════════════════════════════════════════════════════

import { NextResponse } from "next/server";
import { db } from "@/lib/firestore";
import { startOfBkkDay, toIso } from "@/lib/time";
import { ONLINE_WINDOW_MS, serializeAlert, serializeGps, serializeMail } from "@/lib/serialize";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  if (!db) {
    return NextResponse.json({ error: "Firestore not connected" }, { status: 500 });
  }

  try {
    const todayStart = startOfBkkDay();

    const [statusDoc, mailSnap, todaySnap, gpsSnap, alertSnap] = await Promise.all([
      db.collection("mailbox_status").doc("current").get(),
      db.collection("mail_events").orderBy("timestamp", "desc").limit(8).get(),
      // นับเฉพาะวันนี้ (เวลาไทย) — ดึงแค่ field type เพื่อลดขนาดข้อมูล
      db.collection("mail_events").where("timestamp", ">=", todayStart).select("type", "image_url").limit(500).get(),
      db.collection("gps_logs").orderBy("timestamp", "desc").limit(20).get(),
      db.collection("alerts").orderBy("timestamp", "desc").limit(10).get(),
    ]);

    const mailEvents = mailSnap.docs.map(serializeMail);
    const gpsLogs = gpsSnap.docs.map(serializeGps);
    const alerts = alertSnap.docs.map(serializeAlert);

    let todayOpens = 0;
    let todayDetections = 0;
    todaySnap.docs.forEach((doc) => {
      const d = doc.data();
      if (d.type === "image" || d.image_url) todayOpens++;
      else todayDetections++;
    });

    const s = statusDoc.exists ? statusDoc.data()! : {};

    // เวลาติดต่อล่าสุด: ใช้ last_seen ถ้ามี ไม่งั้นหาค่าล่าสุดจากทุกแหล่ง (ข้อมูลเก่า)
    const candidates = [
      toIso(s.last_seen),
      toIso(s.last_battery_update),
      toIso(s.last_gps_time),
      mailEvents[0]?.timestamp,
      alerts[0]?.timestamp,
    ].filter(Boolean) as string[];
    const lastSeen = candidates.sort().at(-1) ?? null;
    const online = !!lastSeen && Date.now() - new Date(lastSeen).getTime() < ONLINE_WINDOW_MS;

    const battery =
      typeof s.battery_level === "number" && s.battery_level > 0
        ? s.battery_level
        : mailEvents.find((e) => e.battery)?.battery ?? gpsLogs.find((g) => g.battery)?.battery ?? null;

    return NextResponse.json({
      status: {
        online,
        last_seen: lastSeen,
        battery_level: battery,
        battery_updated: toIso(s.last_battery_update),
        battery_sensor_error: !!s.battery_sensor_error,
        last_gps_lat: s.last_gps_lat ?? null,
        last_gps_lon: s.last_gps_lon ?? null,
        last_gps_time: toIso(s.last_gps_time),
      },
      today: { opens: todayOpens, detections: todayDetections },
      mail_events: mailEvents,
      gps_logs: gpsLogs,
      alerts,
      timestamp: new Date().toISOString(),
    });
  } catch (error) {
    console.error("[GET /api/events]", error);
    return NextResponse.json({ error: "Failed to load data" }, { status: 500 });
  }
}
