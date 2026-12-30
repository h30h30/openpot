import crypto from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getSolscanLink } from "@/lib/solana";
import { getSupabaseAdmin } from "@/lib/supabase";
import { createVibedPayment, VibedApiError } from "@/lib/vibed";

const contributeSchema = z.object({
  contributor_name: z.string().trim().min(1).max(50),
  contributor_wallet: z.string().trim().max(64).optional().nullable(),
  amount_usd: z.coerce.number().min(5).max(10000),
});

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ slug: string }> },
) {
  try {
    const { slug } = await context.params;
    const json = await req.json();
    const parsed = contributeSchema.safeParse(json);

    if (!parsed.success) {
      return NextResponse.json(
        {
          error: "Enter a name and an amount of at least $5.",
          details: parsed.error.flatten(),
        },
        { status: 400 },
      );
    }

    const supabase = getSupabaseAdmin();
    const { data: pot, error: potError } = await supabase
      .from("pots")
      .select("*")
      .eq("slug", slug)
      .maybeSingle();

    if (potError || !pot) {
      return NextResponse.json({ error: "Pot not found." }, { status: 404 });
    }

    if (!pot.vibed_card_id || pot.status === "opening") {
      return NextResponse.json(
        {
          error:
            "This pot is waiting for its opening payment to issue the virtual card.",
          code: "POT_NOT_OPEN",
        },
        { status: 409 },
      );
    }

    if (pot.status !== "active") {
      return NextResponse.json(
        {
          error: `Cannot contribute while pot status is "${pot.status}".`,
          code: "POT_CLOSED",
        },
        { status: 409 },
      );
    }

    const requestId = crypto.randomUUID();
    const payment = await createVibedPayment(
      {
        type: "topup",
        card_id: pot.vibed_card_id,
        amount_usd: parsed.data.amount_usd,
        client_ref: `pot_${pot.id}`,
      },
      `openpot-topup-${requestId}`,
    );

    const { data: contribution, error: insertError } = await supabase
      .from("contributions")
      .insert({
        pot_id: pot.id,
        vibed_payment_id: payment.id,
        purpose: "topup",
        contributor_name: parsed.data.contributor_name,
        contributor_wallet: parsed.data.contributor_wallet || null,
        amount_usd: payment.amount_usd,
        price_usd: payment.price_usd,
        fee_usd: payment.fee_usd ?? 0,
        pay_amount: payment.pay_amount,
        pay_address: payment.pay_address,
        checkout_url: payment.checkout_url ?? null,
        solana_pay_url: payment.solana_pay_url ?? null,
        status: payment.status,
      })
      .select()
      .single();

    if (insertError || !contribution) {
      return NextResponse.json(
        { error: "Payment created but failed to save contribution." },
        { status: 500 },
      );
    }

    return NextResponse.json(
      {
        contribution: {
          ...contribution,
          amount_usd: Number(contribution.amount_usd),
          price_usd: Number(contribution.price_usd),
          fee_usd: Number(contribution.fee_usd),
          pay_amount: Number(contribution.pay_amount),
          solscan_url: getSolscanLink(contribution.pay_address, null),
        },
        payment,
      },
      { status: 201 },
    );
  } catch (err) {
    if (err instanceof VibedApiError) {
      return NextResponse.json(
        { error: err.message, code: err.code, retry_after: err.retryAfter },
        { status: err.status },
      );
    }
    return NextResponse.json(
      { error: "Failed to create contribution payment." },
      { status: 500 },
    );
  }
}