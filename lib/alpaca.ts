import { alpacaBase, env } from "./env";

const DATA = "https://data.alpaca.markets";

function headers() {
  return {
    "APCA-API-KEY-ID": env("ALPACA_KEY_ID"),
    "APCA-API-SECRET-KEY": env("ALPACA_SECRET"),
    "Content-Type": "application/json",
  };
}

async function call<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, { ...init, headers: headers(), cache: "no-store" });
  const text = await res.text();
  if (!res.ok) throw new Error(`Alpaca ${res.status} ${url}: ${text.slice(0, 300)}`);
  return text ? (JSON.parse(text) as T) : ({} as T);
}

export type Account = { equity: string; cash: string; buying_power: string; status: string };
export type Position = {
  symbol: string;
  qty: string;
  avg_entry_price: string;
  current_price: string;
  market_value: string;
  unrealized_pl: string;
};
export type Order = {
  id: string;
  status: string;
  filled_qty: string;
  filled_avg_price: string | null;
  symbol: string;
  side: string;
};

export const getAccount = () => call<Account>(`${alpacaBase()}/v2/account`);
export const getPositions = () => call<Position[]>(`${alpacaBase()}/v2/positions`);
export const getOrder = (id: string) => call<Order>(`${alpacaBase()}/v2/orders/${id}`);
export const getClock = () =>
  call<{ is_open: boolean; next_open: string; next_close: string; timestamp: string }>(
    `${alpacaBase()}/v2/clock`
  );

export async function tradingDaysAfter(fromISO: string, n: number): Promise<string> {
  const start = fromISO.slice(0, 10);
  const end = new Date(Date.parse(start) + 21 * 86400000).toISOString().slice(0, 10);
  const days = await call<{ date: string }[]>(
    `${alpacaBase()}/v2/calendar?start=${start}&end=${end}`
  );
  const dates = days.map((d) => d.date).sort();
  const idx = dates.indexOf(start);
  const base = idx >= 0 ? idx : 0;
  return dates[Math.min(base + n, dates.length - 1)];
}

export async function submitOrder(symbol: string, qty: number, side: "buy" | "sell"): Promise<Order> {
  return call<Order>(`${alpacaBase()}/v2/orders`, {
    method: "POST",
    body: JSON.stringify({ symbol, qty: String(qty), side, type: "market", time_in_force: "day" }),
  });
}

export async function latestPrices(symbols: string[]): Promise<Record<string, number>> {
  if (!symbols.length) return {};
  const q = encodeURIComponent(symbols.join(","));
  const r = await call<{ trades: Record<string, { p: number }> }>(
    `${DATA}/v2/stocks/trades/latest?symbols=${q}&feed=iex`
  );
  const out: Record<string, number> = {};
  for (const [s, t] of Object.entries(r.trades || {})) out[s] = t.p;
  return out;
}

export type AlpacaNews = {
  id: number;
  headline: string;
  summary: string;
  source: string;
  url: string;
  created_at: string;
  symbols: string[];
};

export async function recentNews(sinceISO: string): Promise<AlpacaNews[]> {
  const r = await call<{ news: AlpacaNews[] }>(
    `${DATA}/v1beta1/news?limit=50&sort=desc&include_content=false&start=${encodeURIComponent(sinceISO)}`
  );
  return r.news || [];
}
