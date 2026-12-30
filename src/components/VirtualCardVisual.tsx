import React from "react";
import { formatCardNumber, formatUsd } from "@/components/format";
import { IconSnowflake } from "@/components/Icons";

interface VirtualCardVisualProps {
  title: string;
  last4?: string | null;
  status: string;
  balanceUsd?: number | null;
  isSandbox?: boolean;
  revealed?: {
    number?: string | null;
    expiry?: string | null;
    cvv?: string | null;
    name?: string | null;
  } | null;
}

export function VirtualCardVisual({
  title,
  last4,
  status,
  balanceUsd,
  isSandbox = false,
  revealed = null,
}: VirtualCardVisualProps) {
  const isFrozen = status === "frozen";
  const isOpening = status === "opening";
  const isFailed = status === "failed";

  const maskedDigits = `••••  ••••  ••••  ${last4 || "••••"}`;
  const displayedNumber = revealed?.number
    ? formatCardNumber(revealed.number)
    : maskedDigits;

  const surfaceClass = isFrozen
    ? "pot-card-frozen"
    : isOpening
      ? "pot-card-opening"
      : "pot-card-cobalt text-white";

  const subTextClass = isFrozen
    ? "text-frost-ink"
    : isOpening
      ? "text-ink-secondary"
      : "text-white/75";

  return (
    <div
      className={`relative aspect-[1.586/1] w-full overflow-hidden rounded-xl p-5 select-none sm:p-6 ${surfaceClass}`}
    >
      <div className="flex items-start justify-between gap-2">
        <div className="flex items-center gap-2">
          <div
            className={`flex h-6 w-6 items-center justify-center rounded-md border ${
              isFrozen
                ? "border-frost-border bg-surface text-frost-ink"
                : isOpening
                  ? "border-frame bg-inv-bg text-inv-text"
                  : "border-[#141413] bg-[#fffdf9] text-[#141413]"
            }`}
          >
            <svg viewBox="0 0 20 20" fill="none" className="h-4 w-4" aria-hidden="true">
              <path
                d="M4 10C4 13.3137 6.68629 16 10 16C13.3137 16 16 13.3137 16 10H4Z"
                fill="currentColor"
              />
              <circle
                cx="8"
                cy="6.6"
                r="1.7"
                fill={isOpening ? "#6c92ff" : "#1b4dff"}
              />
              <circle cx="12" cy="6.6" r="1.7" fill="currentColor" />
            </svg>
          </div>
          <div>
            <p className="text-[13px] font-bold tracking-[-0.02em] leading-none">
              OpenPot
            </p>
            <p className={`mt-0.5 font-mono text-[8.5px] tracking-[0.12em] uppercase ${subTextClass}`}>
              Shared virtual card
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1.5">
          {isSandbox && (
            <span className="rounded-sm border border-[#141413] bg-[#fcf1d6] px-1.5 py-0.5 font-mono text-[9px] font-semibold tracking-[0.06em] text-[#7a4600] uppercase">
              Sandbox
            </span>
          )}
          <span
            className={`rounded-sm border px-1.5 py-0.5 font-mono text-[9px] font-semibold tracking-[0.08em] uppercase ${
              isFrozen
                ? "border-frost-border bg-frost-soft text-frost-ink"
                : isOpening
                  ? "border-frame bg-surface text-ink"
                  : "border-[#141413] bg-[#141413] text-[#fffdf9]"
            }`}
          >
            Virtual
          </span>
        </div>
      </div>

      <div className="mt-5 flex items-center justify-between gap-2 sm:mt-6">
        <div
          className={`grid h-7 w-10 grid-cols-3 gap-px overflow-hidden rounded-sm border p-0.5 ${
            isFrozen
              ? "border-frost-border bg-frost-soft"
              : isOpening
                ? "border-frame bg-surface"
                : "border-[#141413] bg-[#f4e6b2]"
          }`}
          aria-hidden="true"
        >
          <span className="border border-black/15" />
          <span className="border border-black/15" />
          <span className="border border-black/15" />
          <span className="border border-black/15" />
          <span className="border border-black/15" />
          <span className="border border-black/15" />
        </div>

        {isFrozen ? (
          <span className="inline-flex rotate-[-2deg] items-center gap-1 rounded-sm border-[1.5px] border-frost-border bg-frost-soft px-2 py-0.5 font-mono text-[10px] font-semibold tracking-[0.08em] text-frost-ink uppercase">
            <IconSnowflake className="h-3 w-3" />
            Frozen
          </span>
        ) : isOpening ? (
          <span className="rotate-[-1.5deg] rounded-sm border border-amber-border bg-amber-soft px-2 py-0.5 font-mono text-[9.5px] font-semibold tracking-[0.06em] text-amber-ink uppercase">
            Awaiting opening load
          </span>
        ) : isFailed ? (
          <span className="rotate-[-1.5deg] rounded-sm border border-coral-border bg-coral-soft px-2 py-0.5 font-mono text-[9.5px] font-semibold tracking-[0.06em] text-coral-ink uppercase">
            Issuance failed
          </span>
        ) : typeof balanceUsd === "number" ? (
          <div className="text-right">
            <p className={`font-mono text-[8.5px] tracking-[0.12em] uppercase ${subTextClass}`}>
              Balance
            </p>
            <p className="font-mono text-[16px] font-semibold leading-tight tabular-nums">
              {formatUsd(balanceUsd)}
            </p>
          </div>
        ) : null}
      </div>

      <div className="mt-5 border-t border-current/20 pt-3.5 sm:mt-7">
        <p
          className={`font-mono font-medium tracking-[0.14em] tabular-nums ${
            revealed?.number ? "text-[13.5px] sm:text-[15px]" : "text-[13px] sm:text-[14.5px]"
          }`}
        >
          {displayedNumber}
        </p>

        <div className="mt-3 flex items-end justify-between gap-3">
          <div className="min-w-0">
            <p className={`font-mono text-[8.5px] tracking-[0.1em] uppercase ${subTextClass}`}>
              Pot
            </p>
            <p className="truncate text-[12px] font-semibold">
              {revealed?.name || title || "Untitled pot"}
            </p>
          </div>

          <div className="flex shrink-0 items-end gap-4 text-right font-mono tabular-nums">
            {revealed?.expiry && (
              <div>
                <p className={`text-[8px] tracking-[0.1em] uppercase ${subTextClass}`}>
                  Exp
                </p>
                <p className="text-[11.5px] font-semibold">{revealed.expiry}</p>
              </div>
            )}
            {revealed?.cvv && (
              <div>
                <p className={`text-[8px] tracking-[0.1em] uppercase ${subTextClass}`}>
                  CVV
                </p>
                <p className="text-[11.5px] font-semibold">{revealed.cvv}</p>
              </div>
            )}
            {!revealed?.expiry && !revealed?.cvv && (
              <div>
                <p className={`text-[8px] tracking-[0.1em] uppercase ${subTextClass}`}>
                  Network
                </p>
                <p className="text-[11px] font-semibold">Solana USDC</p>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
