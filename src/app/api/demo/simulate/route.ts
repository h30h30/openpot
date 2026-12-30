import crypto from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { canManagePot, getSession } from "@/lib/auth";
import { syncPolledCardTransactions } from "@/lib/card-events";
import { getSupabaseAdmin } from "@/lib/supabase";
import {
  getVibedCard,
  getVibedCardTransactions,
  getVibedPayment,
  isVibedSandbox,
  sandboxCreateVibedTransaction,
  sandboxPayVibedPayment,
  VibedApiError,
} from "@/lib/vibed";

const simulateSchema = z.discriminatedUnion("action", [
  z.object({
    slug: z.string().min(2),
    action: z.literal("pay"),
    payment_id: z.string().min(4),
  }),
  z.object({
    slug: z.string().min(2),
    action: z.literal("transaction"),
    amount_usd: z.coerce.number().min(0.5).max(5000),
    merchant: z.string().trim().min(2).max(60),
    outcome: z.enum(["approved", "declined"]).default("approved"),
  }),
]);

export async function POST(req: NextRequest) {
  try {
    if (!isVibedSandbox()) {
      return NextResponse.json(
        { error: "Simulation is only available in Vibed sandbox mode." },
        { status: 400 },
      );
    }

    const json = await req.json();
    const parsed = simulateSchema.safeParse(json);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid simulation payload.", details: parsed.error.flatten() },
        { status: 400 },
      );
    }

    const supabase = getSupabaseAdmin();
    const { data: pot, error: potError } = await supabase
      .from("pots")
      .select("*")
      .eq("slug", parsed.data.slug)
      .maybeSingle();

    if (potError || !pot) {
      return NextResponse.json({ error: "Pot not found." }, { status: 404 });
    }

    if (!pot.is_sandbox) {
      return NextResponse.json(
        { error: "Cannot run sandbox simulation on a live pot." },
        { status: 400 },
      );
    }

    const session = await getSession();
    if (!canManagePot(session, pot)) {
      return NextResponse.json(
        { error: "Start your own Sandbox Demo pot to run simulations." },
        { status: 403 },
      );
    }

    if (parsed.data.action === "pay") {
      await sandboxPayVibedPayment(
        parsed.data.payment_id,
        `openpot-sim-pay-${crypto.randomUUID()}`,
      );

      // همگام‌سازی فوری وضعیت پرداخت (مفید در تست لوکال و قبل از رسیدن وب‌هوک)
      const livePayment = await getVibedPayment(parsed.data.payment_id);
      await supabase
        .from("contributions")
        .update({
          status: livePayment.status,
          updated_at: new Date().toISOString(),
        })
        .eq("vibed_payment_id", parsed.data.payment_id);

      if (livePayment.card_id && !pot.vibed_card_id) {
        const card = await getVibedCard(livePayment.card_id, false).catch(
          () => null,
        );
        await supabase
          .from("pots")
          .update({
            vibed_card_id: livePayment.card_id,
            status: "active",
            last4: card?.last4 ?? null,
            cached_balance_usd: card?.balance_usd ?? livePayment.amount_usd,
            balance_updated_at: new Date().toISOString(),
          })
          .eq("id", pot.id);
      }

      return NextResponse.json({
        ok: true,
        action: "pay",
        payment: livePayment,
      });
    }

    // شبیه‌سازی خرید موفق یا ردشده
    if (!pot.vibed_card_id) {
      return NextResponse.json(
        { error: "Complete the opening payment first to issue the test card." },
        { status: 409 },
      );
    }

    const txResult = await sandboxCreateVibedTransaction(
      pot.vibed_card_id,
      {
        amount_usd: parsed.data.amount_usd,
        merchant: parsed.data.merchant,
        outcome: parsed.data.outcome,
      },
      `openpot-sim-tx-${crypto.randomUUID()}`,
    );

    // همگام‌سازی موجودی و تراکنش‌ها برای محیط لوکال (بدون جعل تگ وب‌هوک امضادار)
    const [card, txList] = await Promise.all([
      getVibedCard(pot.vibed_card_id, false).catch(() => null),
      getVibedCardTransactions(pot.vibed_card_id).catch(() => ({ data: [] })),
    ]);

    if (card && typeof card.balance_usd === "number") {
      await supabase
        .from("pots")
        .update({
          cached_balance_usd: card.balance_usd,
          balance_updated_at: new Date().toISOString(),
        })
        .eq("id", pot.id);
    }

    await syncPolledCardTransactions(supabase, pot.id, txList.data ?? [], parsed.data.merchant);

    return NextResponse.json({
      ok: true,
      action: "transaction",
      result: txResult,
    });
  } catch (err) {
    if (err instanceof VibedApiError) {
      return NextResponse.json(
        { error: err.message, code: err.code },
        { status: err.status },
      );
    }
    return NextResponse.json(
      { error: "Simulation failed." },
      { status: 500 },
    );
  }
}