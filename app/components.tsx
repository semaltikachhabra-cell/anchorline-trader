import type { ReactNode } from "react";
import { pct, usd } from "@/lib/dash";

export function Stat({ k, v, tone }: { k: string; v: ReactNode; tone?: "up" | "down" }) {
  return (
    <div className="card">
      <div className="k">{k}</div>
      <div className={`v ${tone ?? ""}`}>{v}</div>
    </div>
  );
}

export function Tone(n: number): "up" | "down" | undefined {
  return n > 0 ? "up" : n < 0 ? "down" : undefined;
}

/** Plain SVG equity curve, scaled by `scale` (1 for the whole portfolio, a family's weight for its share). */
export function EquityChart({ points, scale = 1 }: { points: { ts: string; equity: number }[]; scale?: number }) {
  if (points.length < 2) return <div className="chart sub">Curve appears after the first few market-hours ticks.</div>;
  const w = 1000, h = 220, pad = 30;
  const ys = points.map((p) => p.equity * scale);
  const min = Math.min(...ys), max = Math.max(...ys);
  const span = max - min || 1;
  const d = ys
    .map((y, i) => `${i ? "L" : "M"}${(pad + (i / (ys.length - 1)) * (w - 2 * pad)).toFixed(1)},${(h - pad - ((y - min) / span) * (h - 2 * pad)).toFixed(1)}`)
    .join(" ");
  return (
    <div className="chart">
      <svg viewBox={`0 0 ${w} ${h}`} width="100%" role="img" aria-label="Portfolio value over time">
        <path d={d} fill="none" stroke="#1f4d3a" strokeWidth="2.5" />
        <text x={pad} y={14} fontSize="12" fill="#6b716d">{usd(max)}</text>
        <text x={pad} y={h - 8} fontSize="12" fill="#6b716d">{usd(min)}</text>
      </svg>
    </div>
  );
}

export function TradeTable({ trades, scale = 1, showReason = true }: { trades: any[]; scale?: number; showReason?: boolean }) {
  if (!trades.length) return <div className="card sub">No trades yet. The system trades only when the news is strong, so quiet stretches are normal.</div>;
  return (
    <table>
      <thead>
        <tr><th>Opened</th><th>Symbol</th><th>Qty</th><th>In</th><th>Out</th><th>P&amp;L</th><th>Status</th>{showReason && <th>Why (and the news)</th>}</tr>
      </thead>
      <tbody>
        {trades.map((t) => {
          const pnl = Number(t.pnl ?? 0) * scale;
          return (
            <tr key={t.id}>
              <td>{new Date(t.opened_at).toLocaleString("en-GB", { timeZone: "Asia/Kolkata", day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" })}</td>
              <td><b>{t.symbol}</b></td>
              <td>{scale === 1 ? t.qty : (t.qty * scale).toFixed(2)}</td>
              <td>{t.entry_price ? usd(Number(t.entry_price)) : "-"}</td>
              <td>{t.exit_price ? usd(Number(t.exit_price)) : "-"}</td>
              <td className={pnl > 0 ? "up" : pnl < 0 ? "down" : ""}>{t.status === "closed" ? usd(pnl) : "-"}</td>
              <td><span className="tag">{t.status}</span>{t.exit_reason && <div className="sub" style={{ margin: 0, fontSize: 12 }}>{t.exit_reason}</div>}</td>
              {showReason && (
                <td className="reason">
                  {t.reason}
                  {t.news_items && (
                    <div className="sub" style={{ margin: "4px 0 0", fontSize: 12 }}>
                      News: <a href={t.news_items.url} target="_blank" rel="noreferrer">{t.news_items.headline}</a> ({t.news_items.source})
                    </div>
                  )}
                </td>
              )}
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}

export { pct, usd };
