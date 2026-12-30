import crypto from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { buildSignMessage } from "@/lib/auth";
import { getSupabaseAdmin } from "@/lib/supabase";

const bodySchema = z.object({
  wallet: z.string().min(32).max(64),
});

export async function POST(req: NextRequest) {
  try {
    const json = await req.json();
    const parsed = bodySchema.safeParse(json);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid Solana wallet address." },
        { status: 400 },
      );
    }

    const nonce = crypto.randomBytes(16).toString("hex");
    const expiresAt = new Date(Date.now() + 10 * 60 * 1000).toISOString();

    const supabase = getSupabaseAdmin();
    const { error } = await supabase
      .from("auth_nonces")
      .insert({ nonce, expires_at: expiresAt });

    if (error) {
      return NextResponse.json(
        { error: "Could not issue sign-in nonce." },
        { status: 500 },
      );
    }

    return NextResponse.json({
      nonce,
      message: buildSignMessage(parsed.data.wallet, nonce),
      expires_at: expiresAt,
    });
  } catch {
    return NextResponse.json({ error: "Bad request." }, { status: 400 });
  }
}