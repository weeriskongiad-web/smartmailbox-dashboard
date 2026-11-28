"use client";

// ═══════════════════════════════════════════════════════════════════════
//  กราฟ SVG น้ำหนักเบา — แท่ง (BarChart) และเส้น (LineChart) พร้อม tooltip
//  สีเดียว (single series) จึงไม่ต้องมี legend — ชื่อกราฟบอกความหมาย
// ═══════════════════════════════════════════════════════════════════════

import { useEffect, useRef, useState } from "react";

const MARK = "var(--chart)";

function useWidth<T extends HTMLElement>() {
  const ref = useRef<T>(null);
  const [w, setW] = useState(600);
  useEffect(() => {
    if (!ref.current) return;
    const ro = new ResizeObserver(([e]) => setW(Math.max(240, e.contentRect.width)));
    ro.observe(ref.current);
    return () => ro.disconnect();
  }, []);
  return [ref, w] as const;
}

function niceMax(v: number) {
  if (v <= 4) return 4;
  const pow = Math.pow(10, Math.floor(Math.log10(v)));
  const n = v / pow;
  return (n <= 2 ? 2 : n <= 5 ? 5 : 10) * pow;
}

// ─── Bar chart ─────────────────────────────────────────────────────────
export type Bar = { key: string; label: string; value: number; tip: string };

export function BarChart({ data, height = 220, unit = "", labelEvery = 1 }: { data: Bar[]; height?: number; unit?: string; labelEvery?: number }) {
  const [ref, width] = useWidth<HTMLDivElement>();
  const [hover, setHover] = useState<number | null>(null);

  const pad = { t: 12, r: 8, b: 26, l: 30 };
  const iw = width - pad.l - pad.r;
  const ih = height - pad.t - pad.b;
  const max = niceMax(Math.max(1, ...data.map((d) => d.value)));
  const ticks = [0, max / 2, max];
  const slot = iw / Math.max(1, data.length);
  const bw = Math.max(4, Math.min(36, slot - 6));
  const y = (v: number) => pad.t + ih - (v / max) * ih;

  return (
    <div className="chart" ref={ref} onMouseLeave={() => setHover(null)}>
      <svg width={width} height={height} role="img" aria-label="กราฟแท่ง">
        {ticks.map((t) => (
          <g key={t}>
            <line className="grid-line" x1={pad.l} x2={width - pad.r} y1={y(t)} y2={y(t)} strokeDasharray={t === 0 ? undefined : "2 4"} />
            <text className="axis-text" x={pad.l - 8} y={y(t) + 4} textAnchor="end">{Number.isInteger(t) ? t : t.toFixed(1)}</text>
          </g>
        ))}
        {data.map((d, i) => {
          const x = pad.l + i * slot + (slot - bw) / 2;
          const h = Math.max(0, (d.value / max) * ih);
          const r = Math.min(4, bw / 2, h);
          const top = pad.t + ih - h;
          return (
            <g key={d.key} onMouseEnter={() => setHover(i)} onFocus={() => setHover(i)} tabIndex={0} aria-label={d.tip}>
              <rect x={pad.l + i * slot} y={pad.t} width={slot} height={ih} fill="transparent" />
              {h > 0 && (
                <path
                  d={`M${x},${pad.t + ih} V${top + r} Q${x},${top} ${x + r},${top} H${x + bw - r} Q${x + bw},${top} ${x + bw},${top + r} V${pad.t + ih} Z`}
                  fill={MARK}
                  opacity={hover === null || hover === i ? 1 : 0.45}
                />
              )}
              {i % labelEvery === 0 && (
                <text className="axis-text" x={x + bw / 2} y={height - 8} textAnchor="middle">{d.label}</text>
              )}
            </g>
          );
        })}
      </svg>
      {hover !== null && data[hover] && (
        <div className="chart-tip" style={{ left: pad.l + hover * slot + slot / 2, top: y(data[hover].value) }}>
          <b>{data[hover].value}{unit}</b>
          <span>{data[hover].tip}</span>
        </div>
      )}
    </div>
  );
}

