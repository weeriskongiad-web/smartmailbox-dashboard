import { toIso } from "@/lib/time";

/** ถือว่าออนไลน์ถ้าติดต่อมาภายใน 15 นาที (firmware ส่งแบตทุก 5 นาที) */
export const ONLINE_WINDOW_MS = 15 * 60 * 1000;

export function serializeMail(doc: any) {
  const d = doc.data();
  return {
    id: doc.id,
    timestamp: toIso(d.timestamp),
    type: d.type || (d.image_url ? "image" : "metadata"),
    weight: typeof d.weight === "number" ? d.weight : null,
    battery: typeof d.battery === "number" && d.battery > 0 ? d.battery : null,
    voltage: typeof d.voltage === "number" && d.voltage > 0 ? d.voltage : null,
    capture_index: d.capture_index ?? null,
    image_url: d.image_url ?? null,
  };
}

export function serializeGps(doc: any) {
  const d = doc.data();
  return {
    id: doc.id,
    lat: Number(d.lat),
    lon: Number(d.lon),
    satellites: Number(d.satellites) || 0,
    hdop: Number(d.hdop) || 0,
    battery: typeof d.battery === "number" && d.battery > 0 ? d.battery : null,
    voltage: typeof d.voltage === "number" && d.voltage > 0 ? d.voltage : null,
    timestamp: toIso(d.timestamp),
  };
}

export function serializeAlert(doc: any) {
  const d = doc.data();
  return {
    id: doc.id,
    type: d.type,
    message: d.message,
    timestamp: toIso(d.timestamp),
  };
}
