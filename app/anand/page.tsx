import { filterRange, loadOverview } from "@/lib/dash";
import { Hero, Stat, Tone, pct, usd } from "../components";

export const dynamic = "force-dynamic";

export default async function Anand({ searchParams }: { searchParams: Promise<{ range?: string }> }) {
  const { range = "all" } = await searchParams;
  let o;
  try {
    o = await loadOverview();
  } catch (e) {
    return <div className="page"><div className="sheet"><div className="empty"><b>Dashboard not connected yet.</b><br />{(e as Error).message}</div></div></div>;
  }
  const held = o.trades.filter((t: any) => ["open", "pending", "closing"].includes(t.status));
  const best = [...o.closed].sort((a: any, b: any) => Number(b.pnl) - Number(a.pnl))[0] as any;
  const worst = [...o.closed].sort((a: any, b: any) => Number(a.pnl) - Number(b.pnl))[0] as any;
  const gain = o.equity - 100000;
  const points = filterRange(o.snaps.map((s: any) => ({ ts: s.ts, equity: Number(s.equity) })), range);
  return (
    <div className="page">
      <Hero title="Mr Anand: the whole portfolio" value={usd(o.equity)} points={points} range={range} basePath="/anand" />
      <div className="sheet">
        <h1>How it is doing</h1>
        <p className="sub">Started with $100,000 of pretend money. This is the whole family office on one page.</p>
        <div className="grid">
          <Stat k="Gain / loss" v={`${usd(gain)}`} tone={Tone(gain)} />
          <Stat k="Return" v={pct(o.totalReturn)} tone={Tone(o.totalReturn)} />
          <Stat k="Positions held now" v={held.length} />
          <Stat k="Trades completed" v={o.closed.length} />
          <Stat k="Winning trades" v={o.closed.length ? `${o.wins} of ${o.closed.length}` : "-"} />
        </div>
        <h2>In plain words</h2>
        <div className="empty" style={{ color: "#e8e8e3", fontSize: 15 }}>
          {o.closed.length === 0
            ? <>No trade has finished yet. {held.length ? `${held.length} position(s) are open and will be sold within three trading days.` : "The system is waiting for news strong enough to act on."}</>
            : <>
                {o.wins} of {o.closed.length} finished trades made money. Best: {best?.symbol} ({usd(Number(best?.pnl))}). Worst: {worst?.symbol} ({usd(Number(worst?.pnl))}).
                {held.length ? ` ${held.length} position(s) still open.` : ""}
              </>}
        </div>
        <p className="foot">Paper trading with pretend money. A learning exercise, not investment advice.</p>
      </div>
    </div>
  );
}
