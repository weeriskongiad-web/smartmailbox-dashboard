"use client";

// ═══════════════════════════════════════════════════════════════════════
//  แผนที่จริง — Leaflet + OpenStreetMap (CARTO Dark tiles, ไม่ต้องใช้ API key)
// ═══════════════════════════════════════════════════════════════════════

import { useEffect, useRef } from "react";
import "leaflet/dist/leaflet.css";
import { fmtDateTime } from "@/lib/format";

export type GpsPoint = { id: string; lat: number; lon: number; satellites: number; hdop: number; timestamp: string | null };

export default function MailboxMap({ points, height = 320, showTrail = true }: { points: GpsPoint[]; height?: number; showTrail?: boolean }) {
  const elRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<any>(null);
  const layerRef = useRef<any>(null);

  const valid = points.filter((p) => Number.isFinite(p.lat) && Number.isFinite(p.lon) && !(p.lat === 0 && p.lon === 0));
  const key = valid.map((p) => p.id).join(",");

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const L = (await import("leaflet")).default;
      if (cancelled || !elRef.current) return;

      if (!mapRef.current) {
        mapRef.current = L.map(elRef.current, { zoomControl: true, attributionControl: true, scrollWheelZoom: false });
        // OSM tiles (ไม่ต้องใช้ API key) — ทำเป็นโทนมืดด้วย CSS filter (.map-dark)
        L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
          maxZoom: 19,
          className: "map-dark",
          attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
        }).addTo(mapRef.current);
        mapRef.current.setView([13.7563, 100.5018], 11);
      }

      const map = mapRef.current;
      layerRef.current?.remove();
      const group = L.layerGroup().addTo(map);
      layerRef.current = group;

      if (!valid.length) return;
      const [latest, ...older] = valid;

      if (showTrail && older.length) {
        const line = valid.map((p) => [p.lat, p.lon]) as [number, number][];
        L.polyline(line, { color: "#0ea5c4", weight: 2, opacity: 0.6, dashArray: "4 6" }).addTo(group);
        older.forEach((p) =>
          L.circleMarker([p.lat, p.lon], { radius: 4, color: "#111a2e", weight: 2, fillColor: "#0ea5c4", fillOpacity: 0.8 })
            .bindPopup(`<b>${fmtDateTime(p.timestamp)}</b><br/>${p.lat.toFixed(6)}, ${p.lon.toFixed(6)}<br/>ดาวเทียม ${p.satellites} · HDOP ${p.hdop.toFixed(1)}`)
            .addTo(group)
        );
      }

      // วงความคลาดเคลื่อนโดยประมาณ (HDOP × ~5 m)
      const accuracy = Math.max(10, (latest.hdop || 1) * 5);
      L.circle([latest.lat, latest.lon], { radius: accuracy, color: "#22d3ee", weight: 1, fillColor: "#22d3ee", fillOpacity: 0.08 }).addTo(group);

      const icon = L.divIcon({ className: "", html: '<div class="mbx-pin"></div>', iconSize: [22, 22], iconAnchor: [11, 11] });
      L.marker([latest.lat, latest.lon], { icon, title: "ตำแหน่งตู้ล่าสุด" })
        .bindPopup(`<b>ตำแหน่งล่าสุด</b><br/>${fmtDateTime(latest.timestamp)}<br/>${latest.lat.toFixed(6)}, ${latest.lon.toFixed(6)}<br/>ความแม่นยำ ~${Math.round(accuracy)} m`)
        .addTo(group);

      if (showTrail && older.length) {
        map.fitBounds(L.latLngBounds(valid.map((p) => [p.lat, p.lon])), { padding: [40, 40], maxZoom: 17 });
      } else {
        map.setView([latest.lat, latest.lon], 16);
      }
    })();
    return () => { cancelled = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, showTrail]);

  useEffect(() => () => { mapRef.current?.remove(); mapRef.current = null; }, []);

  return (
    <div className="map" style={{ height }}>
      <div ref={elRef} style={{ position: "absolute", inset: 0 }} role="region" aria-label="แผนที่ตำแหน่งตู้" />
      {!valid.length && (
        <div className="empty" style={{ position: "absolute", inset: 12, zIndex: 500, background: "rgba(7,11,22,0.8)" }}>
          ยังไม่มีพิกัด GPS — ระบบส่ง GPS วันละ 3 ครั้ง (08:00, 13:00, 18:00)
        </div>
      )}
    </div>
  );
}
