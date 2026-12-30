import crypto from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { canManagePot, getSession } from "@/lib/auth";
import { getSupabaseAdmin } from "@/lib/supabase";
import { escapeHtml, sendTelegramAlert } from "@/lib/telegram";
import {
  freezeVibedCard,
  unfreezeVibedCard,
  VibedApiError,
} from "@/lib/vibed";

const freezeSchema = z.object({
  action: z.enum(["freeze", "unfreeze"]).default("freeze"),
  confirm_text: z.string().optional(),
});

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ slug: string }> },
) {
  try {
    const { slug } = await context.params;
    const raw = await req.json().catch(() => ({}));
    const parsed = freezeSchema.safeParse(raw);
    if (!parsed.success) {
      return NextResponse.json({ error: "Invalid action." }, { status: 400 });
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

    const session = await getSession();
    if (!canManagePot(session, pot)) {
      return NextResponse.json(
        { error: "Only the pot creator can freeze or unfreeze the card." },
        { status: 403 },
      );
    }

    if (!pot.vibed_card_id) {
      return NextResponse.json(
        { error: "Virtual card has not been issued yet." },
        { status: 409 },
      );
    }

    const action = parsed.data.action;
    if (
      action === "freeze" &&
      parsed.data.confirm_text?.trim().toUpperCase() !== "FREEZE"
    ) {
      return NextResponse.json(
        {
          error: 'Type "FREEZE" to confirm freezing the shared virtual card.',
          code: "CONFIRMATION_REQUIRED",
        },
        { status: 400 },
      );
    }
    const idempKey = `openpot-${action}-${pot.id}-${crypto.randomUUID()}`;

    if (action === "freeze") {
      await freezeVibedCard(pot.vibed_card_id, idempKey);
    } else {
      await unfreezeVibedCard(pot.vibed_card_id, idempKey);
    }

    const nextStatus = action === "freeze" ? "frozen" : "active";
    await supabase
      .from("pots")
      .update({ status: nextStatus })
      .eq("id", pot.id);

    await supabase.from("card_events").insert({
      pot_id: pot.id,
      vibed_event_id: `${action}_${crypto.randomUUID()}`,
      event_type: action,
      merchant: action === "freeze" ? "Card frozen by creator" : "Card unfrozen by creator",
      amount_usd: 0,
      signature_verified: false,
    });

    await sendTelegramAlert(
      pot.telegram_chat_id,
      action === "freeze"
        ? `🧊 <b>${escapeHtml(pot.title)}</b>\nThe shared virtual card has been <b>frozen</b> by the creator. No further spending can occur.`
        : `🔓 <b>${escapeHtml(pot.title)}</b>\nThe shared virtual card has been <b>unfrozen</b> by the creator.`,
    );

    return NextResponse.json({ ok: true, status: nextStatus });
  } catch (err) {
    if (err instanceof VibedApiError) {
      return NextResponse.json(
        { error: err.message, code: err.code },
        { status: err.status },
      );
    }
    return NextResponse.json(
      { error: "Failed to update virtual card status." },
      { status: 500 },
    );
  }
}