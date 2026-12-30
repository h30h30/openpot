"use client";

import React from "react";
import { formatDateTime, formatUsd, formatUsdc } from "@/components/format";
import { IconCheckCircle, IconInfo } from "@/components/Icons";
import type { ReconciliationSummary } from "@/components/types";

interface ReconciliationPanelProps {
  reconciliation: ReconciliationSummary;
  targetUsd: number;
  hasCard: boolean;
  updatedAt?: string | null;
}

export function ReconciliationPanel({
  reconciliation,
  targetUsd,
  hasCard,
  updatedAt,
}: ReconciliationPanelProps) {
  const {
    total_paid_usdc,
    total_fees_and_issuance_usd,
    total_loaded_to_card_usd,
    total_spent_usd,
    current_balance_usd,
    progress_percent,
  } = reconciliation;

  const feesShare =
    total_paid_usdc > 0
      ? Math.max(0, Math.min(100, (total_fees_and_issuance_usd / total_paid_usdc) * 100))
      : 0;
  const loadedShare = total_paid_usdc > 0 ? Math.max(0, 100 - feesShare) : 0;

  const spentShare =
    total_loaded_to_card_usd > 0
      ? Math.max(0, Math.min(100, (total_spent_usd / total_loaded_to_card_usd) * 100))
      : 0;
  const balanceShare =
    total_loaded_to_card_usd > 0 ? Math.max(0, 100 - spentShare) : 0;

  const expectedBalance = Math.max(
    0,
    Math.round((total_loaded_to_card_usd - total_spent_usd) * 100) / 100,
  );
  const delta = Math.round((current_balance_usd - expectedBalance) * 100) / 100;
  const isBalanced = !hasCard || Math.abs(delta) <= 0.02;
  const exceededTarget = total_loaded_to_card_usd > targetUsd && targetUsd > 0;

  return (
    <section
      aria-label="Financial reconciliation"
      className="sheet overflow-hidden rounded-xl"
    >
      <div className="flex flex-wrap items-center justify-between gap-3 border-b-[1.5px] border-frame bg-paper-deep px-5 py-3.5 sm:px-6">
        <div>
          <h2 className="text-lg font-extrabold tracking-[-0.02em] text-ink">
            Public reconciliation
          </h2>
          {updatedAt && (
            <p className="mt-0.5 font-mono text-[10.5px] text-ink-secondary">
              Updated {formatDateTime(updatedAt)}
            </p>
          )}
        </div>

        <span
          className={`inline-flex items-center gap-1.5 rounded-sm border-[1.5px] px-3 py-1 font-mono text-[11px] font-semibold tracking-[0.04em] uppercase sm:rotate-[-1.5deg] ${
            !hasCard
              ? "border-rule-strong bg-sheet text-ink-secondary"
              : isBalanced
                ? "border-emerald-border bg-emerald-soft text-emerald-ink"
                : "border-amber-border bg-amber-soft text-amber-ink"
          }`}
        >
          {isBalanced ? (
            <IconCheckCircle className="h-3.5 w-3.5" />
          ) : (
            <IconInfo className="h-3.5 w-3.5" />
          )}
          <span>
            {!hasCard
              ? "Awaiting virtual card"
              : isBalanced
                ? "Balanced"
                : `Issuer delta ${delta >= 0 ? "+" : ""}${formatUsd(delta)}`}
          </span>
        </span>
      </div>

      <div className="grid divide-y divide-frame lg:grid-cols-2 lg:divide-x lg:divide-y-0">
        <div className="min-w-0 p-5 sm:p-6">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="font-mono text-[10.5px] font-semibold tracking-[0.05em] text-cobalt-text uppercase">
              Part A · Deposit split
            </span>
            <span className="font-mono text-[10.5px] text-ink-muted">
              USDC = Fees + Loaded
            </span>
          </div>

          <div className="mt-3 flex flex-wrap items-baseline justify-between gap-2">
            <span className="text-xs font-medium text-ink-secondary">
              Total paid (USDC)
            </span>
            <span className="font-mono text-[26px] font-semibold tracking-tight text-ink tabular-nums">
              {formatUsdc(total_paid_usdc)}
            </span>
          </div>

          <div className="mt-3.5 flex h-3 w-full overflow-hidden rounded-sm border-[1.5px] border-frame bg-paper-deep">
            {total_paid_usdc > 0 && (
              <>
                <div
                  className="h-full bg-[#e6a93c] transition-[width] duration-200"
                  style={{ width: `${feesShare}%` }}
                  title={`Issuance & fees: ${formatUsd(total_fees_and_issuance_usd)}`}
                />
                <div
                  className="h-full bg-cobalt transition-[width] duration-200"
                  style={{ width: `${loadedShare}%` }}
                  title={`Loaded to virtual card: ${formatUsd(total_loaded_to_card_usd)}`}
                />
              </>
            )}
          </div>

          <div className="mt-4 grid grid-cols-2 gap-3 border-t border-dashed border-rule-strong pt-3.5">
            <div>
              <p className="inline-flex items-center gap-1.5 font-mono text-[10.5px] text-ink-secondary uppercase">
                <span className="h-2.5 w-2.5 rounded-xs border border-frame bg-[#e6a93c]" aria-hidden="true" />
                Issuance & fees
              </p>
              <p className="mt-1 font-mono text-[16px] font-semibold text-amber-ink tabular-nums">
                {formatUsd(total_fees_and_issuance_usd)}
              </p>
            </div>
            <div className="text-right">
              <p className="inline-flex items-center justify-end gap-1.5 font-mono text-[10.5px] text-ink-secondary uppercase">
                <span className="h-2.5 w-2.5 rounded-xs border border-frame bg-cobalt" aria-hidden="true" />
                Loaded to card
              </p>
              <p className="mt-1 font-mono text-[16px] font-semibold text-cobalt-text tabular-nums">
                {formatUsd(total_loaded_to_card_usd)}
              </p>
            </div>
          </div>
        </div>

        <div className="min-w-0 p-5 sm:p-6">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="font-mono text-[10.5px] font-semibold tracking-[0.05em] text-emerald-ink uppercase">
              Part B · Virtual card usage
            </span>
            <span className="font-mono text-[10.5px] text-ink-muted">
              Loaded = Spent + Balance
            </span>
          </div>

          <div className="mt-3 flex flex-wrap items-baseline justify-between gap-2">
            <span className="text-xs font-medium text-ink-secondary">
              Net loaded to virtual card
            </span>
            <span className="font-mono text-[26px] font-semibold tracking-tight text-ink tabular-nums">
              {formatUsd(total_loaded_to_card_usd)}
            </span>
          </div>

          <div className="mt-3.5 flex h-3 w-full overflow-hidden rounded-sm border-[1.5px] border-frame bg-paper-deep">
            {total_loaded_to_card_usd > 0 && (
              <>
                <div
                  className="h-full bg-[#c94a3a] transition-[width] duration-200"
                  style={{ width: `${spentShare}%` }}
                  title={`Spent: ${formatUsd(total_spent_usd)}`}
                />
                <div
                  className="h-full bg-[#199e66] transition-[width] duration-200"
                  style={{ width: `${balanceShare}%` }}
                  title={`Remaining balance: ${formatUsd(current_balance_usd)}`}
                />
              </>
            )}
          </div>

          <div className="mt-4 grid grid-cols-2 gap-3 border-t border-dashed border-rule-strong pt-3.5">
            <div>
              <p className="inline-flex items-center gap-1.5 font-mono text-[10.5px] text-ink-secondary uppercase">
                <span className="h-2.5 w-2.5 rounded-xs border border-frame bg-[#c94a3a]" aria-hidden="true" />
                Spent (net)
              </p>
              <p className="mt-1 font-mono text-[16px] font-semibold text-coral-ink tabular-nums">
                {formatUsd(total_spent_usd)}
              </p>
            </div>
            <div className="text-right">
              <p className="inline-flex items-center justify-end gap-1.5 font-mono text-[10.5px] text-ink-secondary uppercase">
                <span className="h-2.5 w-2.5 rounded-xs border border-frame bg-[#199e66]" aria-hidden="true" />
                Remaining balance
              </p>
              <p className="mt-1 font-mono text-[16px] font-semibold text-emerald-ink tabular-nums">
                {formatUsd(current_balance_usd)}
              </p>
            </div>
          </div>
        </div>
      </div>

      <div className="relative border-t border-dashed border-frame bg-paper px-5 py-4 sm:px-6">
        <span className="receipt-notch-left" aria-hidden="true" />
        <span className="receipt-notch-right" aria-hidden="true" />
        <div className="flex flex-wrap items-center justify-between gap-2 font-mono text-xs">
          <span className="text-ink-secondary">
            Funding target:{" "}
            <strong className="text-ink tabular-nums">
              {formatUsd(total_loaded_to_card_usd)}
            </strong>{" "}
            of {formatUsd(targetUsd)}
          </span>
          <span className="font-semibold text-cobalt-text tabular-nums">
            {exceededTarget ? "Target reached (100%+)" : `${progress_percent}% loaded`}
          </span>
        </div>
        <div className="mt-2 h-2 w-full overflow-hidden rounded-sm border border-frame bg-surface">
          <div
            className="h-full bg-cobalt transition-[width] duration-200"
            style={{ width: `${Math.min(100, progress_percent)}%` }}
          />
        </div>
        {!isBalanced && (
          <p className="mt-2.5 text-[11.5px] leading-relaxed text-amber-ink">
            Expected balance (completed loads minus net spending) is{" "}
            <strong className="font-mono">{formatUsd(expectedBalance)}</strong>.
            Differences usually reflect a pending webhook or card sync delay.
            Use Sync ledger to refresh.
          </p>
        )}
      </div>
    </section>
  );
}
