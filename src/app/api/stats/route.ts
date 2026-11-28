// ═══════════════════════════════════════════════════════════════════════
//  GET /api/stats?days=7 — สถิติรายวัน + ประวัติแบตเตอรี่
//  แคชในหน่วยความจำ 5 นาที เพื่อประหยัด Firestore reads
// ═══════════════════════════════════════════════════════════════════════

import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/firestore";
import { bkkDateKey, startOfBkkDay, toIso } from "@/lib/time";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const CACHE_MS = 5 * 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;
const cache = new Map<number, { at: number; body: any }>();

export async function GET(request: NextRequest) {
  if (!db) return NextResponse.json({ error: "Firestore not connected" }, { status: 500 });

  const days = [7, 14, 30].includes(Number(request.nextUrl.searchParams.get("days")))
    ? Number(request.nextUrl.searchParams.get("days"))
    : 7;

  const hit = cache.get(days);
  if (hit && Date.now() - hit.at < CACHE_MS) return NextResponse.json(hit.body);

  try {
    const from = new Date(startOfBkkDay().getTime() - (days - 1) * DAY_MS);

    const [mailSnap, batSnap, gpsSnap, alertSnap] = await Promise.all([
      db.collection("mail_events").where("timestamp", ">=", from).select("timestamp", "type", "image_url", "battery", "voltage").limit(2000).get(),
      db.collection("battery_logs").where("timestamp", ">=", from).orderBy("timestamp", "asc").limit(2000).get(),
      db.collection("gps_logs").where("timestamp", ">=", from).select("timestamp").limit(500).get(),
      db.collection("alerts").where("timestamp", ">=", from).select("timestamp", "type").limit(1000).get(),
    ]);

    // ─── สร้างแถวรายวัน (ครบทุกวัน แม้วันที่ไม่มีข้อมูล) ──────────────
    const daily: Record<string, { date: string; opens: number; detections: number; alerts: number }> = {};
    for (let i = 0; i < days; i++) {
      const key = bkkDateKey(new Date(from.getTime() + i * DAY_MS));
      daily[key] = { date: key, opens: 0, detections: 0, alerts: 0 };
    }

    const hourly = new Array(24).fill(0); // ช่วงเวลาที่ตู้ถูกเปิดบ่อย
    const batteryPoints: { t: string; v: number; volt: number | null }[] = [];

    mailSnap.docs.forEach((doc) => {
      const d = doc.data();
      const ts = d.timestamp?.toDate?.() as Date;
      if (!ts) return;
      const row = daily[bkkDateKey(ts)];
      const isImage = d.type === "image" || !!d.image_url;
      if (row) isImage ? row.opens++ : row.detections++;
      if (isImage) hourly[new Date(ts.getTime() + 7 * 3600 * 1000).getUTCHours()]++;
      if (typeof d.battery === "number" && d.battery > 0) batteryPoints.push({ t: ts.toISOString(), v: d.battery, volt: typeof d.voltage === "number" ? d.voltage : null });
    });

    alertSnap.docs.forEach((doc) => {
      const ts = doc.data().timestamp?.toDate?.() as Date;
      const row = ts && daily[bkkDateKey(ts)];
      if (row) row.alerts++;
    });

    batSnap.docs.forEach((doc) => {
      const d = doc.data();
      const t = toIso(d.timestamp);
      if (t && typeof d.battery === "number") batteryPoints.push({ t, v: d.battery, volt: typeof d.voltage === "number" ? d.voltage : null });
    });
    batteryPoints.sort((a, b) => a.t.localeCompare(b.t));

    const rows = Object.values(daily);
    const body = {
      days,
      daily: rows,
      hourly,
      battery: batteryPoints,
      totals: {
        opens: rows.reduce((s, r) => s + r.opens, 0),
        detections: rows.reduce((s, r) => s + r.detections, 0),
        alerts: rows.reduce((s, r) => s + r.alerts, 0),
        gps: gpsSnap.size,
      },
      generated_at: new Date().toISOString(),
    };

    cache.set(days, { at: Date.now(), body });
    return NextResponse.json(body);
  } catch (error) {
    console.error("[GET /api/stats]", error);
    return NextResponse.json({ error: "Failed to load stats" }, { status: 500 });
  }
}
