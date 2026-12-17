import { db, logRun, ok } from "./db";
import {
  getAccount, getClock, getOrder, getPositions, latestPrices, submitOrder, tradingDaysAfter,
} from "./alpaca";
import { ingestNews } from "./news";
import { decide } from "./llm";
import { exitReason, loadConditions, sizeBuy } from "./risk";
import { processInbox } from "./mail";

type TradeRow = {
  id: number; symbol: string; qty: number; entry_price: number | null; exit_by: string;
  status: string; source: string; alpaca_order_id: string | null; exit_order_id: string | null;
};

const num = (x: unknown) => Number(x ?? 0);

/** Smoothed win-rate per source. Sources that keep leading us wrong count for less. */
async function learn(source: string, pnl: number) {
  const { data } = await db().from("sources").select("*").eq("name", source).maybeSingle();
  const wins = num(data?.wins) + (pnl > 0 ? 1 : 0);
  const losses = num(data?.losses) + (pnl > 0 ? 0 : 1);
  const trust = (wins + 1) / (wins + losses + 2);
  await db().from("sources").upsert({ name: source, wins, losses, trust });
}

/** Bring our trade ledger in line with what Alpaca actually filled. */
async function reconcile() {
  const { data } = await db().from("trades").select("*").in("status", ["pending", "closing"]);
  for (const t of (data ?? []) as TradeRow[]) {
    try {
      if (t.status === "pending" && t.alpaca_order_id) {
        const o = await getOrder(t.alpaca_order_id);
        if (o.status === "filled") {
          await db().from("trades").update({
            status: "open", entry_price: num(o.filled_avg_price), qty: Math.round(num(o.filled_qty)),
          }).eq("id", t.id);
        } else if (["canceled", "rejected", "expired"].includes(o.status)) {
          await db().from("trades").update({ status: "cancelled", exit_reason: `buy order ${o.status}` }).eq("id", t.id);
        }
      } else if (t.status === "closing" && t.exit_order_id) {
        const o = await getOrder(t.exit_order_id);
        if (o.status === "filled") {
          const exit = num(o.filled_avg_price);
          const pnl = (exit - num(t.entry_price)) * t.qty;
          await db().from("trades").update({
            status: "closed", exit_price: exit, closed_at: new Date().toISOString(), pnl,
          }).eq("id", t.id);
          await learn(t.source, pnl);
        } else if (["canceled", "rejected", "expired"].includes(o.status)) {
          await db().from("trades").update({ status: "open", exit_order_id: null }).eq("id", t.id);
        }
      }
    } catch (e) {
      console.error("reconcile failed", t.id, e);
    }
  }
}

