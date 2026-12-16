import { db } from "./db";

export const STARTING = 100000;
export const usd = (n: number) =>
  `${n < 0 ? "-" : ""}$${Math.abs(n).toLocaleString("en-US", { maximumFractionDigits: 2 })}`;
export const pct = (n: number) => `${n >= 0 ? "+" : ""}${n.toFixed(2)}%`;

export async function loadOverview() {
  const [snaps, trades, decisions, costs, conds, sources, runs, emails] = await Promise.all([
    db().from("snapshots").select("ts,equity,cash,positions").order("ts", { ascending: true }).limit(2000),
    db().from("trades").select("*, news_items(headline,url,source,published_at)").order("opened_at", { ascending: false }),
    db().from("decisions").select("*").order("run_at", { ascending: false }).limit(40),
    db().from("costs").select("*").order("day", { ascending: false }),
    db().from("conditions").select("key,value,created_at,active").eq("active", true).order("created_at", { ascending: false }),
    db().from("sources").select("*").order("trust", { ascending: false }),
    db().from("runs").select("*").order("started_at", { ascending: false }).limit(10),
    db().from("emails").select("direction,from_addr,subject,kind,result,created_at").order("created_at", { ascending: false }).limit(15),
  ]);
  const s = snaps.data ?? [];
  const last = s[s.length - 1];
  const equity = last ? Number(last.equity) : STARTING;
  const cash = last ? Number(last.cash) : STARTING;
  const t = trades.data ?? [];
  const closed = t.filter((x: any) => x.status === "closed");
  const wins = closed.filter((x: any) => Number(x.pnl) > 0).length;
  const realised = closed.reduce((a: number, x: any) => a + Number(x.pnl ?? 0), 0);
  return {
    snaps: s, last, equity, cash, trades: t, closed, wins, realised,
    decisions: decisions.data ?? [], costs: costs.data ?? [], conditions: conds.data ?? [],
    sources: sources.data ?? [], runs: runs.data ?? [], emails: emails.data ?? [],
    totalReturn: (equity / STARTING - 1) * 100,
  };
}

export async function loadFamily(id: number) {
  const { data: fam } = await db().from("families").select("*").eq("id", id).maybeSingle();
  const { data: all } = await db().from("families").select("id,name").order("id");
  return { fam, all: all ?? [] };
}

/** Narrow the equity curve to a range pill (1d, 1w, 1m). "all" keeps everything. */
export function filterRange<T extends { ts: string }>(snaps: T[], range?: string): T[] {
  const ms = ({ "1d": 864e5, "1w": 7 * 864e5, "1m": 30 * 864e5 } as Record<string, number>)[range ?? ""];
  if (!ms) return snaps;
  const cut = Date.now() - ms;
  const f = snaps.filter((s) => new Date(s.ts).getTime() >= cut);
  return f.length >= 2 ? f : snaps.slice(-2);
}
