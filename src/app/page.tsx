"use client";

// ═══════════════════════════════════════════════════════════════════════
//  Smart Mailbox Dashboard v5 — Dark UI + แผนที่จริง + แกลเลอรี + สถิติ
//  ดึงข้อมูลทุก 60 วินาที (หยุดเมื่อแท็บถูกซ่อน เพื่อประหยัด Firestore reads)
// ═══════════════════════════════════════════════════════════════════════

import { useCallback, useEffect, useMemo, useState } from "react";
import dynamic from "next/dynamic";
import Lightbox, { type Photo } from "@/components/Lightbox";
import { BarChart, LineChart } from "@/components/Charts";
import {
  IconAlert, IconBattery, IconChart, IconCheck, IconClock, IconCopy, IconDoor, IconExternal, IconHome,
  IconImage, IconLogout, IconMail, IconMap, IconRefresh, IconSatellite, IconSettings, IconSignal,
} from "@/components/icons";
import { batteryTone, bkkDayKey, fmtAgo, fmtDate, fmtDateTime, fmtDayKey, fmtTime, fmtWeekday } from "@/lib/format";

const MailboxMap = dynamic(() => import("@/components/MailboxMap"), {
  ssr: false,
  loading: () => <div className="skeleton" style={{ height: 320 }} />,
});

const DEVICE_ID = "MBX-BKK-0042";
const FIRMWARE = "Main v2.5 · CAM v3";
const POLL_MS = 60_000;

type View = "overview" | "map" | "mail" | "stats" | "settings";

type MailEvent = { id: string; timestamp: string | null; type: string; weight: number | null; battery: number | null; voltage: number | null; capture_index: number | null; image_url: string | null };
type Gps = { id: string; lat: number; lon: number; satellites: number; hdop: number; battery: number | null; voltage: number | null; timestamp: string | null };
type Alert = { id: string; type: string; message: string; timestamp: string | null };
type EventsData = {
  status: { online: boolean; last_seen: string | null; battery_level: number | null; battery_updated: string | null; battery_voltage: number | null; battery_voltage_estimated: boolean; battery_sensor_error: boolean };
  today: { opens: number; detections: number };
  mail_events: MailEvent[];
  gps_logs: Gps[];
  alerts: Alert[];
};

const NAV: { id: View; label: string; short: string; icon: (p: any) => JSX.Element; sub: string }[] = [
  { id: "overview", label: "ภาพรวม", short: "ภาพรวม", icon: IconHome, sub: "สถานะตู้และกิจกรรมล่าสุด" },
  { id: "mail", label: "ประวัติซอง", short: "ประวัติ", icon: IconImage, sub: "ภาพจากกล้องและการตรวจจับซอง" },
  { id: "map", label: "แผนที่ตู้", short: "แผนที่", icon: IconMap, sub: "ตำแหน่ง GPS ของตู้" },
  { id: "stats", label: "สถิติ", short: "สถิติ", icon: IconChart, sub: "แนวโน้มการใช้งาน" },
  { id: "settings", label: "ตั้งค่าระบบ", short: "ตั้งค่า", icon: IconSettings, sub: "การเชื่อมต่อและอุปกรณ์" },
];

async function api<T>(url: string): Promise<T> {
  const res = await fetch(url, { cache: "no-store" });
  if (res.status === 401) {
    window.location.href = "/login";
    throw new Error("unauthorized");
  }
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.json();
}

