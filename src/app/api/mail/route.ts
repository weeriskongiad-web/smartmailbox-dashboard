// ═══════════════════════════════════════════════════════════════════════
//  GET /api/mail?before=<ISO>&limit=24&kind=all|image — ประวัติซองแบบแบ่งหน้า
// ═══════════════════════════════════════════════════════════════════════

import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/firestore";
import { serializeMail } from "@/lib/serialize";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  if (!db) return NextResponse.json({ error: "Firestore not connected" }, { status: 500 });

  const params = request.nextUrl.searchParams;
  const limit = Math.min(Math.max(parseInt(params.get("limit") || "24") || 24, 1), 60);
  const before = params.get("before");

  try {
    let query = db.collection("mail_events").orderBy("timestamp", "desc");
    if (before) {
      const d = new Date(before);
      if (!isNaN(d.getTime())) query = query.where("timestamp", "<", d);
    }
    const snap = await query.limit(limit + 1).get();
    const docs = snap.docs.slice(0, limit).map(serializeMail);

    return NextResponse.json({
      items: docs,
      has_more: snap.docs.length > limit,
      next_before: docs.at(-1)?.timestamp ?? null,
    });
  } catch (error) {
    console.error("[GET /api/mail]", error);
    return NextResponse.json({ error: "Failed to load mail" }, { status: 500 });
  }
}
