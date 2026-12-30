# OpenPot

OpenPot is a shared virtual card pot with a public reconciliation ledger for friends, small teams, and communities splitting recurring costs (AI tools, cloud servers, event expenses) with USDC on Solana.

Built for the Vibed Hackathon (Cards API track) using the Vibed Cards API.

* **Live Demo (Sandbox Mode):** https://openpot-blush.vercel.app
* **Repository:** https://github.com/h30h30/openpot

![OpenPot public reconciliation ledger](./public/screenshot.png)

## 30-Second Judge Walkthrough (No Wallet Required)

1. Open [https://openpot-blush.vercel.app](https://openpot-blush.vercel.app) in a standard browser (JavaScript enabled) and click **Try Sandbox Demo (No Wallet)**.
2. In the pot view, click **Simulate pay** to complete the opening USDC payment and issue a shared online virtual card via the Vibed Sandbox API.
3. Use **Sandbox judge controls** to simulate approved purchases, declined charges (with decline reasons), or additional top-ups.
4. Inspect the **Public reconciliation** bar (`Paid = Fees + Loaded` and `Loaded = Spent + Balance`) and open the **Webhook proof** tab to verify `HMAC-SHA256` signed Vibed webhook deliveries.
5. Toggle between **Creator View** and **Public View**. In Creator View, test **Reveal details** (card credentials and 3DS verification codes) and **Freeze card** (requires typing `FREEZE` to confirm).

## How It Works

* **Open a pot:** A creator sets a title, allowed purpose, target amount, and opening load (minimum $5), optionally linking a Telegram group chat ID for real-time alerts.
* **Pool USDC on Solana:** Contributors chip in $5 or more without creating an account. Live issuance and top-up fees are fetched from `/v1/pricing` and shown before payment.
* **Public spending ledger:** Every pot has a shareable URL that requires no login. Deposits link to Solscan on live pots, while purchases, declines, top-ups, refunds, and freeze events are logged via verified Vibed webhooks.
* **Creator controls:** Only the pot creator (verified via Solana wallet signature, or a sandbox-only demo session cookie) can reveal virtual card credentials, fetch 3DS codes, or freeze/unfreeze the virtual card.

## Vibed Cards API Integration

* `GET /v1/pricing` for online virtual card issuance and top-up rates
* `POST /v1/payments` (`purpose: "card"`, `card_type: "online"`) for pot creation and initial issuance
* `POST /v1/payments` (`purpose: "topup"`) for group contributions onto the same virtual card
* `GET /v1/cards/:id`, `GET /v1/cards/:id/transactions`, `GET /v1/cards/:id/codes`, and card freeze/unfreeze endpoints
* `POST /api/webhooks/vibed` with `X-Vibed-Signature` (`HMAC-SHA256` timing-safe verification) and idempotent deduplication against API sync
* Sandbox simulation endpoints (`/v1/sandbox/...`) restricted on the server to sandbox pots only

## Trust Model and Limitations

* **Creator custody:** The pot creator controls the virtual card credentials and can spend from it. OpenPot makes deposits and card activity public in real time; it does not pre-approve or block individual merchants.
* **Verification boundary:** On live pots, USDC deposits are verifiable on Solana via Solscan, while card spending records rely on Vibed signed webhooks.
* **No automatic refunds:** Funds loaded onto a virtual card cannot be automatically refunded if a pot does not reach its target.
* **Underpaid or failed payments:** Underpaid or failed deposits settle to the operator's Vibed API balance rather than returning automatically to the sender. Contributors who need manual recovery should contact the pot operator or creator with their Vibed `payment_id` and Solana transaction signature.
* **Current environment:** Tested end-to-end against the Vibed Sandbox API (`vbd_test_`). Live money flow (`vbd_live_`) has not yet been tested pending live partner key approval.

## Tech Stack

* **Frontend & API:** Next.js (App Router), TypeScript, Tailwind CSS
* **Database:** Supabase (PostgreSQL with Row Level Security enabled; server-side access via service role only)
* **Payments & Virtual Cards:** Vibed Cards API (`vbd_test_` sandbox)
* **Notifications:** Telegram Bot API via [@openpot_alerts_bot](https://t.me/openpot_alerts_bot) (optional per-pot group or DM alerts)

## Local Setup & Webhook Configuration

```bash
git clone [https://github.com/h30h30/openpot.git](https://github.com/h30h30/openpot.git)
cd openpot
npm install
```

Create `.env.local`:

```env
NEXT_PUBLIC_APP_URL=http://localhost:3000
NEXT_PUBLIC_SUPABASE_URL=
SUPABASE_SERVICE_ROLE_KEY=
VIBED_API_KEY=
VIBED_WEBHOOK_SECRET=
SESSION_SECRET=
TELEGRAM_BOT_TOKEN=
```

1. Run `supabase/schema.sql` in the Supabase SQL Editor and make sure RLS is enabled on all tables (`pots`, `contributions`, `card_events`, `webhook_logs`, `auth_nonces`).
2. Start locally with `npm run dev`.
3. For signed webhook delivery, deploy to a public HTTPS URL (for example `https://openpot-blush.vercel.app`) and register the endpoint in the Vibed Partner panel:
   * **Webhook URL:** `https://<your-domain>/api/webhooks/vibed`
   * Copy the generated **Webhook secret** into `VIBED_WEBHOOK_SECRET` and redeploy.
   * Use **Send test event** in the Vibed panel to verify a `200 OK` response.