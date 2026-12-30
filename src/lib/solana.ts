const DEFAULT_RPC = "https://api.mainnet-beta.solana.com";

export async function findLatestSolanaSignature(
  address: string,
): Promise<string | null> {
  const rpcUrl = process.env.NEXT_PUBLIC_SOLANA_RPC_URL || DEFAULT_RPC;
  try {
    const res = await fetch(rpcUrl, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        jsonrpc: "2.0",
        id: 1,
        method: "getSignaturesForAddress",
        params: [address, { limit: 1 }],
      }),
      cache: "no-store",
    });

    if (!res.ok) return null;
    const json = (await res.json()) as {
      result?: Array<{ signature?: string }>;
    };
    return json.result?.[0]?.signature ?? null;
  } catch {
    return null;
  }
}

export function getSolscanLink(
  payAddress: string,
  txSig?: string | null,
): string | null {
  if (!payAddress || payAddress.toUpperCase().startsWith("SANDBOX")) return null;
  if (txSig) {
    return `https://solscan.io/tx/${encodeURIComponent(txSig)}`;
  }
  return `https://solscan.io/account/${encodeURIComponent(payAddress)}`;
}