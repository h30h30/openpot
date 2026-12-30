export interface PricingResponse {
  is_sandbox: boolean;
  online_card: {
    card_issue_usd: number;
    topup_fee_percent: number;
    topup_fixed_fee_usd: number;
    topup_min_usd: number;
  };
  standard_card?: {
    card_issue_usd: number;
    topup_fee_percent: number;
    topup_fixed_fee_usd: number;
  };
}

export interface AuthSessionResponse {
  wallet: string | null;
  demo_pot_slugs: string[];
  is_sandbox: boolean;
}

export type PotStatus = "opening" | "active" | "frozen" | "failed" | string;

export interface PotSummary {
  id: string;
  slug: string;
  title: string;
  purpose: string;
  target_usd: number;
  status: PotStatus;
  last4: string | null;
  cached_balance_usd: number;
  is_sandbox: boolean;
  created_at: string;
}

export interface PotsListResponse {
  pots: PotSummary[];
  is_sandbox: boolean;
}

export interface PotDetail {
  id: string;
  slug: string;
  title: string;
  purpose: string;
  target_usd: number;
  status: PotStatus;
  card_type: string;
  last4: string | null;
  has_card: boolean;
  has_telegram: boolean;
  is_sandbox: boolean;
  balance_updated_at: string | null;
  created_at: string;
}

export interface ReconciliationSummary {
  total_paid_usdc: number;
  total_fees_and_issuance_usd: number;
  total_loaded_to_card_usd: number;
  total_spent_usd: number;
  current_balance_usd: number;
  progress_percent: number;
  has_unsettled_payments: boolean;
}

export type ContributionStatus =
  | "waiting"
  | "paid"
  | "processing"
  | "completed"
  | "failed"
  | "expired"
  | "underpaid"
  | string;

export interface ContributionItem {
  id: string;
  pot_id: string;
  vibed_payment_id: string;
  purpose: "card" | "topup" | string;
  contributor_name: string;
  contributor_wallet: string | null;
  amount_usd: number;
  price_usd: number;
  fee_usd: number;
  pay_amount: number;
  pay_address: string;
  checkout_url: string | null;
  solana_pay_url: string | null;
  solana_tx_sig: string | null;
  error_message: string | null;
  status: ContributionStatus;
  created_at: string;
  updated_at?: string;
  solscan_url: string | null;
}

export type CardEventType =
  | "purchase"
  | "decline"
  | "topup"
  | "refund"
  | "freeze"
  | "unfreeze"
  | "card_issued"
  | "card_failed"
  | string;

export interface CardEventItem {
  id: string;
  pot_id: string;
  vibed_event_id: string;
  event_type: CardEventType;
  merchant: string;
  amount_usd: number;
  decline_reason: string | null;
  signature_verified: boolean;
  created_at: string;
}

export interface WebhookLogItem {
  id: string;
  vibed_event_id: string;
  event_type: string;
  livemode: boolean;
  signature_valid: boolean;
  received_at: string;
}

export interface PotLedgerResponse {
  pot: PotDetail;
  is_creator: boolean;
  card_sync_warning: string | null;
  reconciliation: ReconciliationSummary;
  contributions: ContributionItem[];
  card_events: CardEventItem[];
  webhook_logs: WebhookLogItem[];
}

export interface CardSecretResponse {
  card: {
    id: string;
    status: string;
    frozen: boolean;
    last4: string | null;
    name: string | null;
    number: string | null;
    cvv: string | null;
    expiry: string | null;
    billing_address: string | null;
    details_url: string | null;
    balance_usd: number | null;
  };
  codes: Array<{
    code: string;
    kind: string;
    received_at: string;
  }>;
}

export interface PaymentInstruction {
  id: string;
  status: string;
  amount_usd: number;
  pay_amount: number;
  pay_address: string;
  checkout_url?: string | null;
  solana_pay_url?: string | null;
  fee_usd?: number;
  expires_at?: string;
}

export interface ContributeResponse {
  contribution: ContributionItem;
  payment: PaymentInstruction;
}

export interface CreatePotResponse {
  pot: PotSummary;
  contribution: ContributionItem;
  payment: PaymentInstruction;
}
