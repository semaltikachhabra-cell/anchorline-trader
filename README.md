# Anchorline Capital: News-Driven Paper-Trading Pilot

Autonomous system that reads public news, trades a **paper** Alpaca account, emails a nightly report, obeys emailed condition changes, and serves a 3-view dashboard. See [SPEC.md](SPEC.md) for requirements and architecture.

Stack: Next.js on Vercel, Supabase Postgres, Alpaca paper API, Claude API, Gmail SMTP/IMAP, GitHub Actions as the 10-minute scheduler.

## What it does (one tick, every 10 minutes while the US market is open)

1. Reads the mailbox; Claude classifies emails from the authorised sender; condition changes are stored.
2. Syncs fills and positions from Alpaca.
3. Ingests news (Alpaca News, SEC EDGAR 8-Ks).
4. Sells on time stop (3-trading-day limit), stop-loss, take-profit.
5. Claude proposes up to 3 trades from fresh headlines, or none, each citing a news item and a reason.
6. `lib/risk.ts` sizes or rejects every order: 10% per-stock cap, 10% cash floor, no margin, blocked symbols, pause.
7. Closed trades update each source's trust score.

## Setup

1. **Alpaca paper account** (free): alpaca.markets > sign up > switch to *Paper Trading* > generate API keys. Never use a live account.
2. **Supabase**: create a project, open the SQL editor, run `supabase/schema.sql`. Copy the project URL and the `service_role` key.
3. **Mailbox**: a dedicated Gmail account, 2-step verification on, then create an *App password*. This address is what the system sends from and reads. Give Mesa this address in the submission form.
4. **Anthropic API key** for the analyst model.
5. **Vercel**: import this repo, add every variable from `.env.example`. Set `CRON_SECRET` to a long random string.
6. **Scheduler**: in the GitHub repo add secrets `CRON_SECRET` and `APP_URL` (your Vercel URL). The workflow file currently sits at `scheduler/tick.yml` because the GitHub token lacked `workflow` scope. Run `gh auth refresh -s workflow`, then `mkdir -p .github/workflows && git mv scheduler/tick.yml .github/workflows/tick.yml`, commit and push. It then calls `/api/cron/tick` every 10 minutes during market hours. The evening report runs from the Vercel cron in `vercel.json` (14:00 UTC, about 7:30 pm IST).

## Test before the market opens

```bash
# runs one tick even though the market is closed (orders will queue until open)
curl -H "Authorization: Bearer $CRON_SECRET" "$APP_URL/api/cron/tick?force=1"
# see tonight's report without emailing it
curl -H "Authorization: Bearer $CRON_SECRET" "$APP_URL/api/cron/report?preview=1"
```

Then open `/karthik`, `/anand`, `/family/1`.

## Submit to Mesa

Live site URL, dashboard URL (`/karthik`), GitHub repo URL, the Alpaca paper key pair and the system's email address (in Mesa's form only; never commit keys).

## Limits

Learning exercise, not investment advice. 20 completed trades may not be reachable in a short window; the system will not force bad trades to hit the number.