// ═══════════════════════════════════════════════════════════════════════
export default function Home() {
  const [view, setView] = useState<View>("overview");
  const [data, setData] = useState<EventsData | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [now, setNow] = useState(() => Date.now());

  const load = useCallback(async () => {
    setRefreshing(true);
    try {
      setData(await api<EventsData>("/api/events"));
      setError(null);
    } catch (e: any) {
      if (e.message !== "unauthorized") setError("โหลดข้อมูลไม่สำเร็จ — ลองรีเฟรชอีกครั้ง");
    } finally {
      setRefreshing(false);
      setNow(Date.now());
    }
  }, []);

  useEffect(() => {
    load();
    const poll = setInterval(() => { if (!document.hidden) load(); }, POLL_MS);
    const tick = setInterval(() => setNow(Date.now()), 30_000);
    const onVis = () => { if (!document.hidden) load(); };
    document.addEventListener("visibilitychange", onVis);
    return () => { clearInterval(poll); clearInterval(tick); document.removeEventListener("visibilitychange", onVis); };
  }, [load]);

  // จำแท็บล่าสุดไว้ใน URL hash
  useEffect(() => {
    const h = window.location.hash.slice(1) as View;
    if (NAV.some((n) => n.id === h)) setView(h);
  }, []);
  const go = (v: View) => {
    setView(v);
    history.replaceState(null, "", `#${v}`);
    window.scrollTo({ top: 0 });
  };

  const logout = async () => {
    await fetch("/api/login", { method: "DELETE" });
    window.location.href = "/login";
  };

  const st = data?.status;
  const battery = st?.battery_level ?? null;
  const tone = batteryTone(battery);
  const current = NAV.find((n) => n.id === view)!;

  return (
    <div className="app">
      <aside className="sidebar">
        <div className="brand">
          <div className="brand-icon">📬</div>
          <div>
            <div className="brand-name">Smart Mailbox</div>
            <div className="brand-sub">{DEVICE_ID}</div>
          </div>
        </div>
        <nav>
          <ul className="nav">
            {NAV.map((n) => (
              <li key={n.id}>
                <button className={`nav-btn ${view === n.id ? "active" : ""}`} onClick={() => go(n.id)} aria-current={view === n.id ? "page" : undefined}>
                  <n.icon /> {n.label}
                </button>
              </li>
            ))}
          </ul>
        </nav>
        <div className="sidebar-foot">
          <div className="row"><span>ติดต่อล่าสุด</span><b>{st ? fmtAgo(st.last_seen, now) : "—"}</b></div>
          <div className="row" style={{ marginTop: 4 }}><span>เฟิร์มแวร์</span><b>{FIRMWARE}</b></div>
        </div>
      </aside>

      <div className="main">
        <header className="topbar">
          <div>
            <div className="page-title">{current.label}</div>
            <div className="page-sub hide-sm">{current.sub}</div>
          </div>
          <div className="topbar-right">
            {st && (
              <span className={`pill ${st.online ? "good" : "bad"}`} title={st.last_seen ? `ติดต่อล่าสุด ${fmtDateTime(st.last_seen)}` : ""}>
                <span className="dot" /> {st.online ? "ออนไลน์" : "ออฟไลน์"}
              </span>
            )}
            {st && (
              <span
                className={`pill ${!st.online || tone === "good" ? "" : tone}`}
                title={st.battery_updated ? `วัดเมื่อ ${fmtDateTime(st.battery_updated)}` : ""}
              >
                <IconBattery width={16} height={16} /> {battery != null ? `${battery.toFixed(0)}%` : "—"}
                {st.battery_voltage != null && <span className="muted mono hide-sm">· {st.battery_voltage_estimated ? "≈" : ""}{st.battery_voltage.toFixed(1)}V</span>}
                {!st.online && battery != null && <span className="muted hide-sm">(ล่าสุด)</span>}
              </span>
            )}
            <button className={`btn ${refreshing ? "spin" : ""}`} onClick={load} disabled={refreshing} aria-label="รีเฟรช">
              <IconRefresh /> <span className="hide-sm">รีเฟรช</span>
            </button>
            <button className="btn ghost icon" onClick={logout} aria-label="ออกจากระบบ" title="ออกจากระบบ"><IconLogout /></button>
          </div>
        </header>

        <main className="content">
          {error && <div className="banner bad"><IconAlert /> {error}</div>}
          {!data && !error && <LoadingSkeleton />}
          {data && view === "overview" && <OverviewView data={data} now={now} go={go} />}
          {data && view === "map" && <MapView gps={data.gps_logs} />}
          {view === "mail" && <MailView />}
          {view === "stats" && <StatsView />}
          {view === "settings" && <SettingsView logout={logout} />}
        </main>
      </div>

      <nav className="bottom-nav" aria-label="เมนู">
        {NAV.map((n) => (
          <button key={n.id} className={view === n.id ? "active" : ""} onClick={() => go(n.id)}>
            <n.icon /> {n.short}
          </button>
        ))}
      </nav>
    </div>
  );
}

function LoadingSkeleton() {
  return (
    <>
      <div className="grid grid-stats">{[0, 1, 2, 3].map((i) => <div key={i} className="skeleton" style={{ height: 132 }} />)}</div>
      <div className="grid grid-2"><div className="skeleton" style={{ height: 360 }} /><div className="skeleton" style={{ height: 360 }} /></div>
    </>
  );
}

