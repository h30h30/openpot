# OpenPot

OpenPot is a shared virtual card pot with a public reconciliation ledger for friends, small teams, and communities splitting recurring costs (such as AI tools, cloud servers, or event expenses) with USDC on Solana.

Built for the Vibed Hackathon (Cards API track) using the Vibed Cards API.

**Live Demo (Sandbox Mode):** [https://openpot-blush.vercel.app](https://openpot-blush.vercel.app)

## 30-Second Judge Walkthrough (No Wallet Required)

1. Open [https://openpot-blush.vercel.app](https://openpot-blush.vercel.app) and click **Try Sandbox Demo (No Wallet)**.
2. In the pot view, click **Simulate pay** to complete the opening USDC payment and issue a shared online virtual card via the Vibed Sandbox API.
3. Use **Sandbox judge controls** to simulate approved purchases, declined charges (with decline reasons), or additional top-ups.
4. Inspect the **Public reconciliation** bar (`Paid = Fees + Loaded` and `Loaded = Spent + Balance`) and open the **Webhook proof** tab to verify `HMAC-SHA256` signed Vibed webhook deliveries.
5. Toggle between **Creator View** and **Public View**. In Creator View, test **Reveal details** (card credentials and 3DS verification codes) and **Freeze card** (requires typing `FREEZE` to confirm).

## How It Works

* **Open a pot:** A creator sets a title, allowed purpose, target amount, and opening load (minimum $5), optionally linking a Telegram group chat ID for real-time alerts.
* **Pool USDC on Solana:** Contributors chip in $5 or more without creating an account. Live issuance and top-up fees are fetched directly from `/v1/pricing` and shown before payment.
* **Public spending ledger:** Every pot has a shareable URL that requires no login. Deposits link to Solscan on live pots, while purchases, declines, top-ups, refunds, and freeze events are logged via verified Vibed webhooks.
* **Creator controls:** Only the pot creator (verified via Solana wallet signature or sandbox demo session) can reveal virtual card credentials, fetch 3DS codes, or freeze/unfreeze the virtual card.

## Vibed Cards API Integration

* `GET /v1/pricing` for live online virtual card issuance and top-up rates
* `POST /v1/payments` (`purpose: "card"`, `card_type: "online"`) for pot creation and initial issuance
* `POST /v1/payments` (`purpose: "topup"`) for group contributions onto the same virtual card
* `GET /v1/cards/:id`, `GET /v1/cards/:id/transactions`, `GET /v1/cards/:id/codes`, and card freeze/unfreeze endpoints
* `POST /api/webhooks/vibed` with `X-Vibed-Signature` (`HMAC-SHA256` timing-safe verification) and idempotent deduplication against API sync
* Sandbox simulation endpoints (`/v1/sandbox/...`) exposed cleanly for no-wallet judging

## Trust Model and Limitations

OpenPot prioritizes honest disclosure over overstated guarantees:
* The pot creator controls the virtual card credentials and can spend from it. OpenPot makes deposits and card activity public in real time; it does not pre-approve or block individual merchants.
* On live pots, USDC deposits are verifiable on Solana via Solscan, while card activity relies on Vibed signed webhooks.
* Funds loaded onto a virtual card cannot be automatically refunded if a pot does not reach its target. Underpaid or failed payments settle to the operator API balance for manual review.

## Tech Stack

* **Frontend & API:** Next.js (App Router), TypeScript, Tailwind CSS
* **Database:** Supabase (PostgreSQL)
* **Payments & Virtual Cards:** Vibed Cards API (`vbd_test_` sandbox / `vbd_live_` ready)
* **Notifications:** Telegram Bot API (optional per-pot group alerts)

## Local Setup

```bash
npm install
```

Create `.env.local` with:

```env
NEXT_PUBLIC_APP_URL=http://localhost:3000
NEXT_PUBLIC_SUPABASE_URL=
SUPABASE_SERVICE_ROLE_KEY=
VIBED_API_KEY=
VIBED_WEBHOOK_SECRET=
SESSION_SECRET=
TELEGRAM_BOT_TOKEN=
```

Run the database schema in Supabase SQL Editor (`supabase/schema.sql`), then start the app:

```bash
npm run dev
```