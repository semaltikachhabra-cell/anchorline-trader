import { filterRange, loadFamily, loadOverview } from "@/lib/dash";
import { Hero, Stat, Tone, TradeList, pct, usd } from "../../components";

export const dynamic = "force-dynamic";

export default async function Family({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ range?: string }> }) {
  const { id } = await params;
  const { range = "all" } = await searchParams;
  let o, f;
  try {
    [o, f] = await Promise.all([loadOverview(), loadFamily(Number(id))]);
  } catch (e) {
    return <div className="page"><div className="sheet"><div className="empty"><b>Dashboard not connected yet.</b><br />{(e as Error).message}</div></div></div>;
  }
  if (!f.fam) return <div className="page"><div className="sheet"><div className="empty">No such family.</div></div></div>;
  const w = Number(f.fam.weight);
  const value = o.equity * w;
  const gain = (o.equity - 100000) * w;
  const points = filterRange(o.snaps.map((s: any) => ({ ts: s.ts, equity: Number(s.equity) })), range);
  return (
    <div className="page">
      <Hero title={f.fam.name} value={usd(value)} points={points} scale={w} range={range} basePath={`/family/${f.fam.id}`} />
      <div className="sheet">
        <div className="chips">
          {f.all.map((x: any) => (
            <a key={x.id} href={`/family/${x.id}`} className={x.id === f.fam.id ? "on" : ""}>{x.name}</a>
          ))}
        </div>
        <p className="sub">Point of contact: {f.fam.contact}. This family owns {(w * 100).toFixed(0)}% of the portfolio, so every figure here is that share of each trade.</p>
        <div className="grid">
          <Stat k="Gain / loss" v={usd(gain)} tone={Tone(gain)} />
          <Stat k="Return" v={pct(o.totalReturn)} tone={Tone(o.totalReturn)} />
          <Stat k="Share of portfolio" v={`${(w * 100).toFixed(0)}%`} />
        </div>
        <h2>Trades made with your share</h2>
        <TradeList trades={o.trades} scale={w} showReason={false} />
        <p className="foot">Paper trading with pretend money. A learning exercise, not investment advice.</p>
      </div>
    </div>
  );
}
