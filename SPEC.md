# Anchorline Capital: News-Driven Paper-Trading Pilot (Build Spec)

Source: "Term 2_End-term Build: Anchorline Capital" brief (Nexus > AI with Mihirr Sose > Announcements, 8 Dec 2026).
Stack: Next.js (App Router, TypeScript) on Vercel, Supabase Postgres, Alpaca **paper** API, Claude API, Gmail SMTP/IMAP.

## 1. Brief, restated as requirements

| # | Requirement (from brief) | How we meet it |
|---|---|---|
| R1 | $100k pretend money, Alpaca **paper** account only. Never live. | Base URL hard-coded to `https://paper-api.alpaca.markets`; app refuses to start if `ALPACA_BASE_URL` is anything else. |
| R2 | Runs unattended 14-22 Dec 2026 (brief said 14-18; extended) (US open ~8 pm IST, close ~2:30 am IST). | Scheduled ticks hit `/api/cron/tick` every 10 min; the route asks Alpaca `/v2/clock` and no-ops when the market is closed. |
| R3 | Every position opened for a specific news event. | A buy is only created from a stored `news_items` row; `trades.news_id` is NOT NULL for entries. |
| R4 | Every position sold within 3 trading days. | `exit_by` date set at entry (3rd trading day, via Alpaca calendar). Tick force-sells anything at/after `exit_by`. Earlier exits on take-profit, stop-loss, or thesis-broken news. |
| R5 | No single stock > 10% of portfolio. | Risk engine caps each order so (existing + new) value <= min(10%, condition override) of equity. |
| R6 | Account never runs out of cash. | No margin; every buy must leave >= 10% of equity in cash (configurable); orders are sized from available cash, never exceed it. |
| R7 | >= 20 completed trades by end of pilot; quiet days allowed. | Small position size (about 4% of equity) so many round trips fit; the decider is told the target but a "no trade" outcome is always valid and logged with a reason. |
| R8 | Written, checkable reason per trade incl. the news it came from. | `trades.reason` (LLM rationale), `news_id` -> headline, source, URL, timestamp, shown in dashboard and email. |
| R9 | System picks which news to follow and how far to trust each source. | Sources table with a trust score per source. Ingest pulls Alpaca News + SEC EDGAR + RSS; LLM sees source trust when judging. |
| R10 | After a trade closes, learn: a source that keeps leading it wrong counts for less. | On close, realised P&L updates `sources.wins/losses/trust` (smoothed Beta mean). Trust scales conviction and sizing. |
| R11 | Karthik emails condition changes during the week; system must follow them. Other emails may arrive. | IMAP poll of the system mailbox each tick. Claude classifies each email (`condition_change` or `other`), extracts structured overrides, stores in `conditions`, risk engine reads the latest active values. Non-instruction emails are ignored and logged. Instructions that would violate hard safety (live account, > 100% exposure) are rejected and reported. |
| R12 | Evening email report before US open: bought/sold, why, what happened to earlier trades; "nothing done, and why" on quiet days. | `/api/cron/report` at about 7:30 pm IST. Sent to `squad_1@pg27.mesaschool.co`. |
| R13 | Live dashboard, 3 views: Karthik (all trades, reasons, daily running cost), per-family (14 families, own share), Mr Anand (overall summary). | `/karthik`, `/family/[id]` (14 ids), `/anand`. Family share = weight x portfolio; trades shown pro-rata. |
| R14 | Submit live URL + dashboard + GitHub repo + Alpaca key pair + sending email address. | README lists these; the key pair is entered by the user in Mesa's form (never committed). |

## 2. Architecture (components map)

```
 cron-job.org / GitHub Actions (every 10 min)           (Vercel Hobby cron is once a day only)
          |
          v
 /api/cron/tick ----> Alpaca /clock  (market open? else exit)
     1. inbox      -> IMAP -> Claude classify -> conditions table
     2. sync       -> Alpaca account, positions, orders -> snapshots, trades (fills)
     3. ingest     -> Alpaca News + SEC EDGAR + RSS -> news_items (dedup by url hash)
     4. exits      -> time stop / stop-loss / take-profit / thesis break -> sell orders
     5. decide     -> Claude (JSON) over fresh, unseen news + portfolio + conditions
     6. risk       -> deterministic validator clips/rejects every order
     7. execute    -> Alpaca paper market orders; record trade + reason
     8. learn      -> closed trades update source trust
 /api/cron/report -> evening email (SMTP)
 Dashboard (Next.js pages) -> reads Supabase
 Supabase Postgres: news_items, sources, trades, snapshots, conditions, emails, runs, costs, decisions
```

Key design choice: **the LLM proposes, deterministic code disposes.** Claude never calls the broker. It returns JSON; `risk.ts` enforces R4-R6 and the live conditions regardless of what the model says. Judgement stays inside the guardrails.

## 3. Data model (see `supabase/schema.sql`)

- `sources(name pk, trust numeric, wins int, losses int)`
- `news_items(id, source, headline, url, url_hash unique, published_at, symbols text[], summary, seen bool)`
- `trades(id, symbol, side, qty, entry_price, exit_price, opened_at, closed_at, exit_by, status, news_id, reason, exit_reason, pnl, alpaca_order_id, exit_order_id, source)`
- `decisions(id, run_at, action, symbol, reason, accepted bool, risk_note)` : includes "no trade" outcomes
- `conditions(id, created_at, key, value jsonb, source_email_id, active bool)`
- `emails(id, message_id unique, from_addr, subject, body, kind, handled_at, result)`
- `snapshots(ts, equity, cash, positions jsonb)`
- `costs(day, llm_usd, infra_note)` : daily running cost for Karthik's view
- `runs(id, started_at, kind, ok, note)`
- `families(id, name, contact, weight)` : 14 rows, weights sum to 1

## 4. Condition changes (R11)

Overridable keys: `max_position_pct`, `min_cash_pct`, `max_hold_days`, `blocked_symbols`, `allowed_sectors`, `paused` (stop trading), `min_trades_target`, `risk_mode` (cautious/normal/aggressive), `notes`. Claude maps the email to these; the report echoes what was applied, so the change is visible to Karthik. Latest active value per key wins. Hard ceiling: `max_position_pct` cannot exceed 10% even if asked, because the brief states it.

## 5. Learning loop (R10)

trust = (wins + 1) / (wins + losses + 2), starting at 0.5 per source (domain-level, e.g. `Benzinga`, `SEC`, `Reuters`). A closed trade with pnl > 0 is a win for the originating source, else a loss. Position size multiplier = 0.5 + trust. The decider prompt includes each source's trust and record.

## 6. Environment variables

`ALPACA_KEY_ID`, `ALPACA_SECRET`, `ALPACA_BASE_URL=https://paper-api.alpaca.markets`, `ANTHROPIC_API_KEY`, `SUPABASE_URL`, `SUPABASE_SERVICE_KEY`, `MAIL_USER`, `MAIL_APP_PASSWORD`, `REPORT_TO=squad_1@pg27.mesaschool.co`, `CRON_SECRET`.

## 7. Honest limits

- Window extended to 22 Dec (US trading days: 16, 17, 18, 21, 22). The system went live late on the 16th, so about 5 trading nights remain. 20 completed trades will be hard to reach, and the system will not force bad trades to hit the number.
- Trade-time learning data is tiny. Trust scores move slowly; that is expected.
- This is a learning exercise, not investment advice.
