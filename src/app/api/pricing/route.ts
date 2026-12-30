import { NextResponse } from "next/server";
import { getVibedPricing, isVibedSandbox, VibedApiError } from "@/lib/vibed";

export async function GET() {
  try {
    const pricing = await getVibedPricing();
    return NextResponse.json({
      is_sandbox: isVibedSandbox(),
      online_card: pricing.online_card ?? {
        card_issue_usd: 10.05,
        topup_fee_percent: 3.8,
        topup_fixed_fee_usd: 0.1,
        topup_min_usd: 5,
      },
      standard_card: {
        card_issue_usd: pricing.card_issue_usd,
        topup_fee_percent: pricing.topup_fee_percent,
        topup_fixed_fee_usd: pricing.topup_fixed_fee_usd,
      },
    });
  } catch (err) {
    if (err instanceof VibedApiError) {
      return NextResponse.json(
        { error: err.message, code: err.code },
        { status: err.status },
      );
    }
    return NextResponse.json(
      { error: "Failed to load Vibed pricing." },
      { status: 500 },
    );
  }
}