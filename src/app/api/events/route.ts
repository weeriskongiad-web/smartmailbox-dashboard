// ═══════════════════════════════════════════════════════════════════════
//  GET /api/events — ข้อมูลหน้าภาพรวม (ต้องล็อกอิน — ตรวจใน middleware)
// ═══════════════════════════════════════════════════════════════════════

import { NextResponse } from "next/server";
import { db } from "@/lib/firestore";
import { startOfBkkDay, toIso } from "@/lib/time";
import { percentToVoltageLFP } from "@/lib/battery";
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

    // แบต: ใช้ค่าล่าสุดที่ "อ่านได้จริง" พร้อมเวลาที่วัด (ไม่เอา 0 ซึ่งคือเซ็นเซอร์อ่านไม่ได้)
    const batteryCandidates = [
      typeof s.battery_level === "number" && s.battery_level > 0
        ? { v: s.battery_level, volt: typeof s.battery_voltage === "number" ? s.battery_voltage : null, t: toIso(s.last_battery_update) || toIso(s.last_gps_time) }
        : null,
      ...mailEvents.filter((e) => e.battery).map((e) => ({ v: e.battery as number, volt: e.voltage, t: e.timestamp })),
      ...gpsLogs.filter((g) => g.battery).map((g) => ({ v: g.battery as number, volt: g.voltage, t: g.timestamp })),
    ].filter((c): c is { v: number; volt: number | null; t: string | null } => !!c);
    batteryCandidates.sort((a, b) => (b.t || "").localeCompare(a.t || ""));
    const battery = batteryCandidates[0]?.v ?? null;
    const batteryAt = batteryCandidates[0]?.t ?? null;
    // แรงดัน: ใช้ค่าวัดจริงถ้ามี (firmware v2.5+) ไม่งั้นประมาณจาก %
    const measuredVolt = batteryCandidates[0]?.volt ?? null;
    const voltage = measuredVolt ?? (battery != null ? Math.round(percentToVoltageLFP(battery) * 100) / 100 : null);

    return NextResponse.json({
      status: {
        online,
        last_seen: lastSeen,
        battery_level: battery,
        battery_updated: batteryAt,
        battery_voltage: voltage,
        battery_voltage_estimated: measuredVolt == null && voltage != null,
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
