// ═══════════════════════════════════════════════════════════════════════
//  เวลาไทย (UTC+7, ไม่มี DST) — Vercel รันเป็น UTC จึงต้องคำนวณเอง
// ═══════════════════════════════════════════════════════════════════════

export const BKK_OFFSET_MS = 7 * 60 * 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;

/** เวลาเที่ยงคืนของวันนี้ (เวลาไทย) เป็น Date (UTC instant) */
export function startOfBkkDay(now: Date = new Date()): Date {
  const local = now.getTime() + BKK_OFFSET_MS;
  return new Date(Math.floor(local / DAY_MS) * DAY_MS - BKK_OFFSET_MS);
}

/** คีย์วันที่แบบไทย "YYYY-MM-DD" */
export function bkkDateKey(d: Date): string {
  return new Date(d.getTime() + BKK_OFFSET_MS).toISOString().slice(0, 10);
}

/** แปลง Firestore Timestamp / Date / string → ISO string (หรือ null) */
export function toIso(value: any): string | null {
  if (!value) return null;
  if (typeof value.toDate === "function") return value.toDate().toISOString();
  if (value instanceof Date) return value.toISOString();
  if (typeof value === "object" && typeof value._seconds === "number") {
    return new Date(value._seconds * 1000).toISOString();
  }
  const d = new Date(value);
  return isNaN(d.getTime()) ? null : d.toISOString();
}
