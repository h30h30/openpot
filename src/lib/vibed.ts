import crypto from "node:crypto";

const DEFAULT_BASE_URL = "https://vibed.cards/api/v1";

export class VibedApiError extends Error {
  status: number;
  code: string;
  retryAfter: number | null;

  constructor(
    status: number,
    code: string,
    message: string,
    retryAfter: number | null = null,
  ) {
    super(message);
    this.name = "VibedApiError";
    this.status = status;
    this.code = code;
    this.retryAfter = retryAfter;
  }
}

export interface VibedPricing {
  card_issue_usd: number;
  topup_fee_percent: number;
  topup_fixed_fee_usd: number;
  online_card?: {
    card_issue_usd: number;
    topup_fee_percent: number;
    topup_fixed_fee_usd: number;
    topup_min_usd: number;
  };
}

export interface VibedPaymentResponse {
  id: string;
  object?: string;
  status:
    | "waiting"
    | "paid"
    | "processing"
    | "completed"
    | "failed"
    | "expired"
    | "underpaid";
  purpose: "card" | "topup";
  card_type?: "online" | "standard" | null;
  card_id?: string | null;
  amount_usd: number;
  price_usd: number;
  fee_usd?: number;
  pay_amount: number;
  pay_currency?: string;
  pay_network?: string;
  pay_address: string;
  checkout_url?: string;
  solana_pay_url?: string;
  received_usdc?: number;
  error?: string | null;
  expires_at?: string;
  livemode?: boolean;
}

export interface VibedCardResponse {
  id: string;
  status: string;
  type?: "online" | "standard";
  last4?: string | null;
  expiry?: string | null;
  balance_usd?: number | null;
  balance_as_of?: string | null;
  frozen?: boolean;
  activation_pending?: boolean;
  wallet_method?: string;
  client_ref?: string | null;
  name?: string | null;
  number?: string;
  cvv?: string;
  billing_address?: string;
  details_url?: string;
  livemode?: boolean;
}

export interface VibedCardTransaction {
  id: string;
  description: string;
  amount_usd: number;
  status: string;
  decline_reason?: string | null;
  date: string;
}

export interface VibedCardTransactionsResponse {
  data: VibedCardTransaction[];
  stale?: boolean;
  as_of?: string | null;
}

export interface VibedVerificationCodesResponse {
  codes: Array<{
    code: string;
    kind: string;
    received_at: string;
  }>;
  wallet_code_status?: string;
}

function getBaseUrl(): string {
  return (process.env.VIBED_API_BASE_URL || DEFAULT_BASE_URL).replace(/\/$/, "");
}

function getApiKey(): string {
  const key = process.env.VIBED_API_KEY;
  if (!key) {
    throw new Error("Missing VIBED_API_KEY in environment.");
  }
  return key;
}

export function isVibedSandbox(): boolean {
  return (process.env.VIBED_API_KEY || "").startsWith("vbd_test_");
}

async function vibedFetch<T>(
  path: string,
  options: {
    method?: "GET" | "POST";
    body?: Record<string, unknown>;
    idempotencyKey?: string;
    requireAuth?: boolean;
  } = {},
): Promise<T> {
  const { method = "GET", body, idempotencyKey, requireAuth = true } = options;
  const headers: Record<string, string> = {
    Accept: "application/json",
  };

  if (requireAuth) {
    headers.Authorization = `Bearer ${getApiKey()}`;
  }
  if (body) {
    headers["Content-Type"] = "application/json";
  }
  if (idempotencyKey) {
    headers["Idempotency-Key"] = idempotencyKey;
  }

  const res = await fetch(`${getBaseUrl()}${path}`, {
    method,
    headers,
    body: body ? JSON.stringify(body) : undefined,
    cache: "no-store",
  });

  const text = await res.text();
  let parsed: Record<string, unknown> = {};
  if (text) {
    try {
      parsed = JSON.parse(text) as Record<string, unknown>;
    } catch {
      parsed = { message: text };
    }
  }

  if (!res.ok) {
    const retryHeader = res.headers.get("retry-after");
    const retryAfter = retryHeader ? Number.parseInt(retryHeader, 10) : null;
    const code =
      typeof parsed.code === "string"
        ? parsed.code
        : typeof parsed.error === "string"
          ? parsed.error
          : `HTTP_${res.status}`;
    const message =
      typeof parsed.message === "string"
        ? parsed.message
        : `Vibed API error (${res.status}): ${code}`;
    throw new VibedApiError(
      res.status,
      code,
      message,
      Number.isFinite(retryAfter) ? retryAfter : null,
    );
  }

  return parsed as T;
}

