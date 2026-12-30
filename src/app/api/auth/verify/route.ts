import { cookies } from "next/headers";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import {
  buildSignMessage,
  getSession,
  setSession,
  verifySolanaWalletSignature,
} from "@/lib/auth";
import { getSupabaseAdmin } from "@/lib/supabase";
import { isVibedSandbox } from "@/lib/vibed";

const verifySchema = z.object({
  wallet: z.string().min(32).max(64),
  nonce: z.string().min(16).max(128),
  signature: z.string().min(40).max(128),
});

export async function GET() {
  const session = await getSession();
  return NextResponse.json({
    wallet: session?.wallet ?? null,
    demo_pot_slugs: session?.demoPotSlugs ?? [],
    is_sandbox: isVibedSandbox(),
  });
}

export async function POST(req: NextRequest) {
  try {
    const json = await req.json();
    const parsed = verifySchema.safeParse(json);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid verification payload." },
        { status: 400 },
      );
    }

    const { wallet, nonce, signature } = parsed.data;
    const supabase = getSupabaseAdmin();

    const { data: nonceRow } = await supabase
      .from("auth_nonces")
      .select("nonce, expires_at")
      .eq("nonce", nonce)
      .maybeSingle();

    if (!nonceRow || new Date(nonceRow.expires_at).getTime() < Date.now()) {
      return NextResponse.json(
        { error: "Sign-in nonce expired or invalid." },
        { status: 401 },
      );
    }

    const message = buildSignMessage(wallet, nonce);
    const valid = verifySolanaWalletSignature(wallet, message, signature);
    if (!valid) {
      return NextResponse.json(
        { error: "Wallet signature verification failed." },
        { status: 401 },
      );
    }

    await supabase.from("auth_nonces").delete().eq("nonce", nonce);

    const existing = await getSession();
    await setSession({
      wallet,
      demoPotSlugs: existing?.demoPotSlugs ?? [],
    });

    return NextResponse.json({ ok: true, wallet });
  } catch {
    return NextResponse.json({ error: "Bad request." }, { status: 400 });
  }
}

export async function DELETE() {
  const store = await cookies();
  store.delete("openpot_session");
  return NextResponse.json({ ok: true });
}