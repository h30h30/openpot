import { NextRequest, NextResponse } from "next/server";
import { canManagePot, getSession } from "@/lib/auth";
import { syncPolledCardTransactions } from "@/lib/card-events";
import { findLatestSolanaSignature, getSolscanLink } from "@/lib/solana";
import { getSupabaseAdmin } from "@/lib/supabase";
import {
  getVibedCard,
  getVibedCardTransactions,
  getVibedPayment,
  VibedApiError,
} from "@/lib/vibed";

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ slug: string }> },
) {
  const { slug } = await context.params;
  const shouldSyncTx = req.nextUrl.searchParams.get("sync") === "1";
  const supabase = getSupabaseAdmin();

  const { data: potRow, error: potError } = await supabase
    .from("pots")
    .select("*")
    .eq("slug", slug)
    .maybeSingle();

  if (potError || !potRow) {
    return NextResponse.json({ error: "Pot not found." }, { status: 404 });
  }

  let pot = { ...potRow };

  const { data: initialContributions } = await supabase
    .from("contributions")
    .select("*")
    .eq("pot_id", pot.id)
    .order("created_at", { ascending: false });

  let contributions = initialContributions ?? [];

  // 1) همگام‌سازی پرداخت‌های در حال انتظار با Vibed
  const pending = contributions.filter((c) =>
    ["waiting", "paid", "processing"].includes(c.status),
  );

  for (const item of pending) {
    try {
      const livePayment = await getVibedPayment(item.vibed_payment_id);
      const statusChanged = livePayment.status !== item.status;
      let txSig = item.solana_tx_sig as string | null;

      if (
        livePayment.status === "completed" &&
        !txSig &&
        !pot.is_sandbox &&
        item.pay_address
      ) {
        txSig = await findLatestSolanaSignature(item.pay_address);
      }

      if (statusChanged || txSig !== item.solana_tx_sig) {
        const { data: updated } = await supabase
          .from("contributions")
          .update({
            status: livePayment.status,
            solana_tx_sig: txSig,
            error_message: livePayment.error ?? null,
            updated_at: new Date().toISOString(),
          })
          .eq("id", item.id)
          .select()
          .single();

        if (updated) {
          contributions = contributions.map((c) =>
            c.id === updated.id ? updated : c,
          );
        }
      }

      if (
        livePayment.status === "completed" &&
        livePayment.card_id &&
        !pot.vibed_card_id
      ) {
        const { data: updatedPot } = await supabase
          .from("pots")
          .update({
            vibed_card_id: livePayment.card_id,
            status: "active",
          })
          .eq("id", pot.id)
          .select()
          .single();

        if (updatedPot) {
          pot = updatedPot;
        }
      }
    } catch {
      // اگر Vibed موقتاً در دسترس نبود، آخرین وضعیت دیتابیس را نمایش می‌دهیم
    }
  }

  // 2) گرفتن موجودی زنده کارت (در صورت صدور کارت)
  let cardSyncWarning: string | null = null;
  let liveBalanceUsd = Number(pot.cached_balance_usd || 0);

  if (pot.vibed_card_id) {
    try {
      const card = await getVibedCard(pot.vibed_card_id, false);
      const nextStatus =
        card.status === "failed"
          ? "failed"
          : card.frozen || card.status === "frozen"
            ? "frozen"
            : "active";

      if (typeof card.balance_usd === "number") {
        liveBalanceUsd = card.balance_usd;
      }

      const { data: updatedPot } = await supabase
        .from("pots")
        .update({
          status: nextStatus,
          last4: card.last4 ?? pot.last4,
          cached_balance_usd: liveBalanceUsd,
          balance_updated_at: new Date().toISOString(),
        })
        .eq("id", pot.id)
        .select()
        .single();

      if (updatedPot) {
        pot = updatedPot;
      }

      // همگام‌سازی تراکنش‌ها روی درخواست صریح (مفید برای تست لوکال قبل از اتصال وب‌هوک)
      if (shouldSyncTx) {
        const txRes = await getVibedCardTransactions(pot.vibed_card_id);
        await syncPolledCardTransactions(supabase, pot.id, txRes.data ?? []);
      }
    } catch (err) {
      if (err instanceof VibedApiError && err.status === 503) {
        cardSyncWarning =
          "Card issuer is temporarily busy. Showing last synced balance.";
      } else {
        cardSyncWarning = "Live card sync unavailable. Showing last known state.";
      }
    }
  }

  const [{ data: cardEvents }, { data: webhookLogs }] = await Promise.all([
    supabase
      .from("card_events")
      .select("*")
      .eq("pot_id", pot.id)
      .order("created_at", { ascending: false }),
    supabase
      .from("webhook_logs")
      .select("id, vibed_event_id, event_type, livemode, signature_valid, received_at")
      .eq("pot_id", pot.id)
      .order("received_at", { ascending: false })
      .limit(25),
  ]);

  const events = cardEvents ?? [];

  // 3) محاسبه معادله ۴عددی تطبیق حساب
  const completedContribs = contributions.filter((c) => c.status === "completed");
  const totalPaidUsdc = round2(
    completedContribs.reduce((sum, c) => sum + Number(c.pay_amount || 0), 0),
  );
  const totalLoadedToCardUsd = round2(
    completedContribs.reduce((sum, c) => sum + Number(c.amount_usd || 0), 0),
  );
  const totalFeesAndIssuanceUsd = round2(totalPaidUsdc - totalLoadedToCardUsd);

  const grossSpent = events
    .filter((e) => e.event_type === "purchase")
    .reduce((sum, e) => sum + Number(e.amount_usd || 0), 0);
  const totalRefunds = events
    .filter((e) => e.event_type === "refund")
    .reduce((sum, e) => sum + Number(e.amount_usd || 0), 0);
  const totalSpentUsd = round2(Math.max(0, grossSpent - totalRefunds));

  const targetUsd = Number(pot.target_usd || 0);
  const progressPercent =
    targetUsd > 0
      ? Math.min(100, Math.round((totalLoadedToCardUsd / targetUsd) * 100))
      : 0;

  const hasUnsettledPayments = contributions.some((c) =>
    ["underpaid", "failed"].includes(c.status),
  );

  const session = await getSession();
  const isCreator = canManagePot(session, pot);

  return NextResponse.json({
    pot: {
      id: pot.id,
      slug: pot.slug,
      title: pot.title,
      purpose: pot.purpose,
      target_usd: targetUsd,
      status: pot.status,
      card_type: pot.card_type,
      last4: pot.last4,
      has_card: Boolean(pot.vibed_card_id),
      has_telegram: Boolean(pot.telegram_chat_id),
      is_sandbox: pot.is_sandbox,
      balance_updated_at: pot.balance_updated_at,
      created_at: pot.created_at,
    },
    is_creator: isCreator,
    card_sync_warning: cardSyncWarning,
    reconciliation: {
      total_paid_usdc: totalPaidUsdc,
      total_fees_and_issuance_usd: totalFeesAndIssuanceUsd,
      total_loaded_to_card_usd: totalLoadedToCardUsd,
      total_spent_usd: totalSpentUsd,
      current_balance_usd: round2(liveBalanceUsd),
      progress_percent: progressPercent,
      has_unsettled_payments: hasUnsettledPayments,
    },
    contributions: contributions.map((c) => ({
      ...c,
      amount_usd: Number(c.amount_usd),
      price_usd: Number(c.price_usd),
      fee_usd: Number(c.fee_usd),
      pay_amount: Number(c.pay_amount),
      solscan_url: getSolscanLink(c.pay_address, c.solana_tx_sig),
    })),
    card_events: events.map((e) => ({
      ...e,
      amount_usd: Number(e.amount_usd),
    })),
    webhook_logs: webhookLogs ?? [],
  });
}