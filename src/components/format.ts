import type { PricingResponse } from "@/components/types";

export function formatUsd(amount: number): string {
  const safe = Number.isFinite(amount) ? amount : 0;
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(safe);
}

export function formatUsdc(amount: number): string {
  const safe = Number.isFinite(amount) ? amount : 0;
  return `${safe.toLocaleString("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })} USDC`;
}

export function truncateAddress(value: string, head = 4, tail = 4): string {
  if (!value) return "";
  if (value.length <= head + tail + 3) return value;
  return `${value.slice(0, head)}...${value.slice(-tail)}`;
}

export function formatRelativeTime(iso: string | null | undefined): string {
  if (!iso) return "Unknown";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "Unknown";
  const diffSec = Math.round((date.getTime() - Date.now()) / 1000);
  const absSec = Math.abs(diffSec);

  if (absSec < 45) return "Just now";
  if (absSec < 3600) {
    const mins = Math.round(absSec / 60);
    return `${mins}m ago`;
  }
  if (absSec < 86400) {
    const hrs = Math.round(absSec / 3600);
    return `${hrs}h ago`;
  }
  if (absSec < 86400 * 7) {
    const days = Math.round(absSec / 86400);
    return `${days}d ago`;
  }
  return new Intl.DateTimeFormat("en-US", {
    month: "short",
    day: "numeric",
  }).format(date);
}

export function formatDateTime(iso: string | null | undefined): string {
  if (!iso) return "Pending";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "Pending";
  return new Intl.DateTimeFormat("en-US", {
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(date);
}

export function formatCardNumber(raw: string | null | undefined): string {
  if (!raw) return "";
  const digits = raw.replace(/\s+/g, "");
  return digits.replace(/(.{4})/g, "$1 ").trim();
}

export function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

export function estimateOpeningBreakdown(
  loadUsd: number,
  onlineCard: PricingResponse["online_card"],
) {
  const safeLoad = Number.isFinite(loadUsd) && loadUsd > 0 ? loadUsd : 0;
  const issuanceFee = onlineCard.card_issue_usd;
  const topupFee =
    safeLoad > 0
      ? round2(
          (safeLoad * onlineCard.topup_fee_percent) / 100 +
            onlineCard.topup_fixed_fee_usd,
        )
      : 0;
  const estimatedFees = round2(issuanceFee + topupFee);
  const estimatedTotalUsdc = round2(safeLoad + estimatedFees);

  return {
    loadUsd: round2(safeLoad),
    issuanceFee: round2(issuanceFee),
    topupFee,
    estimatedFees,
    estimatedTotalUsdc,
  };
}

export function estimateTopupBreakdown(
  loadUsd: number,
  onlineCard: PricingResponse["online_card"],
) {
  const safeLoad = Number.isFinite(loadUsd) && loadUsd > 0 ? loadUsd : 0;
  const topupFee =
    safeLoad > 0
      ? round2(
          (safeLoad * onlineCard.topup_fee_percent) / 100 +
            onlineCard.topup_fixed_fee_usd,
        )
      : 0;
  return {
    loadUsd: round2(safeLoad),
    topupFee,
    estimatedTotalUsdc: round2(safeLoad + topupFee),
  };
}

export async function copyToClipboard(text: string): Promise<boolean> {
  if (typeof navigator !== "undefined" && navigator.clipboard?.writeText) {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      // Fallback below
    }
  }
  try {
    const el = document.createElement("textarea");
    el.value = text;
    el.setAttribute("readonly", "");
    el.style.position = "absolute";
    el.style.left = "-9999px";
    document.body.appendChild(el);
    el.select();
    const ok = document.execCommand("copy");
    document.body.removeChild(el);
    return ok;
  } catch {
    return false;
  }
}
