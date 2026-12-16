import type { ReactNode } from "react";
import { pct, usd } from "@/lib/dash";

export const RANGES = [["1d", "1D"], ["1w", "1W"], ["1m", "1M"], ["all", "All"]] as const;

export function Tone(n: number): "up" | "down" | undefined {
  return n > 0 ? "up" : n < 0 ? "down" : undefined;
}

export function Stat({ k, v, tone }: { k: string; v: ReactNode; tone?: "up" | "down" }) {
  return (
    <div className="card">
      <div className="k">{k}</div>
      <div className={`v ${tone ?? ""}`}>{v}</div>
    </div>
  );
}

type Pt = { ts: string; equity: number };

function Chart({ points, scale }: { points: Pt[]; scale: number }) {
  const w = 360, h = 150, padT = 14, padB = 12, padR = 6;
  const ys = points.map((p) => p.equity * scale);
  let min = Math.min(...ys), max = Math.max(...ys);
  if (max - min < max * 0.0005) { min -= max * 0.0025; max += max * 0.0025; } // flat line sits mid-chart
  const span = max - min;
  const xy = ys.map((y, i) => [(i / (ys.length - 1)) * (w - padR), h - padB - ((y - min) / span) * (h - padT - padB)] as [number, number]);
  let d = `M${xy[0][0].toFixed(1)},${xy[0][1].toFixed(1)}`;
  for (let i = 1; i < xy.length; i++) {
    const cx = (xy[i - 1][0] + xy[i][0]) / 2;
    d += ` C${cx.toFixed(1)},${xy[i - 1][1].toFixed(1)} ${cx.toFixed(1)},${xy[i][1].toFixed(1)} ${xy[i][0].toFixed(1)},${xy[i][1].toFixed(1)}`;
  }
  const area = `${d} L${xy[xy.length - 1][0].toFixed(1)},${h} L${xy[0][0].toFixed(1)},${h} Z`;
  const lines = [0.1, 0.5, 0.9].map((f) => ({ y: padT + f * (h - padT - padB), val: max - f * span }));
  return (
    <svg viewBox={`0 0 ${w} ${h}`} width="100%" role="img" aria-label="Portfolio value over time" className="hero-chart">
      <defs>
        <linearGradient id="g" x1="0" x2="0" y1="0" y2="1">
          <stop offset="0" stopColor="#000" stopOpacity=".16" />
          <stop offset="1" stopColor="#000" stopOpacity="0" />
        </linearGradient>
      </defs>
      {lines.map((l, i) => (
        <g key={i}>
          <line x1="0" x2={w} y1={l.y} y2={l.y} stroke="#000" strokeOpacity=".18" strokeDasharray="4 5" />
          <text x={w - 4} y={l.y - 4} textAnchor="end" fontSize="10" fill="#000" fillOpacity=".4">{Math.round(l.val).toLocaleString("en-US")}</text>
        </g>
      ))}
      <path d={area} fill="url(#g)" />
      <path d={d} fill="none" stroke="#111" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

/** Lime hero: title, big value, change chip, smooth chart, range pills. `scale` turns the whole portfolio into a family's share. */
export function Hero({
  title, value, points, scale = 1, range = "all", basePath, note,
}: {
  title: string; value: string; points: Pt[]; scale?: number; range?: string; basePath: string; note?: string;
}) {
  const enough = points.length >= 2;
  const first = enough ? points[0].equity * scale : 0;
  const last = enough ? points[points.length - 1].equity * scale : 0;
  const delta = last - first;
  const dp = first ? (delta / first) * 100 : 0;
  const tone = Tone(delta);
  return (
    <section className="hero">
      <div className="hero-top">
        <div className="avatar">A</div>
        <div className="hero-title">{title} ▾</div>
      </div>
      <div className="hero-value">{value}</div>
      <div className="chipwrap">
        <span className={`chip ${tone ?? ""}`}>
          {enough ? `${delta >= 0 ? "+ " : "- "}${usd(Math.abs(delta))} (${pct(dp)})` : note ?? "Waiting for the first market ticks"}
        </span>
      </div>
      {enough ? <Chart points={points} scale={scale} /> : <div className="hero-empty">The curve appears once the market opens and the first ticks are recorded.</div>}
      <div className="pills">
        {RANGES.map(([k, label]) => (
          <a key={k} href={`${basePath}?range=${k}`} className={range === k ? "on" : ""}>{label}</a>
        ))}
      </div>
    </section>
  );
}

const COLORS = ["#e5f88f", "#f7c9d4", "#bcd7ff", "#ffd9a0", "#c9f0d8", "#e0c8ff"];
const colorFor = (s: string) => COLORS[[...s].reduce((a, c) => a + c.charCodeAt(0), 0) % COLORS.length];

/** Asset-list style rows: coin, symbol, in/out, P&L, then the plain-English reason and the news link. */
export function TradeList({ trades, scale = 1, showReason = true }: { trades: any[]; scale?: number; showReason?: boolean }) {
  if (!trades.length) return <div className="empty">No trades yet. The system trades only when the news is strong, so quiet stretches are normal.</div>;
  return (
    <div className="rows">
      {trades.map((t) => {
        const pnl = Number(t.pnl ?? 0) * scale;
        const isOpen = ["open", "pending", "closing"].includes(t.status);
        const qty = scale === 1 ? t.qty : (t.qty * scale).toFixed(2);
        return (
          <div className="row" key={t.id}>
            <div className="row-main">
              <div className="coin" style={{ background: colorFor(t.symbol) }}>{String(t.symbol).slice(0, 4)}</div>
              <div className="row-mid">
                <div className="row-sym">{t.symbol} <span className={`tag ${isOpen ? "live" : ""}`}>{t.status}</span></div>
                <div className="row-meta">
                  {qty} sh · in {t.entry_price ? usd(Number(t.entry_price)) : "-"}{t.exit_price ? ` · out ${usd(Number(t.exit_price))}` : ""}
                </div>
              </div>
              <div className="row-end">
                <div className={`row-pnl ${t.status === "closed" ? (pnl > 0 ? "up" : pnl < 0 ? "down" : "") : ""}`}>{t.status === "closed" ? usd(pnl) : "open"}</div>
                <div className="row-meta">{new Date(t.opened_at).toLocaleString("en-GB", { timeZone: "Asia/Kolkata", day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" })}</div>
              </div>
            </div>
            {showReason && (
              <div className="row-why">
                {t.reason}
                {t.exit_reason && <div className="row-meta">Exit: {t.exit_reason}</div>}
                {t.news_items && (
                  <div className="row-meta" style={{ marginTop: 4 }}>
                    News: <a href={t.news_items.url} target="_blank" rel="noreferrer">{t.news_items.headline}</a> ({t.news_items.source})
                  </div>
                )}
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}

export { pct, usd };