// ─── Line chart (ค่า 0–100) ───────────────────────────────────────────
export type Pt = { t: number; v: number; tip: string };

export function LineChart({ data, height = 220, unit = "%", min = 0, max = 100, xLabels }: { data: Pt[]; height?: number; unit?: string; min?: number; max?: number; xLabels: { t: number; label: string }[] }) {
  const [ref, width] = useWidth<HTMLDivElement>();
  const [hover, setHover] = useState<number | null>(null);

  const pad = { t: 12, r: 12, b: 26, l: 36 };
  const iw = width - pad.l - pad.r;
  const ih = height - pad.t - pad.b;
  const t0 = xLabels[0]?.t ?? data[0]?.t ?? 0;
  const t1 = xLabels.at(-1)?.t ?? data.at(-1)?.t ?? 1;
  const x = (t: number) => pad.l + ((t - t0) / Math.max(1, t1 - t0)) * iw;
  const y = (v: number) => pad.t + ih - ((v - min) / (max - min)) * ih;
  const path = data.map((p, i) => `${i ? "L" : "M"}${x(p.t).toFixed(1)},${y(p.v).toFixed(1)}`).join(" ");

  const onMove = (e: React.MouseEvent<SVGSVGElement>) => {
    if (!data.length) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const mx = e.clientX - rect.left;
    let best = 0;
    data.forEach((p, i) => { if (Math.abs(x(p.t) - mx) < Math.abs(x(data[best].t) - mx)) best = i; });
    setHover(best);
  };

  const h = hover !== null ? data[hover] : null;

  return (
    <div className="chart" ref={ref}>
      <svg width={width} height={height} onMouseMove={onMove} onMouseLeave={() => setHover(null)} role="img" aria-label="กราฟเส้น">
        {[min, (min + max) / 2, max].map((t) => (
          <g key={t}>
            <line className="grid-line" x1={pad.l} x2={width - pad.r} y1={y(t)} y2={y(t)} strokeDasharray={t === min ? undefined : "2 4"} />
            <text className="axis-text" x={pad.l - 8} y={y(t) + 4} textAnchor="end">{t}{unit}</text>
          </g>
        ))}
        {/* เส้นเกณฑ์แบตต่ำ 20% */}
        <line x1={pad.l} x2={width - pad.r} y1={y(20)} y2={y(20)} stroke="var(--warn)" strokeOpacity={0.5} strokeDasharray="4 4" />
        <text x={width - pad.r} y={y(20) - 4} textAnchor="end" fill="var(--warn)" fontSize={10} opacity={0.8}>แบตต่ำ 20%</text>

        {xLabels.map((l) => (
          <text key={l.t} className="axis-text" x={x(l.t)} y={height - 8} textAnchor="middle">{l.label}</text>
        ))}
        {data.length > 1 && <path d={`${path} L${x(data.at(-1)!.t)},${y(min)} L${x(data[0].t)},${y(min)} Z`} fill={MARK} opacity={0.12} />}
        {data.length > 1 && <path d={path} fill="none" stroke={MARK} strokeWidth={2} strokeLinejoin="round" />}
        {data.length === 1 && <circle cx={x(data[0].t)} cy={y(data[0].v)} r={4} fill={MARK} />}
        {h && (
          <g>
            <line x1={x(h.t)} x2={x(h.t)} y1={pad.t} y2={pad.t + ih} stroke="var(--border-strong)" />
            <circle cx={x(h.t)} cy={y(h.v)} r={5} fill={MARK} stroke="var(--surface)" strokeWidth={2} />
          </g>
        )}
      </svg>
      {h && (
        <div className="chart-tip" style={{ left: Math.min(Math.max(x(h.t), 70), width - 70), top: y(h.v) }}>
          <b>{h.v.toFixed(1)}{unit}</b>
          <span>{h.tip}</span>
        </div>
      )}
    </div>
  );
}