// ═══════════════════════════════════════════════════════════════════════
//  ภาพรวม
// ═══════════════════════════════════════════════════════════════════════
function OverviewView({ data, now, go }: { data: EventsData; now: number; go: (v: View) => void }) {
  const st = data.status;
  const battery = st.battery_level;
  const tone = batteryTone(battery);
  const photos = data.mail_events.filter((e) => e.image_url) as Photo[];
  const latest = photos[0];
  const lastGps = data.gps_logs[0];
  const [lb, setLb] = useState<number | null>(null);
  const offlineLong = st.last_seen && now - new Date(st.last_seen).getTime() > 60 * 60 * 1000;

  // รวมกิจกรรม: ซอง + ภาพ + แจ้งเตือน เรียงตามเวลา
  const feed = useMemo(() => {
    const items = [
      ...data.mail_events.map((e) => ({ kind: e.image_url ? "image" : "ir", id: e.id, t: e.timestamp, e })),
      ...data.alerts.map((a) => ({ kind: "alert", id: a.id, t: a.timestamp, a })),
    ] as any[];
    return items.sort((x, y) => (y.t || "").localeCompare(x.t || "")).slice(0, 8);
  }, [data]);

  return (
    <>
      {offlineLong && (
        <div className="banner warn">
          <IconSignal />
          <div>ตู้ไม่ได้ส่งข้อมูลมา <b>{fmtAgo(st.last_seen, now)}</b> ({fmtDateTime(st.last_seen)}) — ตรวจสอบไฟเลี้ยง, WiFi/4G หรือรีเซ็ต ESP32</div>
        </div>
      )}
      {st.battery_sensor_error && battery == null && (
        <div className="banner warn"><IconBattery /> อ่านค่าแบตเตอรี่ไม่ได้ (ESP32 ส่งค่า 0%) — ตรวจสอบสายวัดแรงดันที่ GPIO34</div>
      )}

      <div className="grid grid-stats">
        <div className="card stat">
          <div className="stat-top"><span className="stat-label">เปิดตู้วันนี้</span><span className="stat-icon"><IconDoor /></span></div>
          <div className="stat-value">{data.today.opens}<span className="stat-unit">ครั้ง</span></div>
          <div className="stat-foot">ถ่ายภาพเมื่อเปิดฝาตู้</div>
        </div>
        <div className="card stat">
          <div className="stat-top"><span className="stat-label">ตรวจพบซองวันนี้</span><span className="stat-icon"><IconMail /></span></div>
          <div className="stat-value">{data.today.detections}<span className="stat-unit">ครั้ง</span></div>
          <div className="stat-foot">จากเซ็นเซอร์ IR ช่องหยอด</div>
        </div>
        <div className="card stat">
          <div className="stat-top">
            <span className="stat-label">แบตเตอรี่{!st.online && battery != null ? " (ค่าล่าสุด)" : ""}</span>
            <span className={`stat-icon ${st.online ? tone : ""}`}><IconBattery /></span>
          </div>
          <div className="stat-value" style={!st.online ? { color: "var(--muted)" } : undefined}>
            {battery != null ? battery.toFixed(0) : "—"}<span className="stat-unit">%</span>
            {st.battery_voltage != null && (
              <span className="stat-volt" title={st.battery_voltage_estimated ? "ประมาณจาก % (firmware ยังไม่ได้ส่งค่าแรงดันจริง)" : "แรงดันที่วัดได้จริง"}>
                {st.battery_voltage_estimated ? "≈ " : ""}{st.battery_voltage.toFixed(2)}<small>V</small>
              </span>
            )}
          </div>
          <div className={`meter ${tone}`} style={!st.online ? { opacity: 0.4 } : undefined}><span style={{ width: `${battery ?? 0}%` }} /></div>
          <div className="stat-foot">
            {battery == null
              ? "ไม่มีข้อมูล"
              : !st.online
                ? `วัดเมื่อ ${fmtAgo(st.battery_updated, now)} · ค่าปัจจุบันไม่ทราบ`
                : `${tone === "good" ? "ปกติ" : tone === "warn" ? "⚠ แบตต่ำ" : "⛔ แบตใกล้หมด"} · LiFePO4 12V${st.battery_voltage_estimated ? " · V โดยประมาณ" : ""}`}
          </div>
        </div>
        <div className="card stat">
          <div className="stat-top"><span className="stat-label">การเชื่อมต่อ</span><span className={`stat-icon ${st.online ? "good" : "bad"}`}><IconSignal /></span></div>
          <div className="stat-value" style={{ fontSize: 24, marginTop: 14 }}>{st.online ? "ออนไลน์" : "ออฟไลน์"}</div>
          <div className="stat-foot"><IconClock width={14} height={14} /> {fmtAgo(st.last_seen, now)}</div>
        </div>
      </div>

      <div className="grid grid-2">
        <div className="card">
          <div className="card-head">
            <div className="card-title"><IconImage /> ภาพล่าสุดจากกล้อง</div>
            <button className="btn ghost" onClick={() => go("mail")}>ดูทั้งหมด <IconExternal /></button>
          </div>
          {latest ? (
            <button className="photo-hero" style={{ width: "100%", padding: 0 }} onClick={() => setLb(0)} aria-label="ขยายภาพล่าสุด">
              <img src={latest.image_url} alt="ภาพล่าสุดจากตู้" />
              <div className="cap">
                <span><b>{fmtDate(latest.timestamp)}</b> · {fmtTime(latest.timestamp)}</span>
                <span className="badge">{fmtAgo(latest.timestamp, now)}</span>
              </div>
            </button>
          ) : (
            <div className="empty"><IconImage /> ยังไม่มีภาพ — กล้องจะถ่ายเมื่อมีการเปิดฝาตู้</div>
          )}
        </div>

        <div className="card">
          <div className="card-head">
            <div className="card-title"><IconMap /> ตำแหน่งตู้</div>
            <button className="btn ghost" onClick={() => go("map")}>แผนที่ใหญ่ <IconExternal /></button>
          </div>
          <MailboxMap points={data.gps_logs.slice(0, 1)} height={260} showTrail={false} />
          <dl className="kv">
            <div><dt>พิกัด</dt><dd className="mono">{lastGps ? `${lastGps.lat.toFixed(5)}, ${lastGps.lon.toFixed(5)}` : "—"}</dd></div>
            <div><dt>อัปเดต GPS</dt><dd>{lastGps ? fmtAgo(lastGps.timestamp, now) : "—"}</dd></div>
          </dl>
        </div>
      </div>

      <div className="card">
        <div className="card-head">
          <div className="card-title"><IconClock /> กิจกรรมล่าสุด</div>
          <span className="card-sub">{feed.length} รายการล่าสุด</span>
        </div>
        {feed.length === 0 ? (
          <div className="empty">ยังไม่มีกิจกรรม — รอ ESP32 ส่งข้อมูลเข้ามา</div>
        ) : (
          <ul className="feed">
            {feed.map((it) => {
              if (it.kind === "alert") {
                const bad = it.a.type === "DOOR_OPENED" || it.a.type === "LOW_BATTERY";
                return (
                  <li key={it.id}>
                    <span className={`feed-ico ${bad ? "bad" : "warn"}`}>{it.a.type === "GPS_NO_FIX" ? <IconSatellite /> : <IconAlert />}</span>
                    <div className="feed-body"><div className="feed-title">{it.a.message}</div><div className="feed-time">{fmtDateTime(it.t)}</div></div>
                    <span className={`badge ${bad ? "bad" : "warn"}`}>แจ้งเตือน</span>
                  </li>
                );
              }
              if (it.kind === "image") {
                const idx = photos.findIndex((p) => p.id === it.id);
                return (
                  <li key={it.id}>
                    <span className="feed-ico"><IconDoor /></span>
                    <div className="feed-body"><div className="feed-title">เปิดฝาตู้ · ถ่ายภาพแล้ว</div><div className="feed-time">{fmtDateTime(it.t)}</div></div>
                    <img className="feed-thumb" src={it.e.image_url} alt="" onClick={() => setLb(idx)} />
                  </li>
                );
              }
              return (
                <li key={it.id}>
                  <span className="feed-ico good"><IconMail /></span>
                  <div className="feed-body">
                    <div className="feed-title">ตรวจพบซองหยอดตู้</div>
                    <div className="feed-time">{fmtDateTime(it.t)}{it.e.battery ? ` · แบต ${it.e.battery.toFixed(0)}%` : ""}{it.e.voltage ? ` (${it.e.voltage.toFixed(2)} V)` : ""}</div>
                  </div>
                  <span className="badge ir">IR</span>
                </li>
              );
            })}
          </ul>
        )}
      </div>

      {lb !== null && <Lightbox photos={photos} index={lb} onClose={() => setLb(null)} onIndex={setLb} />}
    </>
  );
}