export async function tick(opts: { force?: boolean } = {}) {
  const clock = await getClock();
  if (!clock.is_open && !opts.force) {
    try { await reconcile(); } catch (e) { console.error("closed-market reconcile failed", e); }
    return { skipped: "market closed", next_open: clock.next_open };
  }
  const log: string[] = [];
  const todayET = new Date(clock.timestamp).toLocaleDateString("en-CA", { timeZone: "America/New_York" });

  // 1. inbox: condition changes from Karthik
  try {
    const r = await processInbox();
    if (r.read) log.push(`inbox: ${r.read} read, applied ${r.applied.join(", ") || "none"}`);
  } catch (e) {
    log.push(`inbox failed: ${(e as Error).message}`);
  }
  const cond = await loadConditions();

  // 2. sync with broker
  await reconcile();
  const [account, positions] = await Promise.all([getAccount(), getPositions()]);
  const equity = num(account.equity);
  let cash = num(account.cash);
  await db().from("snapshots").insert({ equity, cash, positions });

  // 3. news
  const added = await ingestNews().catch((e) => { log.push(`news failed: ${e.message}`); return 0; });
  log.push(`news: ${added} new`);

  // 4. exits (time stop, stop-loss, take-profit)
  const { data: openRows } = await db().from("trades").select("*").eq("status", "open");
  const open = (openRows ?? []) as TradeRow[];
  const prices = await latestPrices([...new Set(open.map((t) => t.symbol))]);
  for (const t of open) {
    const px = prices[t.symbol];
    if (!px || !t.entry_price) continue;
    const why = exitReason({ entry_price: num(t.entry_price), exit_by: t.exit_by }, px, todayET, cond);
    if (why) {
      try {
        const o = await submitOrder(t.symbol, t.qty, "sell");
        await db().from("trades").update({ status: "closing", exit_order_id: o.id, exit_reason: why }).eq("id", t.id);
        log.push(`sell ${t.symbol}: ${why}`);
      } catch (e) {
        log.push(`sell ${t.symbol} failed: ${(e as Error).message}`);
      }
    }
  }

  // 5. decide on fresh news
  if (!cond.paused) {
    const { data: freshRows } = await db()
      .from("news_items").select("id,source,headline,summary,symbols,published_at")
      .eq("seen", false).order("published_at", { ascending: false }).limit(25);
    const fresh = freshRows ?? [];
    if (fresh.length) {
      const { data: srcRows } = await db().from("sources").select("*");
      const trust: Record<string, { trust: number; wins: number; losses: number }> = {};
      for (const s of srcRows ?? []) trust[s.name] = { trust: num(s.trust), wins: s.wins, losses: s.losses };

      const { data: heldRows } = await db().from("trades").select("*").in("status", ["pending", "open", "closing"]);
      const held = (heldRows ?? []) as TradeRow[];
      const { count: done } = await db().from("trades").select("*", { count: "exact", head: true }).eq("status", "closed");
      const startOfDay = new Date(Date.now() - 20 * 3600 * 1000).toISOString();
      const { count: today } = await db().from("trades").select("*", { count: "exact", head: true }).gte("opened_at", startOfDay);

      let out: Awaited<ReturnType<typeof decide>>;
      try {
      out = await decide({
        news: fresh as any,
        positions: positions.map((p) => ({
          symbol: p.symbol, qty: num(p.qty), entry: num(p.avg_entry_price), now: num(p.current_price),
          pnl_pct: (num(p.current_price) / num(p.avg_entry_price) - 1) * 100,
        })),
        equity, cash, completedTrades: done ?? 0, tradesToday: today ?? 0,
        targetTrades: cond.min_trades_target, trust, conditions: cond,
      });
      } catch (e) {
        // AI outage: leave the news unseen so the next tick retries; exits above already ran.
        log.push(`analyst unavailable: ${(e as Error).message.slice(0, 160)}`);
        await logRun("tick", false, log.join(" | "));
        return { ok: false, log };
      }

      let acted = 0;
      for (const d of out.decisions.slice(0, 3)) {
        const symbol = (d.symbol || "").toUpperCase().trim();
        if (d.action === "none" || !symbol) continue;
        const item = fresh.find((n) => n.id === d.news_id);
        if (!item) {
          await db().from("decisions").insert({ action: d.action, symbol, reason: d.reason, accepted: false, risk_note: "rejected: no valid news_id cited" });
          continue;
        }
        if (d.action === "sell") {
          const t = held.find((h) => h.symbol === symbol && h.status === "open");
          if (t) {
            try {
              const o = await submitOrder(t.symbol, t.qty, "sell");
              await db().from("trades").update({ status: "closing", exit_order_id: o.id, exit_reason: `thesis broken: ${d.reason}` }).eq("id", t.id);
              await db().from("decisions").insert({ action: "sell", symbol, reason: d.reason, accepted: true, risk_note: "exit on new news" });
              acted++;
            } catch (e) {
              await db().from("decisions").insert({ action: "sell", symbol, reason: d.reason, accepted: false, risk_note: (e as Error).message });
            }
          }
          continue;
        }
        // buy
        if (held.some((h) => h.symbol === symbol)) {
          await db().from("decisions").insert({ action: "buy", symbol, reason: d.reason, accepted: false, risk_note: "already holding this symbol" });
          continue;
        }
        const px = (await latestPrices([symbol]))[symbol];
        const existing = positions.find((p) => p.symbol === symbol);
        const sized = sizeBuy({
          equity, cash, price: px, existingValue: num(existing?.market_value),
          openPositions: held.filter((h) => h.status !== "closing").length,
          trust: trust[item.source]?.trust ?? 0.5, conviction: Math.min(1, Math.max(0, num(d.conviction) || 0.5)),
          symbol, cond,
        });
        if (sized.qty < 1) {
          await db().from("decisions").insert({ action: "buy", symbol, reason: d.reason, accepted: false, risk_note: sized.note });
          continue;
        }
        try {
          const o = await submitOrder(symbol, sized.qty, "buy");
          const exitBy = await tradingDaysAfter(todayET, cond.max_hold_days);
          ok(await db().from("trades").insert({
            symbol, qty: sized.qty, entry_price: px, exit_by: exitBy, status: "pending",
            news_id: item.id, source: item.source, reason: d.reason, alpaca_order_id: o.id,
          }));
          await db().from("decisions").insert({ action: "buy", symbol, reason: d.reason, accepted: true, risk_note: sized.note });
          cash -= sized.qty * px;
          held.push({ id: 0, symbol, qty: sized.qty, entry_price: px, exit_by: exitBy, status: "pending", source: item.source, alpaca_order_id: o.id, exit_order_id: null });
          acted++;
          log.push(`buy ${sized.qty} ${symbol} (${item.source})`);
        } catch (e) {
          await db().from("decisions").insert({ action: "buy", symbol, reason: d.reason, accepted: false, risk_note: `order failed: ${(e as Error).message}` });
        }
      }
      if (!acted) {
        await db().from("decisions").insert({ action: "none", reason: out.summary, accepted: true, risk_note: `reviewed ${fresh.length} headlines` });
      }
      await db().from("news_items").update({ seen: true }).in("id", fresh.map((n) => n.id));
    }
  } else {
    log.push("paused by condition email");
  }

  await logRun("tick", true, log.join(" | "));
  return { ok: true, log };
}

export async function safeTick(opts: { force?: boolean } = {}) {
  try {
    return await tick(opts);
  } catch (e) {
    await logRun("tick", false, (e as Error).message).catch(() => {});
    return { ok: false, error: (e as Error).message };
  }
}
