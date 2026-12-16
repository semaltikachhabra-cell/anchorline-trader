import { filterRange, loadOverview } from "@/lib/dash";
import { Hero, Stat, Tone, TradeList, pct, usd } from "../components";

export const dynamic = "force-dynamic";

const ist = (d: string) =>
  new Date(d).toLocaleString("en-GB", { timeZone: "Asia/Kolkata", day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" });

export default async function Karthik({ searchParams }: { searchParams: Promise<{ range?: string }> }) {
  const { range = "all" } = await searchParams;
  let o;
  try {
    o = await loadOverview();
  } catch (e) {
    return <div className="page"><div className="sheet"><div className="empty"><b>Dashboard not connected yet.</b><br />{(e as Error).message}</div></div></div>;
  }
  const infra = Number(process.env.INFRA_DAILY_USD || 0);
  const llmTotal = o.costs.reduce((a: number, c: any) => a + Number(c.llm_usd), 0);
  const winRate = o.closed.length ? (o.wins / o.closed.length) * 100 : 0;
  const points = filterRange(o.snaps.map((s: any) => ({ ts: s.ts, equity: Number(s.equity) })), range);

  return (
    <div className="page wide">
      <Hero title="Karthik: full picture" value={usd(o.equity)} points={points} range={range} basePath="/karthik" />
      <div className="sheet">
        <div className="grid">
          <Stat k="Return since start" v={pct(o.totalReturn)} tone={Tone(o.totalReturn)} />
          <Stat k="Cash" v={usd(o.cash)} />
          <Stat k="Completed trades" v={`${o.closed.length} / 20`} />
          <Stat k="Win rate" v={o.closed.length ? `${winRate.toFixed(0)}%` : "-"} />
          <Stat k="Realised P&L" v={usd(o.realised)} tone={Tone(o.realised)} />
        </div>

        <h2>Every trade, with its reason and news</h2>
        <TradeList trades={o.trades} />

        <h2>Decisions log (including "no trade")</h2>
        <div className="tablebox">
          <table>
            <thead><tr><th>When (IST)</th><th>Action</th><th>Symbol</th><th>Reason</th><th>Risk check</th></tr></thead>
            <tbody>
              {o.decisions.map((d: any) => (
                <tr key={d.id}>
                  <td>{ist(d.run_at)}</td>
                  <td><span className={`tag ${d.action !== "none" && !d.accepted ? "warn" : ""}`}>{d.action}{d.action !== "none" && !d.accepted ? " (blocked)" : ""}</span></td>
                  <td>{d.symbol ?? "-"}</td>
                  <td className="reason">{d.reason}</td>
                  <td className="sub" style={{ margin: 0 }}>{d.risk_note}</td>
                </tr>
              ))}
              {!o.decisions.length && <tr><td colSpan={5} className="sub">No decisions yet.</td></tr>}
            </tbody>
          </table>
        </div>

        <h2>Cost of running the system</h2>
        <div className="tablebox">
          <table>
            <thead><tr><th>Day</th><th>AI calls</th><th>AI cost (est.)</th><th>Infra</th><th>Total</th></tr></thead>
            <tbody>
              {o.costs.map((c: any) => (
                <tr key={c.day}><td>{c.day}</td><td>{c.llm_calls}</td><td>{usd(Number(c.llm_usd))}</td><td>{usd(infra)}</td><td>{usd(Number(c.llm_usd) + infra)}</td></tr>
              ))}
              {!o.costs.length && <tr><td colSpan={5} className="sub">No cost recorded yet.</td></tr>}
            </tbody>
          </table>
        </div>
        <p className="sub" style={{ marginTop: 10 }}>Total AI spend so far: {usd(llmTotal)} (estimated from token counts).</p>

        <h2>News sources and how far they are trusted</h2>
        <p className="sub">Trust starts at 50% and moves with the results of trades that came from that source. A source that keeps leading the system wrong counts for less.</p>
        <div className="tablebox">
          <table>
            <thead><tr><th>Source</th><th>Trust</th><th>Wins</th><th>Losses</th></tr></thead>
            <tbody>
              {o.sources.map((s: any) => (
                <tr key={s.name}><td>{s.name}</td><td>{(Number(s.trust) * 100).toFixed(0)}%</td><td>{s.wins}</td><td>{s.losses}</td></tr>
              ))}
            </tbody>
          </table>
        </div>

        <h2>Active conditions</h2>
        <div className="tablebox">
          <table>
            <thead><tr><th>Setting</th><th>Value</th><th>Set (IST)</th></tr></thead>
            <tbody>
              {o.conditions.map((c: any, i: number) => (
                <tr key={i}><td>{c.key}</td><td>{JSON.stringify(c.value)}</td><td>{ist(c.created_at)}</td></tr>
              ))}
              {!o.conditions.length && <tr><td colSpan={3} className="sub">No email changes yet. Brief defaults apply: 10% per-stock cap, 10% cash floor, exit within 3 trading days.</td></tr>}
            </tbody>
          </table>
        </div>

        <h2>Emails</h2>
        <div className="tablebox">
          <table>
            <thead><tr><th>When (IST)</th><th>Direction</th><th>From</th><th>Subject</th><th>Outcome</th></tr></thead>
            <tbody>
              {o.emails.map((m: any, i: number) => (
                <tr key={i}><td>{ist(m.created_at)}</td><td>{m.direction}</td><td>{m.from_addr}</td><td>{m.subject}</td><td className="reason">{m.result ?? m.kind}</td></tr>
              ))}
              {!o.emails.length && <tr><td colSpan={5} className="sub">No emails yet.</td></tr>}
            </tbody>
          </table>
        </div>

        <h2>System runs</h2>
        <div className="tablebox">
          <table>
            <thead><tr><th>When (IST)</th><th>Kind</th><th>OK</th><th>Note</th></tr></thead>
            <tbody>
              {o.runs.map((r: any) => (
                <tr key={r.id}><td>{ist(r.started_at)}</td><td>{r.kind}</td><td>{r.ok ? "yes" : "no"}</td><td className="reason">{r.note}</td></tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="foot">Paper trading with pretend money. A learning exercise, not investment advice.</p>
      </div>
    </div>
  );
}
