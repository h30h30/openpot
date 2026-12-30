import { NextRequest, NextResponse } from "next/server";
import { canManagePot, getSession } from "@/lib/auth";
import { getSupabaseAdmin } from "@/lib/supabase";
import {
  getVibedCard,
  getVibedCardCodes,
  VibedApiError,
} from "@/lib/vibed";

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ slug: string }> },
) {
  try {
    const { slug } = await context.params;
    const supabase = getSupabaseAdmin();

    const { data: pot, error: potError } = await supabase
      .from("pots")
      .select("id, slug, creator_wallet, vibed_card_id, is_sandbox, status")
      .eq("slug", slug)
      .maybeSingle();

    if (potError || !pot) {
      return NextResponse.json({ error: "Pot not found." }, { status: 404 });
    }

    const session = await getSession();
    if (!canManagePot(session, pot)) {
      return NextResponse.json(
        { error: "Only the pot creator can view virtual card details." },
        { status: 403 },
      );
    }

    if (!pot.vibed_card_id) {
      return NextResponse.json(
        { error: "Virtual card has not been issued yet." },
        { status: 409 },
      );
    }

    const [card, codesRes] = await Promise.all([
      getVibedCard(pot.vibed_card_id, true),
      getVibedCardCodes(pot.vibed_card_id).catch(() => ({ codes: [] })),
    ]);

    return NextResponse.json(
      {
        card: {
          id: card.id,
          status: card.status,
          frozen: Boolean(card.frozen || card.status === "frozen"),
          last4: card.last4 ?? null,
          name: card.name ?? null,
          number: card.number ?? null,
          cvv: card.cvv ?? null,
          expiry: card.expiry ?? null,
          billing_address: card.billing_address ?? null,
          details_url: card.details_url ?? null,
          balance_usd: card.balance_usd ?? null,
        },
        codes: codesRes.codes ?? [],
      },
      {
        headers: {
          "Cache-Control": "no-store, max-age=0",
        },
      },
    );
  } catch (err) {
    if (err instanceof VibedApiError) {
      if (err.status === 503) {
        return NextResponse.json(
          {
            error: "Card issuer is busy. Please retry in a few seconds.",
            code: err.code,
            retry_after: err.retryAfter,
          },
          { status: 503 },
        );
      }
      return NextResponse.json(
        { error: err.message, code: err.code },
        { status: err.status },
      );
    }
    return NextResponse.json(
      { error: "Could not load virtual card details." },
      { status: 500 },
    );
  }
}