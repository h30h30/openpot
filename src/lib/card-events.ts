import type { SupabaseClient } from "@supabase/supabase-js";
import type { VibedCardTransaction } from "@/lib/vibed";

export function normalizeEventKey(
  eventType: string,
  amountUsd: number,
  merchant: string,
): string {
  return (
    eventType +
    "|" +
    Math.abs(Number(amountUsd || 0)).toFixed(2) +
    "|" +
    merchant.trim().toLowerCase()
  );
}

export async function syncPolledCardTransactions(
  supabase: SupabaseClient,
  potId: string,
  transactions: VibedCardTransaction[],
  fallbackMerchant = "Card transaction",
): Promise<void> {
  if (!transactions.length) return;

  const { data: existingRows } = await supabase
    .from("card_events")
    .select("vibed_event_id, event_type, amount_usd, merchant")
    .eq("pot_id", potId);

  const existingIds = new Set<string>();
  const dbCounts = new Map<string, number>();

  for (const row of existingRows ?? []) {
    if (row.vibed_event_id) existingIds.add(String(row.vibed_event_id));
    const key = normalizeEventKey(
      String(row.event_type || ""),
      Number(row.amount_usd || 0),
      String(row.merchant || ""),
    );
    dbCounts.set(key, (dbCounts.get(key) ?? 0) + 1);
  }

  const parsed = transactions.map((tx) => {
    const isDecline = tx.status === "declined" || Boolean(tx.decline_reason);
    const isTopup =
      tx.status === "topup" ||
      tx.description?.toLowerCase().includes("topup") ||
      /top[\s-]*up/i.test(tx.description || "");
    const eventType = isDecline
      ? "decline"
      : isTopup
        ? "topup"
        : Number(tx.amount_usd) > 0
          ? "refund"
          : "purchase";
    const merchant = tx.description || fallbackMerchant;
    const amountAbs = Math.abs(Number(tx.amount_usd || 0));
    const pollId = "poll_" + tx.id;
    const key = normalizeEventKey(eventType, amountAbs, merchant);
    return { tx, eventType, merchant, amountAbs, pollId, key };
  });

  const vibedCounts = new Map<string, number>();
  for (const item of parsed) {
    vibedCounts.set(item.key, (vibedCounts.get(item.key) ?? 0) + 1);
  }

  for (const item of parsed) {
    if (existingIds.has(item.pollId)) continue;
    const currentDb = dbCounts.get(item.key) ?? 0;
    const totalVibed = vibedCounts.get(item.key) ?? 0;
    if (currentDb >= totalVibed) continue;

    await supabase.from("card_events").upsert(
      {
        pot_id: potId,
        vibed_event_id: item.pollId,
        event_type: item.eventType,
        merchant: item.merchant,
        amount_usd: item.amountAbs,
        decline_reason: item.tx.decline_reason ?? null,
        signature_verified: false,
        created_at: item.tx.date || new Date().toISOString(),
      },
      { onConflict: "vibed_event_id", ignoreDuplicates: true },
    );

    existingIds.add(item.pollId);
    dbCounts.set(item.key, currentDb + 1);
  }
}
