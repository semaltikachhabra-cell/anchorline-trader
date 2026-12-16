import { createHash } from "crypto";
import { XMLParser } from "fast-xml-parser";
import { db } from "./db";
import { recentNews } from "./alpaca";

const hash = (s: string) => createHash("sha1").update(s).digest("hex");
const clean = (s: unknown) =>
  String(s ?? "").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim().slice(0, 500);

type Item = {
  source: string;
  headline: string;
  summary: string;
  url: string;
  published_at: string;
  symbols: string[];
};

/** SEC EDGAR current 8-K filings (public, free). Needs a descriptive User-Agent. */
async function secFilings(): Promise<Item[]> {
  try {
    const res = await fetch(
      "https://www.sec.gov/cgi-bin/browse-edgar?action=getcurrent&type=8-K&count=20&output=atom",
      { headers: { "User-Agent": "AnchorlinePilot research-bot contact@example.com" }, cache: "no-store" }
    );
    if (!res.ok) return [];
    const xml = new XMLParser({ ignoreAttributes: false }).parse(await res.text());
    const entries = [].concat(xml?.feed?.entry ?? []);
    return entries.map((e: any) => ({
      source: "SEC EDGAR",
      headline: clean(e.title),
      summary: clean(e.summary?.["#text"] ?? e.summary),
      url: String(e.link?.["@_href"] ?? ""),
      published_at: e.updated || new Date().toISOString(),
      symbols: [],
    }));
  } catch {
    return [];
  }
}

export async function ingestNews(): Promise<number> {
  const since = new Date(Date.now() - 6 * 3600 * 1000).toISOString();
  const items: Item[] = [];
  try {
    for (const n of await recentNews(since)) {
      items.push({
        source: n.source || "Alpaca News",
        headline: clean(n.headline),
        summary: clean(n.summary),
        url: n.url,
        published_at: n.created_at,
        symbols: n.symbols || [],
      });
    }
  } catch (e) {
    console.error("alpaca news failed", e);
  }
  items.push(...(await secFilings()));

  const rows = items
    .filter((i) => i.url && i.headline)
    .map((i) => ({ ...i, url_hash: hash(i.url) }));
  if (!rows.length) return 0;

  const { data, error } = await db()
    .from("news_items")
    .upsert(rows, { onConflict: "url_hash", ignoreDuplicates: true })
    .select("id");
  if (error) throw new Error(`DB news: ${error.message}`);

  // make sure every source has a trust row (starts neutral at 0.5)
  const names = [...new Set(rows.map((r) => r.source))].map((name) => ({ name }));
  await db().from("sources").upsert(names, { onConflict: "name", ignoreDuplicates: true });
  return data?.length ?? 0;
}
