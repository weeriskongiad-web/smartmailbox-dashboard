// การจัดรูปแบบวันเวลาฝั่งหน้าเว็บ — บังคับเวลาไทยเสมอ ไม่ขึ้นกับเครื่องผู้ใช้
const TZ = "Asia/Bangkok";

export const fmtDateTime = (iso?: string | null) =>
  iso ? new Date(iso).toLocaleString("th-TH", { timeZone: TZ, day: "numeric", month: "short", year: "2-digit", hour: "2-digit", minute: "2-digit" }) : "—";

export const fmtDate = (iso?: string | null) =>
  iso ? new Date(iso).toLocaleDateString("th-TH", { timeZone: TZ, weekday: "short", day: "numeric", month: "short" }) : "—";

export const fmtTime = (iso?: string | null) =>
  iso ? new Date(iso).toLocaleTimeString("th-TH", { timeZone: TZ, hour: "2-digit", minute: "2-digit" }) : "—";

export const fmtDayKey = (key: string) =>
  new Date(key + "T00:00:00+07:00").toLocaleDateString("th-TH", { timeZone: TZ, day: "numeric", month: "short" });

export const fmtWeekday = (key: string) =>
  new Date(key + "T00:00:00+07:00").toLocaleDateString("th-TH", { timeZone: TZ, weekday: "short" });

export const bkkDayKey = (iso: string) =>
  new Date(new Date(iso).getTime() + 7 * 3600 * 1000).toISOString().slice(0, 10);

export function fmtAgo(iso?: string | null, now = Date.now()): string {
  if (!iso) return "ไม่เคยติดต่อ";
  const s = Math.max(0, Math.round((now - new Date(iso).getTime()) / 1000));
  if (s < 60) return "เมื่อสักครู่";
  const m = Math.round(s / 60);
  if (m < 60) return `${m} นาทีที่แล้ว`;
  const h = Math.round(m / 60);
  if (h < 48) return `${h} ชั่วโมงที่แล้ว`;
  return `${Math.round(h / 24)} วันที่แล้ว`;
}

export function batteryTone(b: number | null | undefined): "good" | "warn" | "bad" {
  if (b == null) return "warn";
  if (b < 10) return "bad";
  if (b < 20) return "warn";
  return "good";
}
