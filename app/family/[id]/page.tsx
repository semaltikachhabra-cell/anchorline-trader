import { loadFamily, loadOverview } from "@/lib/dash";
import { EquityChart, Stat, Tone, TradeTable, pct, usd } from "../../components";

export const dynamic = "force-dynamic";

export default async function Family({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  let o, f;
  try {
    [o, f] = await Promise.all([loadOverview(), loadFamily(Number(id))]);
  } catch (e) {
    return <div className="card"><b>Dashboard not connected yet.</b><div className="sub">{(e as Error).message}</div></div>;
  }
  if (!f.fam) return <div className="card">No such family.</div>;
  const w = Number(f.fam.weight);
  const value = o.equity * w;
  const gain = (o.equity - 100000) * w;
  return (
    <>
      <div className="pills">
        {f.all.map((x: any) => (
          <a key={x.id} href={`/family/${x.id}`} className={x.id === f.fam.id ? "on" : ""}>{x.name}</a>
        ))}
      </div>
      <h1>{f.fam.name}</h1>
      <p className="sub">Point of contact: {f.fam.contact}. This family owns {(w * 100).toFixed(0)}% of the portfolio. Figures below are that share of every trade.</p>
      <div className="grid">
        <Stat k="Your share's value" v={usd(value)} />
        <Stat k="Gain / loss" v={`${usd(gain)} (${pct(o.totalReturn)})`} tone={Tone(gain)} />
        <Stat k="Share of portfolio" v={`${(w * 100).toFixed(0)}%`} />
      </div>
      <h2>Your share over time</h2>
      <EquityChart points={o.snaps.map((s: any) => ({ ts: s.ts, equity: Number(s.equity) }))} scale={w} />
      <h2>Trades made with your share</h2>
      <TradeTable trades={o.trades} scale={w} showReason={false} />
    </>
  );
}
