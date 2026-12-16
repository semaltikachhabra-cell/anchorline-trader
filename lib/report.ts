import { db } from "./db";
import { sendMail } from "./mail";
import { getAccount } from "./alpaca";

const STARTING = 100000;
const usd = (n: number) => `${n < 0 ? "-" : ""}$${Math.abs(n).toLocaleString("en-US", { maximumFractionDigits: 2 })}`;

export async function buildReport() {
  const since = new Date(Date.now() - 24 * 3600 * 1000).toISOString();
  const [opened, closed, open, earlier, decisions, conds, cost, acct] = await Promise.all([
    db().from("trades").select("*, news_items(headline,url,source)").gte("opened_at", since).order("opened_at"),
    db().from("trades").select("*, news_items(headline,url,source)").gte("closed_at", since).order("closed_at"),
    db().from("trades").select("*, news_items(headline,url)").in("status", ["open", "pending", "closing"]),
    db().from("trades").select("symbol,pnl,exit_reason,closed_at").eq("status", "closed").lt("closed_at", since).order("closed_at", { ascending: false }).limit(10),
    db().from("decisions").select("*").gte("run_at", since).order("run_at", { ascending: false }).limit(15),
    db().from("conditions").select("key,value,created_at").gte("created_at", since),
    db().from("costs").select("*").order("day", { ascending: false }).limit(1),
    getAccount().catch(() => null),
  ]);

  const equity = acct ? Number(acct.equity) : STARTING;
  const L: string[] = [];
  L.push(`Anchorline pilot: evening report`);
  L.push(`Portfolio value ${usd(equity)} (${equity >= STARTING ? "+" : ""}${(((equity / STARTING) - 1) * 100).toFixed(2)}% since start). Paper account, pretend money.`);
  L.push("");

  const o = opened.data ?? [];
  const c = closed.data ?? [];
  if (!o.length && !c.length) {
    const why = (decisions.data ?? []).find((d) => d.action === "none")?.reason;
    L.push(`Nothing was bought or sold in the last 24 hours.`);
    L.push(`Why: ${why || "no headline cleared the bar for a trade, and the pilot prefers no trade to a weak one."}`);
  } else {
    if (o.length) {
      L.push(`BOUGHT (${o.length})`);
      for (const t of o as any[]) {
        L.push(`- ${t.qty} ${t.symbol} @ ${t.entry_price ? usd(Number(t.entry_price)) : "pending"}: ${t.reason}`);
        L.push(`  News: "${t.news_items?.headline}" (${t.news_items?.source}) ${t.news_items?.url}`);
      }
    }
    if (c.length) {
      L.push(``, `SOLD (${c.length})`);
      for (const t of c as any[]) {
        L.push(`- ${t.qty} ${t.symbol}: ${t.exit_reason}. P&L ${usd(Number(t.pnl ?? 0))}`);
      }
    }
  }

  const op = open.data ?? [];
  L.push(``, `STILL HELD (${op.length})`);
  for (const t of op as any[]) L.push(`- ${t.qty} ${t.symbol}, must be sold by ${t.exit_by}. Opened because: ${t.reason}`);
  if (!op.length) L.push(`- none`);

  const e = earlier.data ?? [];
  if (e.length) {
    L.push(``, `EARLIER TRADES (what happened)`);
    for (const t of e) L.push(`- ${t.symbol}: closed, P&L ${usd(Number(t.pnl ?? 0))} (${t.exit_reason})`);
  }

  const cc = conds.data ?? [];
  if (cc.length) {
    L.push(``, `CONDITION CHANGES APPLIED`);
    for (const r of cc) L.push(`- ${r.key} = ${JSON.stringify(r.value)}`);
  }

  const k = cost.data?.[0];
  L.push(``, `Running cost today (AI model, estimated): ${usd(Number(k?.llm_usd ?? 0))} over ${k?.llm_calls ?? 0} calls.`);
  L.push(`This is a learning exercise. Nothing here is investment advice.`);

  const text = L.join("\n");
  const html = `<pre style="font-family:ui-monospace,Menlo,monospace;font-size:13px;white-space:pre-wrap">${text
    .replace(/&/g, "&amp;").replace(/</g, "&lt;")}</pre>`;
  return { text, html };
}

export async function sendReport() {
  const { text, html } = await buildReport();
  const date = new Date().toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
  await sendMail(`Anchorline pilot report, ${date}`, text, html);
  return text;
}