// ═══════════════════════════════════════════════════════════════════════
//  แผนที่
// ═══════════════════════════════════════════════════════════════════════
function MapView({ gps }: { gps: Gps[] }) {
  const [trail, setTrail] = useState(true);
  const [copied, setCopied] = useState(false);
  const last = gps[0];
  const coord = last ? `${last.lat.toFixed(6)}, ${last.lon.toFixed(6)}` : "";

  const copy = async () => {
    try { await navigator.clipboard.writeText(coord); setCopied(true); setTimeout(() => setCopied(false), 1500); } catch {}
  };

  return (
    <>
      <div className="card">
        <div className="card-head">
          <div className="card-title"><IconMap /> ตำแหน่งตู้ล่าสุด</div>
          <div className="seg" role="group" aria-label="รูปแบบแผนที่">
            <button className={trail ? "on" : ""} onClick={() => setTrail(true)}>แสดงเส้นทาง</button>
            <button className={!trail ? "on" : ""} onClick={() => setTrail(false)}>เฉพาะล่าสุด</button>
          </div>
        </div>
        <MailboxMap points={gps} height={460} showTrail={trail} />
        {last && (
          <>
            <dl className="kv">
              <div><dt>ละติจูด</dt><dd className="mono">{last.lat.toFixed(6)}</dd></div>
              <div><dt>ลองจิจูด</dt><dd className="mono">{last.lon.toFixed(6)}</dd></div>
              <div><dt>ดาวเทียม</dt><dd>{last.satellites} ดวง</dd></div>
              <div><dt>HDOP (ยิ่งต่ำยิ่งแม่น)</dt><dd>{last.hdop.toFixed(1)} {last.hdop <= 2 ? "· ดีมาก" : last.hdop <= 5 ? "· พอใช้" : "· ไม่แม่น"}</dd></div>
              <div><dt>เวลา</dt><dd>{fmtDateTime(last.timestamp)}</dd></div>
            </dl>
            <div style={{ display: "flex", gap: 8, marginTop: 16, flexWrap: "wrap" }}>
              <a className="btn" href={`https://www.google.com/maps/search/?api=1&query=${last.lat},${last.lon}`} target="_blank" rel="noreferrer"><IconExternal /> เปิดใน Google Maps</a>
              <button className="btn" onClick={copy}>{copied ? <IconCheck /> : <IconCopy />} {copied ? "คัดลอกแล้ว" : "คัดลอกพิกัด"}</button>
            </div>
          </>
        )}
      </div>

      <div className="card">
        <div className="card-head">
          <div className="card-title"><IconSatellite /> ประวัติการส่ง GPS</div>
          <span className="card-sub">{gps.length} ครั้งล่าสุด</span>
        </div>
        {gps.length === 0 ? (
          <div className="empty">ยังไม่มีข้อมูล GPS</div>
        ) : (
          <div className="table-wrap">
            <table>
              <thead><tr><th>เวลา</th><th>พิกัด</th><th className="r">ดาวเทียม</th><th className="r">HDOP</th><th className="r hide-sm">แบต</th></tr></thead>
              <tbody>
                {gps.map((g) => (
                  <tr key={g.id}>
                    <td>{fmtDateTime(g.timestamp)}</td>
                    <td className="mono">{g.lat.toFixed(5)}, {g.lon.toFixed(5)}</td>
                    <td className="r num">{g.satellites}</td>
                    <td className="r num">{g.hdop.toFixed(1)}</td>
                    <td className="r num hide-sm">{g.battery ? `${g.battery.toFixed(0)}%` : "—"}{g.voltage ? <span className="muted"> · {g.voltage.toFixed(2)} V</span> : null}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </>
  );
}

// ═══════════════════════════════════════════════════════════════════════
//  ประวัติซอง (แกลเลอรี + แบ่งหน้า)
// ═══════════════════════════════════════════════════════════════════════
function MailView() {
  const [items, setItems] = useState<MailEvent[]>([]);
  const [next, setNext] = useState<string | null>(null);
  const [hasMore, setHasMore] = useState(false);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState<"all" | "image" | "ir">("all");
  const [lb, setLb] = useState<number | null>(null);

  const loadPage = useCallback(async (before: string | null) => {
    setLoading(true);
    try {
      const q = new URLSearchParams({ limit: "24" });
      if (before) q.set("before", before);
      const j = await api<{ items: MailEvent[]; has_more: boolean; next_before: string | null }>(`/api/mail?${q}`);
      setItems((prev) => (before ? [...prev, ...j.items] : j.items));
      setNext(j.next_before);
      setHasMore(j.has_more);
    } catch {} finally { setLoading(false); }
  }, []);

  useEffect(() => { loadPage(null); }, [loadPage]);

  const shown = items.filter((e) => (filter === "all" ? true : filter === "image" ? !!e.image_url : !e.image_url));
  const photos = shown.filter((e) => e.image_url) as Photo[];
  const groups = useMemo(() => {
    const m = new Map<string, MailEvent[]>();
    shown.forEach((e) => {
      const k = e.timestamp ? bkkDayKey(e.timestamp) : "unknown";
      m.set(k, [...(m.get(k) || []), e]);
    });
    return [...m.entries()];
  }, [shown]);

  return (
    <div className="card">
      <div className="card-head">
        <div className="card-title"><IconImage /> ประวัติซองจดหมาย</div>
        <div className="seg" role="group" aria-label="กรองรายการ">
          <button className={filter === "all" ? "on" : ""} onClick={() => setFilter("all")}>ทั้งหมด</button>
          <button className={filter === "image" ? "on" : ""} onClick={() => setFilter("image")}>มีภาพ</button>
          <button className={filter === "ir" ? "on" : ""} onClick={() => setFilter("ir")}>ตรวจจับ IR</button>
        </div>
      </div>

      {loading && items.length === 0 ? (
        <div className="gallery">{Array.from({ length: 8 }).map((_, i) => <div key={i} className="skeleton" style={{ aspectRatio: "4/3.6" }} />)}</div>
      ) : shown.length === 0 ? (
        <div className="empty"><IconMail /> ไม่มีรายการ</div>
      ) : (
        <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
          {groups.map(([day, list]) => (
            <section key={day} style={{ display: "flex", flexDirection: "column", gap: 12 }}>
              <div className="day-head">{day === "unknown" ? "ไม่ทราบวันที่" : fmtDate(list[0].timestamp)} <span className="muted" style={{ fontWeight: 400 }}>{list.length} รายการ</span></div>
              <div className="gallery">
                {list.map((e) => (
                  <button
                    key={e.id}
                    className="tile"
                    onClick={() => e.image_url && setLb(photos.findIndex((p) => p.id === e.id))}
                    style={{ cursor: e.image_url ? "zoom-in" : "default" }}
                    aria-label={e.image_url ? `ดูภาพ ${fmtDateTime(e.timestamp)}` : `ตรวจพบซอง ${fmtDateTime(e.timestamp)}`}
                  >
                    <div className="tile-media">
                      {e.image_url ? <img src={e.image_url.replace("/upload/", "/upload/c_fill,w_480,h_360,q_auto,f_auto/")} alt="" loading="lazy" /> : <IconMail />}
                    </div>
                    <div className="tile-body">
                      <div>
                        <div className="tile-date">{fmtTime(e.timestamp)} น.</div>
                        <div className="tile-time">{e.image_url ? "เปิดฝาตู้" : "ตรวจพบซอง"}{e.battery ? ` · แบต ${e.battery.toFixed(0)}%` : ""}</div>
                      </div>
                      <span className={`badge ${e.image_url ? "" : "ir"}`}>{e.image_url ? "ภาพ" : "IR"}</span>
                    </div>
                  </button>
                ))}
              </div>
            </section>
          ))}
          {hasMore && (
            <button className="btn" style={{ alignSelf: "center" }} onClick={() => loadPage(next)} disabled={loading}>
              {loading ? "กำลังโหลด..." : "โหลดเพิ่ม"}
            </button>
          )}
        </div>
      )}

      {lb !== null && lb >= 0 && <Lightbox photos={photos} index={lb} onClose={() => setLb(null)} onIndex={setLb} />}
    </div>
  );
}

// ═══════════════════════════════════════════════════════════════════════
//  สถิติ
// ═══════════════════════════════════════════════════════════════════════
type Stats = {
  days: number;
  daily: { date: string; opens: number; detections: number; alerts: number }[];
  hourly: number[];
  battery: { t: string; v: number; volt: number | null }[];
  totals: { opens: number; detections: number; alerts: number; gps: number };
};

function StatsView() {
  const [days, setDays] = useState(7);
  const [s, setS] = useState<Stats | null>(null);
  const [err, setErr] = useState(false);

  useEffect(() => {
    setS(null); setErr(false);
    api<Stats>(`/api/stats?days=${days}`).then(setS).catch(() => setErr(true));
  }, [days]);

  const every = days <= 7 ? 1 : days <= 14 ? 2 : 5;
  const opensBars = s?.daily.map((d) => ({ key: d.date, label: days <= 7 ? fmtWeekday(d.date) : fmtDayKey(d.date).split(" ")[0], value: d.opens, tip: `${fmtDayKey(d.date)} · เปิดตู้` })) ?? [];
  const irBars = s?.daily.map((d) => ({ key: d.date, label: days <= 7 ? fmtWeekday(d.date) : fmtDayKey(d.date).split(" ")[0], value: d.detections, tip: `${fmtDayKey(d.date)} · ตรวจพบซอง` })) ?? [];
  const hourBars = s?.hourly.map((v, h) => ({ key: String(h), label: String(h), value: v, tip: `${String(h).padStart(2, "0")}:00–${String(h).padStart(2, "0")}:59 น.` })) ?? [];
  const batPts = s?.battery.map((p) => ({ t: new Date(p.t).getTime(), v: p.v, tip: `${fmtDateTime(p.t)}${p.volt ? ` · ${p.volt.toFixed(2)} V` : ""}` })) ?? [];
  const xLabels = s ? s.daily.filter((_, i) => i % every === 0).map((d) => ({ t: new Date(d.date + "T00:00:00+07:00").getTime(), label: fmtDayKey(d.date) })) : [];
  if (s && xLabels.length) xLabels.push({ t: new Date(s.daily.at(-1)!.date + "T23:59:59+07:00").getTime(), label: "" });

  return (
    <>
      <div style={{ display: "flex", justifyContent: "flex-end" }}>
        <div className="seg" role="group" aria-label="ช่วงเวลา">
          {[7, 14, 30].map((d) => <button key={d} className={days === d ? "on" : ""} onClick={() => setDays(d)}>{d} วัน</button>)}
        </div>
      </div>

      {err && <div className="banner bad"><IconAlert /> โหลดสถิติไม่สำเร็จ</div>}
      {!s && !err && <LoadingSkeleton />}

      {s && (
        <>
          <div className="grid grid-stats">
            <div className="card stat"><div className="stat-top"><span className="stat-label">เปิดตู้</span><span className="stat-icon"><IconDoor /></span></div><div className="stat-value">{s.totals.opens}<span className="stat-unit">ครั้ง</span></div><div className="stat-foot">ใน {days} วัน</div></div>
            <div className="card stat"><div className="stat-top"><span className="stat-label">ตรวจพบซอง (IR)</span><span className="stat-icon"><IconMail /></span></div><div className="stat-value">{s.totals.detections}<span className="stat-unit">ครั้ง</span></div><div className="stat-foot">เฉลี่ย {(s.totals.detections / days).toFixed(1)} ต่อวัน</div></div>
            <div className="card stat"><div className="stat-top"><span className="stat-label">แจ้งเตือน</span><span className="stat-icon warn"><IconAlert /></span></div><div className="stat-value">{s.totals.alerts}<span className="stat-unit">ครั้ง</span></div><div className="stat-foot">ตู้ถูกเปิด / GPS / แบต</div></div>
            <div className="card stat"><div className="stat-top"><span className="stat-label">ส่ง GPS</span><span className="stat-icon"><IconSatellite /></span></div><div className="stat-value">{s.totals.gps}<span className="stat-unit">ครั้ง</span></div><div className="stat-foot">เป้าหมาย {days * 3} ครั้ง</div></div>
          </div>

          <div className="grid grid-2-even">
            <div className="card">
              <div className="card-head"><div className="card-title"><IconDoor /> การเปิดตู้ต่อวัน</div></div>
              <BarChart data={opensBars} unit=" ครั้ง" labelEvery={every} />
            </div>
            <div className="card">
              <div className="card-head"><div className="card-title"><IconMail /> การตรวจพบซองต่อวัน</div></div>
              <BarChart data={irBars} unit=" ครั้ง" labelEvery={every} />
            </div>
          </div>

          <div className="grid grid-2-even">
            <div className="card">
              <div className="card-head"><div className="card-title"><IconClock /> ช่วงเวลาที่เปิดตู้บ่อย</div><span className="card-sub">รวม {days} วัน</span></div>
              <BarChart data={hourBars} unit=" ครั้ง" labelEvery={3} />
            </div>
            <div className="card">
              <div className="card-head"><div className="card-title"><IconBattery /> ระดับแบตเตอรี่</div><span className="card-sub">{batPts.length} จุดข้อมูล</span></div>
              {batPts.length ? <LineChart data={batPts} xLabels={xLabels} /> : <div className="empty">ยังไม่มีประวัติแบตเตอรี่ในช่วงนี้</div>}
            </div>
          </div>

          <div className="card">
            <details className="table-toggle">
              <summary>📋 ดูข้อมูลรายวันแบบตาราง</summary>
              <div className="table-wrap">
                <table>
                  <thead><tr><th>วันที่</th><th className="r">เปิดตู้</th><th className="r">ตรวจพบซอง</th><th className="r">แจ้งเตือน</th></tr></thead>
                  <tbody>
                    {[...s.daily].reverse().map((d) => (
                      <tr key={d.date}><td>{fmtWeekday(d.date)} {fmtDayKey(d.date)}</td><td className="r num">{d.opens}</td><td className="r num">{d.detections}</td><td className="r num">{d.alerts}</td></tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </details>
          </div>
        </>
      )}
    </>
  );
}

// ═══════════════════════════════════════════════════════════════════════
//  ตั้งค่า
// ═══════════════════════════════════════════════════════════════════════
function SettingsView({ logout }: { logout: () => void }) {
  const [cfg, setCfg] = useState<Record<string, boolean> | null>(null);
  const [copied, setCopied] = useState(false);
  const endpoint = typeof window !== "undefined" ? `${window.location.origin}/api/receiveEvent` : "/api/receiveEvent";

  useEffect(() => { api<Record<string, boolean>>("/api/settings").then(setCfg).catch(() => {}); }, []);

  const rows: [string, string, string][] = [
    ["firestore", "Firebase Firestore", "ฐานข้อมูล (FIREBASE_SERVICE_ACCOUNT)"],
    ["cloudinary", "Cloudinary", "เก็บภาพจากกล้อง"],
    ["line", "LINE แจ้งเตือน", "LINE_TOKEN + LINE_USER_ID"],
    ["telegram", "Telegram แจ้งเตือน", "TELEGRAM_TOKEN + TELEGRAM_CHAT_ID"],
    ["device_token_custom", "Device token เฉพาะตัว", "DEVICE_TOKEN (ไม่ได้ตั้ง = ใช้ token เดิม)"],
    ["session_secret", "Session secret", "SESSION_SECRET (แนะนำให้ตั้ง)"],
  ];

  return (
    <>
      <div className="grid grid-2-even">
        <div className="card">
          <div className="card-head"><div className="card-title"><IconSettings /> สถานะการเชื่อมต่อบริการ</div></div>
          <ul className="check-list">
            {rows.map(([k, name, hint]) => (
              <li key={k}>
                <div><div>{name}</div><div className="muted" style={{ fontSize: 12 }}>{hint}</div></div>
                {cfg == null ? <span className="muted">…</span> : cfg[k] ? <span className="badge" style={{ background: "var(--good-soft)", color: "var(--good)" }}><IconCheck width={12} height={12} /> พร้อม</span> : <span className="badge warn">ยังไม่ตั้ง</span>}
              </li>
            ))}
          </ul>
        </div>

        <div className="card">
          <div className="card-head"><div className="card-title"><IconMail /> ข้อมูลอุปกรณ์</div></div>
          <dl className="kv" style={{ marginTop: 0 }}>
            <div><dt>Device ID</dt><dd>{DEVICE_ID}</dd></div>
            <div><dt>Firmware</dt><dd>{FIRMWARE}</dd></div>
            <div><dt>ส่ง GPS</dt><dd>08:00, 13:00, 18:00</dd></div>
            <div><dt>ส่งสถานะแบต</dt><dd>ทุก 5 นาที</dd></div>
            <div><dt>เกณฑ์แบตต่ำ</dt><dd>20% (≈ 12.4 V)</dd></div>
            <div><dt>แบตเตอรี่</dt><dd>LiFePO4 12V · เต็ม 14.4 V</dd></div>
            <div><dt>ถือว่าออฟไลน์เมื่อ</dt><dd>เงียบเกิน 15 นาที</dd></div>
          </dl>
          <div style={{ marginTop: 20 }}>
            <div className="muted" style={{ fontSize: 13, marginBottom: 6 }}>ใส่ URL นี้ใน <span className="mono">CLOUD_URL</span> ของ SmartMailbox_Main.ino</div>
            <div className="code-box">
              <code>{endpoint}</code>
              <button className="btn icon ghost" aria-label="คัดลอก" onClick={async () => { try { await navigator.clipboard.writeText(endpoint); setCopied(true); setTimeout(() => setCopied(false), 1500); } catch {} }}>
                {copied ? <IconCheck /> : <IconCopy />}
              </button>
            </div>
          </div>
        </div>
      </div>

      <div className="card" style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12, flexWrap: "wrap" }}>
        <div><div style={{ fontWeight: 600 }}>ออกจากระบบ</div><div className="muted" style={{ fontSize: 13 }}>ระบบจะจำการล็อกอินไว้ 7 วัน</div></div>
        <button className="btn" onClick={logout}><IconLogout /> ออกจากระบบ</button>
      </div>
    </>
  );
}
