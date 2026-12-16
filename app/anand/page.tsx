import { loadOverview } from "@/lib/dash";
import { EquityChart, Stat, Tone, pct, usd } from "../components";

export const dynamic = "force-dynamic";

export default async function Anand() {
  let o;
  try {
    o = await loadOverview();
  } catch (e) {
    return <div className="card"><b>Dashboard not connected yet.</b><div className="sub">{(e as Error).message}</div></div>;
  }
  const held = o.trades.filter((t: any) => ["open", "pending", "closing"].includes(t.status));
  const best = [...o.closed].sort((a: any, b: any) => Number(b.pnl) - Number(a.pnl))[0] as any;
  const worst = [...o.closed].sort((a: any, b: any) => Number(a.pnl) - Number(b.pnl))[0] as any;
  const gain = o.equity - 100000;
  return (
    <>
      <h1>Mr Anand: how the portfolio is doing</h1>
      <p className="sub">Started with $100,000 of pretend money. This is the whole family office, in one page.</p>
      <div className="grid">
        <Stat k="Portfolio value" v={usd(o.equity)} />
        <Stat k="Gain / loss" v={`${usd(gain)} (${pct(o.totalReturn)})`} tone={Tone(gain)} />
        <Stat k="Positions held now" v={held.length} />
        <Stat k="Trades completed" v={o.closed.length} />
        <Stat k="Winning trades" v={o.closed.length ? `${o.wins} of ${o.closed.length}` : "-"} />
      </div>
      <h2>Value over time</h2>
      <EquityChart points={o.snaps.map((s: any) => ({ ts: s.ts, equity: Number(s.equity) }))} />
      <h2>In plain words</h2>
      <div className="card">
        {o.closed.length === 0
          ? <>No trade has finished yet. {held.length ? `${held.length} position(s) are open and will be sold within three trading days.` : "The system is waiting for news strong enough to act on."}</>
          : <>
              {o.wins} of {o.closed.length} finished trades made money. Best: {best?.symbol} ({usd(Number(best?.pnl))}). Worst: {worst?.symbol} ({usd(Number(worst?.pnl))}).
              {held.length ? ` ${held.length} position(s) still open.` : ""}
            </>}
      </div>
    </>
  );
}
