import { db } from "./db";

/** Effective pilot conditions: brief defaults, overridden by Karthik's emails (hard ceilings enforced). */
export type Conditions = {
  max_position_pct: number; // hard ceiling 10 from the brief
  min_cash_pct: number;
  max_hold_days: number; // hard ceiling 3 trading days from the brief (we exit at +2)
  blocked_symbols: string[];
  paused: boolean;
  min_trades_target: number;
  risk_mode: "cautious" | "normal" | "aggressive";
  target_position_pct: number;
  stop_loss_pct: number;
  take_profit_pct: number;
  max_open_positions: number;
  notes: string[];
};

export const DEFAULTS: Conditions = {
  max_position_pct: 10,
  min_cash_pct: 10,
  max_hold_days: 2,
  blocked_symbols: [],
  paused: false,
  min_trades_target: 20,
  risk_mode: "normal",
  target_position_pct: 4,
  stop_loss_pct: 4,
  take_profit_pct: 6,
  max_open_positions: 12,
  notes: [],
};

const clamp = (n: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, n));

export async function loadConditions(): Promise<Conditions> {
  const { data } = await db()
    .from("conditions")
    .select("key,value,created_at")
    .eq("active", true)
    .order("created_at", { ascending: true });
  const c: Conditions = { ...DEFAULTS, blocked_symbols: [], notes: [] };
  for (const row of data ?? []) {
    const v = row.value as any;
    switch (row.key) {
      case "max_position_pct": c.max_position_pct = clamp(Number(v), 0.5, 10); break; // never above 10
      case "min_cash_pct": c.min_cash_pct = clamp(Number(v), 5, 90); break;
      case "max_hold_days": c.max_hold_days = clamp(Number(v), 0, 2); break;
      case "blocked_symbols": c.blocked_symbols = [...new Set([...c.blocked_symbols, ...[].concat(v).map((s: string) => String(s).toUpperCase())])]; break;
      case "unblock_symbols": c.blocked_symbols = c.blocked_symbols.filter((s) => !([] as string[]).concat(v).map((x) => String(x).toUpperCase()).includes(s)); break;
      case "paused": c.paused = Boolean(v); break;
      case "min_trades_target": c.min_trades_target = clamp(Number(v), 0, 100); break;
      case "risk_mode": if (["cautious", "normal", "aggressive"].includes(v)) c.risk_mode = v; break;
      case "target_position_pct": c.target_position_pct = clamp(Number(v), 0.5, 10); break;
      case "stop_loss_pct": c.stop_loss_pct = clamp(Number(v), 1, 15); break;
      case "take_profit_pct": c.take_profit_pct = clamp(Number(v), 1, 30); break;
      case "max_open_positions": c.max_open_positions = clamp(Number(v), 1, 30); break;
      case "notes": c.notes.push(String(v)); break;
    }
  }
  if (c.risk_mode === "cautious") c.target_position_pct = Math.min(c.target_position_pct, 2.5);
  if (c.risk_mode === "aggressive") c.target_position_pct = Math.min(Math.max(c.target_position_pct, 6), c.max_position_pct);
  c.target_position_pct = Math.min(c.target_position_pct, c.max_position_pct);
  return c;
}

export type SizeInput = {
  equity: number;
  cash: number;
  price: number;
  existingValue: number;
  openPositions: number;
  trust: number; // 0..1 source trust
  conviction: number; // 0..1
  symbol: string;
  cond: Conditions;
};

export type SizeResult = { qty: number; note: string };

/** Deterministic gatekeeper. Any buy the model proposes must pass here. */
export function sizeBuy(i: SizeInput): SizeResult {
  const { cond } = i;
  if (cond.paused) return { qty: 0, note: "trading paused by condition email" };
  if (cond.blocked_symbols.includes(i.symbol)) return { qty: 0, note: `${i.symbol} blocked by condition email` };
  if (i.openPositions >= cond.max_open_positions) return { qty: 0, note: "max open positions reached" };
  if (!(i.price > 0)) return { qty: 0, note: "no valid price" };

  const trustMult = 0.5 + clamp(i.trust, 0, 1); // 0.5x .. 1.5x
  const want = i.equity * (cond.target_position_pct / 100) * trustMult * (0.5 + clamp(i.conviction, 0, 1) / 2);
  const room = i.equity * (cond.max_position_pct / 100) - i.existingValue; // R5: <=10% per stock
  const spendable = i.cash - i.equity * (cond.min_cash_pct / 100); // R6: keep cash buffer
  const notional = Math.min(want, room, spendable);
  if (room <= 0) return { qty: 0, note: "position cap reached for symbol" };
  if (spendable <= 0) return { qty: 0, note: "cash reserve floor reached" };
  const qty = Math.floor(notional / i.price);
  if (qty < 1) return { qty: 0, note: "order too small after caps" };
  const clipped = notional < want ? ` (clipped from $${want.toFixed(0)} by ${room < want ? "10% cap" : "cash floor"})` : "";
  return { qty, note: `approved ${qty} @ ~$${i.price.toFixed(2)}${clipped}` };
}

/** Exit rules, checked every tick for every open trade. */
export function exitReason(
  t: { entry_price: number; exit_by: string },
  price: number,
  todayISO: string,
  cond: Conditions
): string | null {
  const pct = (price / t.entry_price - 1) * 100;
  if (todayISO >= t.exit_by) return "time stop (3-trading-day limit)";
  if (pct <= -cond.stop_loss_pct) return `stop-loss at ${pct.toFixed(1)}%`;
  if (pct >= cond.take_profit_pct) return `take-profit at +${pct.toFixed(1)}%`;
  return null;
}
