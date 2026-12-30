import crypto from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { addDemoPotAccess, getSession } from "@/lib/auth";
import { getSolscanLink } from "@/lib/solana";
import { getSupabaseAdmin } from "@/lib/supabase";
import {
  createVibedPayment,
  isVibedSandbox,
  VibedApiError,
} from "@/lib/vibed";

const createPotSchema = z.object({
  title: z.string().trim().min(2).max(80),
  purpose: z.string().trim().min(2).max(240),
  target_usd: z.coerce.number().min(5).max(50000),
  initial_amount_usd: z.coerce.number().min(5).max(10000).default(10),
  creator_name: z.string().trim().min(1).max(50).default("Creator"),
  telegram_chat_id: z.string().trim().max(64).optional().nullable(),
  is_demo: z.boolean().optional().default(false),
});

function makeSlug(title: string): string {
  const base = title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 32);
  const suffix = crypto.randomBytes(3).toString("hex");
  return `${base || "pot"}-${suffix}`;
}

export async function GET() {
  const supabase = getSupabaseAdmin();
  const { data, error } = await supabase
    .from("pots")
    .select(
      "id, slug, title, purpose, target_usd, status, last4, cached_balance_usd, is_sandbox, created_at",
    )
    .order("created_at", { ascending: false })
    .limit(20);

  if (error) {
    return NextResponse.json(
      { error: "Failed to load pots." },
      { status: 500 },
    );
  }

  return NextResponse.json({
    pots: data ?? [],
    is_sandbox: isVibedSandbox(),
  });
}

export async function POST(req: NextRequest) {
  try {
    const json = await req.json();
    const parsed = createPotSchema.safeParse(json);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid pot details.", details: parsed.error.flatten() },
        { status: 400 },
      );
    }

    const sandboxMode = isVibedSandbox();
    const session = await getSession();

    if (parsed.data.is_demo && !sandboxMode) {
      return NextResponse.json(
        { error: "Demo mode is only available with a Vibed sandbox key." },
        { status: 400 },
      );
    }

    if (!parsed.data.is_demo && !session?.wallet) {
      return NextResponse.json(
        {
          error:
            "Connect and sign with a Solana wallet to create a pot, or use Sandbox Demo mode.",
          code: "AUTH_REQUIRED",
        },
        { status: 401 },
      );
    }

    const slug = makeSlug(parsed.data.title);
    const supabase = getSupabaseAdmin();

    const { data: pot, error: potError } = await supabase
      .from("pots")
      .insert({
        slug,
        title: parsed.data.title,
        purpose: parsed.data.purpose,
        target_usd: parsed.data.target_usd,
        creator_wallet: parsed.data.is_demo ? null : (session?.wallet ?? null),
        card_type: "online",
        status: "opening",
        telegram_chat_id: parsed.data.telegram_chat_id || null,
        is_sandbox: sandboxMode,
      })
      .select()
      .single();

    if (potError || !pot) {
      return NextResponse.json(
        { error: "Could not save pot in database." },
        { status: 500 },
      );
    }

    try {
      const payment = await createVibedPayment(
        {
          type: "card",
          card_type: "online",
          amount_usd: parsed.data.initial_amount_usd,
          client_ref: `pot_${pot.id}`,
          name: parsed.data.title.slice(0, 50),
        },
        `openpot-init-${pot.id}`,
      );

      const { data: contribution, error: contribError } = await supabase
        .from("contributions")
        .insert({
          pot_id: pot.id,
          vibed_payment_id: payment.id,
          purpose: "card",
          contributor_name: parsed.data.creator_name,
          contributor_wallet: session?.wallet ?? null,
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

      if (contribError || !contribution) {
        await supabase.from("pots").delete().eq("id", pot.id);
        return NextResponse.json(
          { error: "Payment created but failed to record contribution." },
          { status: 500 },
        );
      }

      if (parsed.data.is_demo) {
        await addDemoPotAccess(pot.slug);
      }

      return NextResponse.json(
        {
          pot,
          contribution: {
            ...contribution,
            solscan_url: getSolscanLink(contribution.pay_address, null),
          },
          payment,
        },
        { status: 201 },
      );
    } catch (err) {
      await supabase.from("pots").delete().eq("id", pot.id);
      if (err instanceof VibedApiError) {
        return NextResponse.json(
          {
            error: err.message,
            code: err.code,
            retry_after: err.retryAfter,
          },
          { status: err.status },
        );
      }
      throw err;
    }
  } catch {
    return NextResponse.json(
      { error: "Unexpected error creating pot." },
      { status: 500 },
    );
  }
}