export async function getVibedPricing(): Promise<VibedPricing> {
  return vibedFetch<VibedPricing>("/pricing", { requireAuth: false });
}

export async function createVibedPayment(
  input: {
    type: "card" | "topup";
    card_id?: string;
    amount_usd: number;
    client_ref?: string;
    name?: string;
    email?: string;
    card_type?: "online" | "standard";
  },
  idempotencyKey: string,
): Promise<VibedPaymentResponse> {
  return vibedFetch<VibedPaymentResponse>("/payments", {
    method: "POST",
    body: input,
    idempotencyKey,
  });
}

export async function getVibedPayment(
  paymentId: string,
): Promise<VibedPaymentResponse> {
  return vibedFetch<VibedPaymentResponse>(
    `/payments/${encodeURIComponent(paymentId)}`,
  );
}

export async function getVibedCard(
  cardId: string,
  reveal = false,
): Promise<VibedCardResponse> {
  const qs = reveal ? "?reveal=true" : "";
  return vibedFetch<VibedCardResponse>(
    `/cards/${encodeURIComponent(cardId)}${qs}`,
  );
}

export async function getVibedCardTransactions(
  cardId: string,
): Promise<VibedCardTransactionsResponse> {
  return vibedFetch<VibedCardTransactionsResponse>(
    `/cards/${encodeURIComponent(cardId)}/transactions`,
  );
}

export async function getVibedCardCodes(
  cardId: string,
): Promise<VibedVerificationCodesResponse> {
  return vibedFetch<VibedVerificationCodesResponse>(
    `/cards/${encodeURIComponent(cardId)}/codes`,
  );
}

export async function freezeVibedCard(
  cardId: string,
  idempotencyKey: string,
): Promise<{ id: string; status: string }> {
  return vibedFetch<{ id: string; status: string }>(
    `/cards/${encodeURIComponent(cardId)}/freeze`,
    { method: "POST", idempotencyKey },
  );
}

export async function unfreezeVibedCard(
  cardId: string,
  idempotencyKey: string,
): Promise<{ id: string; status: string }> {
  return vibedFetch<{ id: string; status: string }>(
    `/cards/${encodeURIComponent(cardId)}/unfreeze`,
    { method: "POST", idempotencyKey },
  );
}

export async function sandboxPayVibedPayment(
  paymentId: string,
  idempotencyKey: string,
): Promise<Record<string, unknown>> {
  return vibedFetch<Record<string, unknown>>(
    `/sandbox/payments/${encodeURIComponent(paymentId)}/pay`,
    { method: "POST", idempotencyKey },
  );
}

export async function sandboxCreateVibedTransaction(
  cardId: string,
  input: {
    amount_usd: number;
    merchant: string;
    outcome: "approved" | "declined";
  },
  idempotencyKey: string,
): Promise<Record<string, unknown>> {
  return vibedFetch<Record<string, unknown>>(
    `/sandbox/cards/${encodeURIComponent(cardId)}/transactions`,
    { method: "POST", body: input, idempotencyKey },
  );
}

export function verifyVibedWebhookSignature(
  rawBody: string,
  signatureHeader: string | null,
): boolean {
  const secret = process.env.VIBED_WEBHOOK_SECRET;
  if (!secret || !signatureHeader) return false;

  const expected = crypto
    .createHmac("sha256", secret)
    .update(rawBody)
    .digest("hex");

  const expectedBuf = Buffer.from(expected, "utf8");
  const actualBuf = Buffer.from(signatureHeader.trim(), "utf8");

  if (expectedBuf.length !== actualBuf.length) return false;
  return crypto.timingSafeEqual(expectedBuf, actualBuf);
}