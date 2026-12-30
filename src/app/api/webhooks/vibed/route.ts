import crypto from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { findLatestSolanaSignature, getSolscanLink } from "@/lib/solana";
import { getSupabaseAdmin } from "@/lib/supabase";
import { escapeHtml, sendTelegramAlert } from "@/lib/telegram";
import { verifyVibedWebhookSignature } from "@/lib/vibed";

type AnyRecord = Record<string, unknown>;

function asObj(val: unknown): AnyRecord {
  return val && typeof val === "object" && !Array.isArray(val)
    ? (val as AnyRecord)
    : {};
}

function asStr(val: unknown): string | null {
  return typeof val === "string" && val.length > 0 ? val : null;
}

function asNum(val: unknown): number {
  const n = Number(val);
  return Number.isFinite(n) ? n : 0;
}

export async function POST(req: NextRequest) {
  const rawBody = await req.text();
  const signature = req.headers.get("x-vibed-signature");
  const testHeader = req.headers.get("x-vibed-test");

  const signatureValid = verifyVibedWebhookSignature(rawBody, signature);
  if (!signatureValid) {
    return NextResponse.json(
      { error: "Invalid webhook signature." },
      { status: 401 },
    );
  }

  let payload: AnyRecord;
  try {
    payload = JSON.parse(rawBody) as AnyRecord;
  } catch {
    return NextResponse.json({ error: "Invalid JSON." }, { status: 400 });
  }

  const eventType =
    asStr(payload.type) ?? asStr(req.headers.get("x-vibed-event")) ?? "unknown";
  const eventId =
    asStr(payload.id) ??
    `evt_${crypto.createHash("sha256").update(rawBody).digest("hex").slice(0, 24)}`;
  const livemode =
    typeof payload.livemode === "boolean"
      ? payload.livemode
      : testHeader !== "1";

  const supabase = getSupabaseAdmin();

  if (eventType === "test.ping") {
    await supabase.from("webhook_logs").upsert(
      {
        vibed_event_id: eventId,
        event_type: eventType,
        livemode,
        signature_valid: true,
        payload_json: payload,
      },
      { onConflict: "vibed_event_id", ignoreDuplicates: true },
    );
    return NextResponse.json({ ok: true, pong: true });
  }

  // جلوگیری از پردازش تکراری
  const { data: existingLog } = await supabase
    .from("webhook_logs")
    .select("id")
    .eq("vibed_event_id", eventId)
    .maybeSingle();

  if (existingLog) {
    return NextResponse.json({ ok: true, duplicate: true });
  }

  const data = asObj(payload.data);
  const paymentObj = asObj(data.payment);
  const txObj = asObj(data.transaction);

  const paymentId = asStr(paymentObj.id) ?? asStr(data.payment_id);
  const cardId =
    asStr(data.card_id) ?? asStr(paymentObj.card_id) ?? asStr(txObj.card_id);
  const clientRef = asStr(data.client_ref) ?? asStr(paymentObj.client_ref);

  // پیدا کردن صندوق مرتبط
  let pot: AnyRecord | null = null;

  if (cardId) {
    const { data: found } = await supabase
      .from("pots")
      .select("*")
      .eq("vibed_card_id", cardId)
      .maybeSingle();
    pot = found;
  }

  if (!pot && paymentId) {
    const { data: contrib } = await supabase
      .from("contributions")
      .select("pot_id")
      .eq("vibed_payment_id", paymentId)
      .maybeSingle();
    if (contrib?.pot_id) {
      const { data: found } = await supabase
        .from("pots")
        .select("*")
        .eq("id", contrib.pot_id)
        .maybeSingle();
      pot = found;
    }
  }

  if (!pot && clientRef?.startsWith("pot_")) {
    const potId = clientRef.slice(4);
    const { data: found } = await supabase
      .from("pots")
      .select("*")
      .eq("id", potId)
      .maybeSingle();
    pot = found;
  }

  await supabase.from("webhook_logs").insert({
    vibed_event_id: eventId,
    event_type: eventType,
    livemode,
    signature_valid: true,
    pot_id: pot ? asStr(pot.id) : null,
    payload_json: payload,
  });

  if (!pot) {
    return NextResponse.json({ ok: true, matched: false });
  }

  // تفکیک رویدادهای Sandbox و Live
  const isTestEvent = !livemode || testHeader === "1";
  if (Boolean(pot.is_sandbox) !== isTestEvent) {
    return NextResponse.json({ ok: true, ignored: "mode_mismatch" });
  }

  const potId = String(pot.id);
  const potTitle = String(pot.title);
  const chatId = asStr(pot.telegram_chat_id);

  // 1) رویدادهای پرداخت (payment.*)
  if (eventType.startsWith("payment.") && paymentId) {
    const nextStatus =
      eventType === "payment.completed"
        ? "completed"
        : eventType === "payment.underpaid"
          ? "underpaid"
          : eventType === "payment.expired"
            ? "expired"
            : "failed";

    const { data: contrib } = await supabase
      .from("contributions")
      .select("*")
      .eq("vibed_payment_id", paymentId)
      .maybeSingle();

    let txSig = contrib?.solana_tx_sig ?? null;
    if (
      nextStatus === "completed" &&
      !txSig &&
      !pot.is_sandbox &&
      contrib?.pay_address
    ) {
      txSig = await findLatestSolanaSignature(String(contrib.pay_address));
    }

    if (contrib) {
      await supabase
        .from("contributions")
        .update({
          status: nextStatus,
          solana_tx_sig: txSig,
          error_message: asStr(paymentObj.error) ?? asStr(data.error),
          updated_at: new Date().toISOString(),
        })
        .eq("id", contrib.id);
    }

    if (nextStatus === "completed" && cardId && !pot.vibed_card_id) {
      await supabase
        .from("pots")
        .update({ vibed_card_id: cardId, status: "active" })
        .eq("id", potId);
    }

    if (nextStatus === "completed" && contrib) {
      const link = getSolscanLink(String(contrib.pay_address), txSig);
      await sendTelegramAlert(
        chatId,
        `✅ <b>${escapeHtml(potTitle)}</b>\n<b>${escapeHtml(String(contrib.contributor_name))}</b> funded <b>$${Number(contrib.amount_usd).toFixed(2)}</b> onto the virtual card (paid $${Number(contrib.pay_amount).toFixed(2)} USDC).${link ? `\n<a href="${link}">View on Solscan</a>` : ""}`,
      );
    } else if (nextStatus === "underpaid" && contrib) {
      await sendTelegramAlert(
        chatId,
        `⚠️ <b>${escapeHtml(potTitle)}</b>\nContribution from <b>${escapeHtml(String(contrib.contributor_name))}</b> arrived underpaid and was routed to the API balance for creator review.`,
      );
    }
  }

  // 2) رویداد صدور یا لغو کارت
  if (eventType === "card.issued") {
    if (cardId && !pot.vibed_card_id) {
      await supabase
        .from("pots")
        .update({ vibed_card_id: cardId, status: "active" })
        .eq("id", potId);
    }
    await supabase.from("card_events").upsert(
      {
        pot_id: potId,
        vibed_event_id: eventId,
        event_type: "card_issued",
        merchant: "Virtual card issued",
        amount_usd: 0,
        signature_verified: true,
      },
      { onConflict: "vibed_event_id", ignoreDuplicates: true },
    );
  }

  if (eventType === "card.failed") {
    await supabase.from("pots").update({ status: "failed" }).eq("id", potId);
    await supabase.from("card_events").upsert(
      {
        pot_id: potId,
        vibed_event_id: eventId,
        event_type: "card_failed",
        merchant: "Card issuance failed",
        amount_usd: asNum(data.refunded_usd),
        decline_reason: asStr(data.reason),
        signature_verified: true,
      },
      { onConflict: "vibed_event_id", ignoreDuplicates: true },
    );
    await sendTelegramAlert(
      chatId,
      `❌ <b>${escapeHtml(potTitle)}</b>\nCard issuance failed (${escapeHtml(asStr(data.reason) ?? "unknown reason")}). Refunded to API balance.`,
    );
  }

  // 3) رویداد تراکنش کارت (خرید، ردشده، ریفاند، شارژ)
  if (eventType === "card.transaction") {
    const src = Object.keys(txObj).length > 0 ? txObj : data;
    const merchant =
      asStr(src.merchant) ??
      asStr(src.description) ??
      asStr(data.merchant) ??
      "Card transaction";
    const rawAmount = asNum(src.amount_usd ?? data.amount_usd);
    const amountAbs = Math.abs(rawAmount);
    const outcome = (
      asStr(src.outcome) ??
      asStr(src.status) ??
      asStr(data.outcome) ??
      asStr(data.status) ??
      "approved"
    ).toLowerCase();
    const declineReason =
      asStr(src.decline_reason) ?? asStr(data.decline_reason);

    const isDecline = outcome === "declined" || Boolean(declineReason);
    const isTopup =
      outcome === "topup" ||
      merchant.toLowerCase().includes("topup") ||
      /top[\s-]*up/i.test(merchant);
    const isRefund = outcome === "refund" || outcome === "refunded";

    const mappedType = isDecline
      ? "decline"
      : isTopup
        ? "topup"
        : isRefund
          ? "refund"
          : "purchase";

    const { data: unverifiedPolls } = await supabase
      .from("card_events")
      .select("id, merchant")
      .eq("pot_id", potId)
      .eq("event_type", mappedType)
      .eq("amount_usd", amountAbs)
      .eq("signature_verified", false)
      .like("vibed_event_id", "poll_%")
      .order("created_at", { ascending: false })
      .limit(10);

    const matchingPoll = (unverifiedPolls ?? []).find(
      (r) =>
        String(r.merchant || "").trim().toLowerCase() ===
        merchant.trim().toLowerCase(),
    );

    if (matchingPoll) {
      await supabase
        .from("card_events")
        .update({
          vibed_event_id: eventId,
          merchant,
          decline_reason: declineReason,
          signature_verified: true,
        })
        .eq("id", matchingPoll.id);
    } else {
      await supabase.from("card_events").upsert(
        {
          pot_id: potId,
          vibed_event_id: eventId,
          event_type: mappedType,
          merchant,
          amount_usd: amountAbs,
          decline_reason: declineReason,
          signature_verified: true,
          created_at: asStr(payload.created_at) ?? new Date().toISOString(),
        },
        { onConflict: "vibed_event_id", ignoreDuplicates: true },
      );
    }

    if (mappedType === "purchase") {
      await sendTelegramAlert(
        chatId,
        `💳 <b>${escapeHtml(potTitle)}</b>\nSpent <b>$${amountAbs.toFixed(2)}</b> at <b>${escapeHtml(merchant)}</b> (signed webhook verified).`,
      );
    } else if (mappedType === "decline") {
      await sendTelegramAlert(
        chatId,
        `🚫 <b>${escapeHtml(potTitle)}</b>\nDeclined charge of <b>$${amountAbs.toFixed(2)}</b> at <b>${escapeHtml(merchant)}</b>${declineReason ? ` (${escapeHtml(declineReason)})` : ""}.`,
      );
    }
  }

  return NextResponse.json({ ok: true, event_type: eventType });
}