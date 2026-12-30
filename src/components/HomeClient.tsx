"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  estimateOpeningBreakdown,
  estimateTopupBreakdown,
  formatRelativeTime,
  formatUsd,
  formatUsdc,
} from "@/components/format";
import {
  IconAlert,
  IconArrowRight,
  IconCard,
  IconFlask,
  IconPlus,
  IconReceipt,
  IconRefresh,
  IconSearch,
  IconShieldCheck,
} from "@/components/Icons";
import { SandboxBadge, StatusPill } from "@/components/StatusPill";
import type {
  CreatePotResponse,
  PotsListResponse,
  PotSummary,
  PricingResponse,
} from "@/components/types";
import { useWallet } from "@/components/WalletContext";

export function HomeClient() {
  const router = useRouter();
  const { isSandbox: authIsSandbox, refreshSession } = useWallet();

  const [pots, setPots] = useState<PotSummary[]>([]);
  const [potsLoading, setPotsLoading] = useState(true);
  const [potsError, setPotsError] = useState<string | null>(null);

  const [pricing, setPricing] = useState<PricingResponse | null>(null);
  const [pricingLoading, setPricingLoading] = useState(true);
  const [pricingError, setPricingError] = useState<string | null>(null);

  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [searchQuery, setSearchQuery] = useState<string>("");

  const [estimatorAmount, setEstimatorAmount] = useState<number>(20);
  const [demoLoading, setDemoLoading] = useState(false);
  const [demoError, setDemoError] = useState<string | null>(null);

  const isSandbox = Boolean(pricing?.is_sandbox ?? authIsSandbox);

  const loadData = useCallback(async () => {
    setPotsLoading(true);
    setPricingLoading(true);
    setPotsError(null);
    setPricingError(null);

    const [potsResult, pricingResult] = await Promise.allSettled([
      fetch("/api/pots", { cache: "no-store" }),
      fetch("/api/pricing", { cache: "no-store" }),
    ]);

    if (potsResult.status === "fulfilled") {
      try {
        const res = potsResult.value;
        const json = (await res.json()) as PotsListResponse & { error?: string };
        if (!res.ok) {
          throw new Error(json.error || "Failed to load public pots.");
        }
        setPots(json.pots ?? []);
      } catch (err) {
        setPotsError(
          err instanceof Error ? err.message : "Could not load public pots.",
        );
      }
    } else {
      setPotsError("Could not reach the pots service.");
    }
    setPotsLoading(false);

    if (pricingResult.status === "fulfilled") {
      try {
        const res = pricingResult.value;
        const json = (await res.json()) as PricingResponse & { error?: string };
        if (!res.ok) {
          throw new Error(json.error || "Failed to load pricing.");
        }
        setPricing(json);
      } catch (err) {
        setPricingError(
          err instanceof Error ? err.message : "Could not load live pricing.",
        );
      }
    } else {
      setPricingError("Could not reach the pricing service.");
    }
    setPricingLoading(false);
  }, []);

  useEffect(() => {
    let active = true;
    (async () => {
      const [potsResult, pricingResult] = await Promise.allSettled([
        fetch("/api/pots", { cache: "no-store" }),
        fetch("/api/pricing", { cache: "no-store" }),
      ]);

      if (!active) return;

      if (potsResult.status === "fulfilled") {
        try {
          const res = potsResult.value;
          const json = (await res.json()) as PotsListResponse & {
            error?: string;
          };
          if (!res.ok) {
            throw new Error(json.error || "Failed to load public pots.");
          }
          if (active) setPots(json.pots ?? []);
        } catch (err) {
          if (active) {
            setPotsError(
              err instanceof Error ? err.message : "Could not load public pots.",
            );
          }
        }
      } else if (active) {
        setPotsError("Could not reach the pots service.");
      }
      if (active) setPotsLoading(false);

      if (pricingResult.status === "fulfilled") {
        try {
          const res = pricingResult.value;
          const json = (await res.json()) as PricingResponse & {
            error?: string;
          };
          if (!res.ok) {
            throw new Error(json.error || "Failed to load pricing.");
          }
          if (active) setPricing(json);
        } catch (err) {
          if (active) {
            setPricingError(
              err instanceof Error
                ? err.message
                : "Could not load live pricing.",
            );
          }
        }
      } else if (active) {
        setPricingError("Could not reach the pricing service.");
      }
      if (active) setPricingLoading(false);
    })();
    return () => {
      active = false;
    };
  }, []);

  const handleLaunchDemo = async () => {
    setDemoLoading(true);
    setDemoError(null);
    try {
      const res = await fetch("/api/pots", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: "Team AI & Server Pot",
          purpose: "Shared monthly AI subscriptions and cloud server hosting.",
          target_usd: 50,
          initial_amount_usd: 20,
          creator_name: "Demo Host",
          is_demo: true,
        }),
      });
      const json = (await res.json()) as CreatePotResponse & {
        error?: string;
        retry_after?: number;
      };
      if (!res.ok || !json.pot?.slug) {
        const retryHint = json.retry_after
          ? ` Try again in ${json.retry_after}s.`
          : "";
        throw new Error(
          `${json.error || "Could not create sandbox demo pot."}${retryHint}`,
        );
      }
      await refreshSession();
      router.push(`/pot/${json.pot.slug}`);
    } catch (err) {
      setDemoError(
        err instanceof Error ? err.message : "Failed to start sandbox demo.",
      );
    } finally {
      setDemoLoading(false);
    }
  };

  const filteredPots = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return pots.filter((pot) => {
      if (statusFilter !== "all" && pot.status.toLowerCase() !== statusFilter) {
        return false;
      }
      if (!q) return true;
      return (
        pot.title.toLowerCase().includes(q) ||
        pot.purpose.toLowerCase().includes(q) ||
        pot.slug.toLowerCase().includes(q)
      );
    });
  }, [pots, statusFilter, searchQuery]);

  const openingEstimate = useMemo(() => {
    if (!pricing?.online_card) return null;
    return estimateOpeningBreakdown(estimatorAmount, pricing.online_card);
  }, [estimatorAmount, pricing]);

  const topupEstimate = useMemo(() => {
    if (!pricing?.online_card) return null;
    return estimateTopupBreakdown(estimatorAmount, pricing.online_card);
  }, [estimatorAmount, pricing]);

  return (
    <div className="mx-auto max-w-6xl px-4 pb-8 sm:px-6 lg:px-8">
      <section className="grid items-center gap-12 pt-10 pb-14 lg:grid-cols-[1.18fr_0.82fr] lg:pt-16 lg:pb-18">
        <div>
          <div className="inline-flex items-center gap-2 rounded-sm border-[1.5px] border-frame bg-sheet px-3 py-1 font-mono text-[11px] font-medium text-ink">
            <span
              className={`h-2 w-2 rounded-full ${
                isSandbox ? "bg-amber-ink" : "bg-cobalt-text"
              }`}
              aria-hidden="true"
            />
            <span>
              {isSandbox
                ? "SANDBOX ACTIVE · NO WALLET NEEDED"
                : "SOLANA USDC · SHARED VIRTUAL CARD"}
            </span>
          </div>

          <h1 className="mt-6 text-[42px] font-extrabold tracking-[-0.04em] text-ink leading-[0.99] sm:text-[54px] lg:text-[62px]">
            One virtual card for shared bills,{" "}
            <span className="text-cobalt-text">open to audit.</span>
          </h1>

          <p className="mt-6 max-w-lg text-[16px] leading-[1.6] text-ink-secondary">
            Friends, small teams, and communities pool USDC on Solana into one
            shared virtual card for recurring costs like AI subscriptions or
            servers. Anyone with the pot link can verify deposits, fees,
            charges, and declines without signing in.
          </p>

          <div className="mt-8 flex flex-col gap-3 sm:flex-row sm:items-center">
            {isSandbox ? (
              <button
                type="button"
                disabled={demoLoading}
                onClick={() => void handleLaunchDemo()}
                className="btn-cobalt inline-flex min-h-11 items-center justify-center gap-2 rounded-md px-5 py-3 text-[14.5px] font-semibold"
              >
                <IconFlask className="h-4 w-4" />
                <span>
                  {demoLoading
                    ? "Opening sandbox pot..."
                    : "Try Sandbox Demo (No Wallet)"}
                </span>
                {!demoLoading && <IconArrowRight className="h-4 w-4" />}
              </button>
            ) : (
              <Link
                href="/new"
                className="btn-cobalt inline-flex min-h-11 items-center justify-center gap-2 rounded-md px-5 py-3 text-[14.5px] font-semibold"
              >
                <IconPlus className="h-4 w-4" />
                <span>Create a pot</span>
                <IconArrowRight className="h-4 w-4" />
              </Link>
            )}

            <Link
              href={isSandbox ? "/new" : "#pots"}
              className="btn-paper inline-flex min-h-11 items-center justify-center gap-2 rounded-md px-5 py-3 text-[14.5px] font-semibold"
            >
              {isSandbox ? (
                <>
                  <IconPlus className="h-4 w-4" />
                  <span>Create custom pot</span>
                </>
              ) : (
                <>
                  <IconReceipt className="h-4 w-4" />
                  <span>Browse public pots</span>
                </>
              )}
            </Link>
          </div>

          {demoError && (
            <div
              role="alert"
              className="mt-4 flex max-w-lg items-start gap-2 rounded-md border-[1.5px] border-coral-border bg-coral-soft px-3.5 py-2.5 text-xs font-medium text-coral-ink"
            >
              <IconAlert className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{demoError}</span>
            </div>
          )}

          <dl className="mt-10 grid max-w-lg grid-cols-1 gap-4 border-t-[1.5px] border-frame pt-4 sm:grid-cols-3">
            <div>
              <dt className="font-mono text-[10px] tracking-[0.06em] text-ink-muted uppercase">
                Auditing
              </dt>
              <dd className="mt-0.5 text-[13px] font-bold text-ink">
                No login required
              </dd>
            </div>
            <div className="sm:border-l sm:border-rule sm:pl-4">
              <dt className="font-mono text-[10px] tracking-[0.06em] text-ink-muted uppercase">
                Deposits
              </dt>
              <dd className="mt-0.5 text-[13px] font-bold text-ink">
                USDC on Solana
              </dd>
            </div>
            <div className="sm:border-l sm:border-rule sm:pl-4">
              <dt className="font-mono text-[10px] tracking-[0.06em] text-ink-muted uppercase">
                Spending log
              </dt>
              <dd className="mt-0.5 text-[13px] font-bold text-ink">
                Signed webhooks
              </dd>
            </div>
          </dl>
        </div>

        {/* Pinned Tilted Cobalt Card + Perforated Receipt */}
        <div className="relative mx-auto w-full max-w-[408px] lg:ml-auto lg:mr-0">
          <div className="relative z-10 mx-auto w-[90%] rotate-[-2deg] transition-transform duration-200 hover:rotate-0">
            <div className="pot-card-cobalt rounded-xl p-4 text-white">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[12.5px] font-bold tracking-[-0.02em]">
                  OpenPot
                </span>
                <span className="rounded-sm border border-[#141413] bg-[#141413] px-1.5 py-0.5 font-mono text-[9px] font-semibold tracking-[0.06em] text-[#fffdf9] uppercase">
                  Sample card
                </span>
              </div>
              <p className="mt-5 font-mono text-[13.5px] tracking-[0.14em] tabular-nums">
                •••• •••• •••• XXXX
              </p>
              <div className="mt-3 flex items-center justify-between border-t border-white/25 pt-2 font-mono text-[9.5px] text-white/90">
                <span>One shared virtual card</span>
                <span>Solana USDC</span>
              </div>
            </div>
          </div>

          <div className="sheet relative -mt-8 rounded-xl pt-12">
            <div className="px-5 pb-4">
              <div className="flex items-center justify-between gap-2 border-b border-dashed border-rule-strong pb-2.5">
                <span className="text-[12px] font-bold text-ink">
                  How every pot reconciles
                </span>
                <span className="rotate-[1.5deg] rounded-sm border border-emerald-border bg-emerald-soft px-1.5 py-0.5 font-mono text-[9.5px] font-semibold text-emerald-ink">
                  Format example
                </span>
              </div>

              <dl className="mt-3.5 space-y-2.5 font-mono text-[11.5px]">
                <div className="flex items-center justify-between gap-2">
                  <dt className="text-ink-secondary">Total paid (USDC)</dt>
                  <dd className="font-semibold text-ink">Deposits in</dd>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <dt className="text-ink-secondary">Issuance + top-up fees</dt>
                  <dd className="text-amber-ink">Subtracted first</dd>
                </div>
                <div className="flex items-center justify-between gap-2 border-b border-dashed border-rule pb-2.5">
                  <dt className="font-semibold text-ink">
                    Loaded to virtual card
                  </dt>
                  <dd className="font-semibold text-cobalt-text">
                    Net usable funds
                  </dd>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <dt className="text-ink-secondary">Spent (net of refunds)</dt>
                  <dd className="text-coral-ink">Charges logged</dd>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <dt className="font-semibold text-ink">Remaining balance</dt>
                  <dd className="font-semibold text-emerald-ink">
                    Live card balance
                  </dd>
                </div>
              </dl>
            </div>

            <div className="relative border-t border-dashed border-frame px-5 py-3">
              <span className="receipt-notch-left" aria-hidden="true" />
              <span className="receipt-notch-right" aria-hidden="true" />
              <div className="flex items-center justify-between font-mono text-[10.5px] text-ink-secondary">
                <span className="inline-flex items-center gap-1.5 font-medium text-cobalt-text">
                  <IconShieldCheck className="h-3.5 w-3.5" />
                  HMAC webhook proof
                </span>
                <span>Public URL</span>
              </div>
            </div>
          </div>
        </div>
      </section>

      <section id="pricing" className="scroll-mt-24 border-t-[1.5px] border-frame pt-12 pb-4">
        <div className="grid gap-8 lg:grid-cols-[0.68fr_1.32fr] lg:items-start">
          <div>
            <h2 className="text-3xl font-extrabold tracking-[-0.03em] text-ink">
              Live virtual card pricing
            </h2>
            <p className="mt-2.5 text-[14.5px] leading-relaxed text-ink-secondary">
              Rates load directly from the Vibed Cards API for online virtual
              cards, so contributors see every fee before paying.
            </p>

            {pricing && (
              <div className="mt-4 inline-flex items-center gap-2 rounded-sm border border-rule-strong bg-sheet px-2.5 py-1 font-mono text-[11px] text-ink-secondary">
                <span
                  className={`h-2 w-2 rounded-full ${
                    pricing.is_sandbox ? "bg-amber-ink" : "bg-emerald-ink"
                  }`}
                  aria-hidden="true"
                />
                <span>
                  {pricing.is_sandbox
                    ? "Showing sandbox rate schedule"
                    : "Showing live rate schedule"}
                </span>
              </div>
            )}
          </div>

          <div className="sheet overflow-hidden rounded-xl">
            {pricingLoading ? (
              <div className="space-y-3 p-6">
                {[0, 1, 2, 3].map((idx) => (
                  <div
                    key={idx}
                    className="h-8 animate-pulse rounded bg-paper-deep"
                  />
                ))}
              </div>
            ) : pricingError || !pricing?.online_card ? (
              <div
                role="alert"
                className="flex flex-wrap items-center justify-between gap-3 bg-coral-soft p-5 text-xs font-medium text-coral-ink"
              >
                <span className="inline-flex items-center gap-2">
                  <IconAlert className="h-4 w-4 shrink-0" />
                  {pricingError || "Pricing is currently unavailable."}
                </span>
                <button
                  type="button"
                  onClick={() => void loadData()}
                  className="btn-paper inline-flex min-h-9 items-center gap-1.5 rounded-md px-3 py-1 text-xs font-semibold"
                >
                  <IconRefresh className="h-3 w-3" />
                  Retry
                </button>
              </div>
            ) : (
              <>
                <div className="grid grid-cols-2 divide-x divide-y divide-rule sm:grid-cols-4 sm:divide-y-0">
                  <div className="p-4 sm:p-5">
                    <p className="font-mono text-[10px] tracking-[0.06em] text-ink-muted uppercase">
                      Card issuance
                    </p>
                    <p className="mt-1.5 font-mono text-2xl font-semibold text-ink tabular-nums">
                      {formatUsd(pricing.online_card.card_issue_usd)}
                    </p>
                    <p className="mt-0.5 text-[11px] text-ink-muted">One-time</p>
                  </div>
                  <div className="p-4 sm:p-5">
                    <p className="font-mono text-[10px] tracking-[0.06em] text-ink-muted uppercase">
                      Top-up rate
                    </p>
                    <p className="mt-1.5 font-mono text-2xl font-semibold text-ink tabular-nums">
                      {pricing.online_card.topup_fee_percent.toFixed(1)}%
                    </p>
                    <p className="mt-0.5 text-[11px] text-ink-muted">On load</p>
                  </div>
                  <div className="p-4 sm:p-5">
                    <p className="font-mono text-[10px] tracking-[0.06em] text-ink-muted uppercase">
                      Fixed top-up
                    </p>
                    <p className="mt-1.5 font-mono text-2xl font-semibold text-ink tabular-nums">
                      {formatUsd(pricing.online_card.topup_fixed_fee_usd)}
                    </p>
                    <p className="mt-0.5 text-[11px] text-ink-muted">
                      Per deposit
                    </p>
                  </div>
                  <div className="p-4 sm:p-5">
                    <p className="font-mono text-[10px] tracking-[0.06em] text-ink-muted uppercase">
                      Minimum load
                    </p>
                    <p className="mt-1.5 font-mono text-2xl font-semibold text-cobalt-text tabular-nums">
                      {formatUsd(pricing.online_card.topup_min_usd)}
                    </p>
                    <p className="mt-0.5 text-[11px] text-ink-muted">
                      Per payment
                    </p>
                  </div>
                </div>

                {openingEstimate && topupEstimate && (
                  <div className="flex flex-col gap-3 border-t-[1.5px] border-frame bg-paper-deep px-4 py-3.5 sm:flex-row sm:flex-nowrap sm:items-center sm:justify-between sm:px-5">
                    <div className="flex flex-wrap items-center gap-1.5 sm:flex-nowrap">
                      <span className="mr-1 whitespace-nowrap font-mono text-[10.5px] font-semibold tracking-[0.04em] text-ink-secondary uppercase">
                        Estimate load:
                      </span>
                      {[10, 20, 50, 100].map((preset) => (
                        <button
                          key={preset}
                          type="button"
                          aria-pressed={estimatorAmount === preset}
                          onClick={() => setEstimatorAmount(preset)}
                          className={`min-h-8 shrink-0 rounded-sm border px-2.5 py-0.5 font-mono text-xs font-semibold tabular-nums transition-colors ${
                            estimatorAmount === preset
                              ? "border-frame bg-inv-bg text-inv-text"
                              : "border-rule-strong bg-surface text-ink-secondary hover:border-frame hover:text-ink"
                          }`}
                        >
                          ${preset}
                        </button>
                      ))}
                    </div>

                    <div className="flex flex-wrap items-center gap-x-5 gap-y-1 font-mono text-[12px] tabular-nums sm:flex-nowrap">
                      <span className="whitespace-nowrap text-ink-secondary">
                        New pot:{" "}
                        <strong className="text-ink">
                          ~{formatUsdc(openingEstimate.estimatedTotalUsdc)}
                        </strong>
                      </span>
                      <span className="whitespace-nowrap text-ink-secondary">
                        Top-up:{" "}
                        <strong className="text-cobalt-text">
                          ~{formatUsdc(topupEstimate.estimatedTotalUsdc)}
                        </strong>
                      </span>
                    </div>
                  </div>
                )}
              </>
            )}
          </div>
        </div>
      </section>

      <section id="pots" className="scroll-mt-24 pt-16">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <h2 className="text-3xl font-extrabold tracking-[-0.03em] text-ink">
              Recent public pots
            </h2>
            <p className="mt-1.5 text-[14.5px] text-ink-secondary">
              Open any pot to inspect its full contribution history and virtual
              card spending ledger.
            </p>
          </div>

          <div className="flex items-center">
            <button
              type="button"
              onClick={() => void loadData()}
              className="btn-paper inline-flex min-h-9 items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold"
            >
              <IconRefresh
                className={`h-3.5 w-3.5 ${potsLoading ? "animate-spin" : ""}`}
              />
              <span>Refresh list</span>
            </button>
          </div>
        </div>

        {pots.length > 0 && (
          <div className="mt-6 flex flex-col gap-3 border-b-[1.5px] border-frame pb-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex flex-wrap items-center gap-1.5">
              {[
                { id: "all", label: "All" },
                { id: "active", label: "Active" },
                { id: "opening", label: "Opening" },
                { id: "frozen", label: "Frozen" },
              ].map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  aria-pressed={statusFilter === tab.id}
                  onClick={() => setStatusFilter(tab.id)}
                  className={`min-h-8 rounded-sm border px-3 py-1 font-mono text-[11px] font-semibold tracking-[0.04em] uppercase transition-colors ${
                    statusFilter === tab.id
                      ? "border-frame bg-inv-bg text-inv-text"
                      : "border-rule-strong bg-sheet text-ink-secondary hover:border-frame hover:text-ink"
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            <div className="relative w-full sm:w-64">
              <label htmlFor="pot-search" className="sr-only">
                Search public pots
              </label>
              <IconSearch className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-ink-muted" />
              <input
                id="pot-search"
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Filter by title or purpose"
                className="input-paper min-h-10 w-full rounded-md py-1.5 pl-9 pr-3 sm:min-h-9"
              />
            </div>
          </div>
        )}

        {potsLoading ? (
          <div className="mt-6 grid gap-5 md:grid-cols-2 lg:grid-cols-3">
            {[0, 1, 2].map((idx) => (
              <div
                key={idx}
                className="h-52 animate-pulse rounded-xl border-[1.5px] border-rule bg-sheet"
              />
            ))}
          </div>
        ) : potsError ? (
          <div
            role="alert"
            className="mt-6 flex flex-wrap items-center justify-between gap-3 rounded-xl border-[1.5px] border-coral-border bg-coral-soft p-5 text-sm font-medium text-coral-ink"
          >
            <span className="inline-flex items-center gap-2">
              <IconAlert className="h-4 w-4 shrink-0" />
              {potsError}
            </span>
            <button
              type="button"
              onClick={() => void loadData()}
              className="btn-paper min-h-9 rounded-md px-3.5 py-1.5 text-xs font-semibold"
            >
              Try again
            </button>
          </div>
        ) : pots.length === 0 ? (
          <div className="sheet mt-6 flex flex-col items-center justify-center rounded-xl px-6 py-16 text-center">
            <div className="mb-4 flex h-12 w-12 items-center justify-center rounded-lg border-[1.5px] border-frame bg-cobalt-soft text-cobalt-text">
              <IconCard className="h-5 w-5" />
            </div>
            <h3 className="text-xl font-bold text-ink">No public pots yet</h3>
            <p className="mt-1.5 max-w-sm text-sm text-ink-secondary">
              Create the first shared virtual card pot, or open a sandbox demo
              to walk through funding and reconciliation.
            </p>
            <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
              {isSandbox && (
                <button
                  type="button"
                  disabled={demoLoading}
                  onClick={() => void handleLaunchDemo()}
                  className="btn-cobalt inline-flex min-h-11 items-center gap-2 rounded-md px-5 py-2.5 text-sm font-semibold"
                >
                  <IconFlask className="h-4 w-4" />
                  <span>{demoLoading ? "Creating..." : "Try Sandbox Demo"}</span>
                </button>
              )}
              <Link
                href="/new"
                className="btn-paper inline-flex min-h-11 items-center gap-2 rounded-md px-5 py-2.5 text-sm font-semibold"
              >
                <IconPlus className="h-4 w-4" />
                <span>Create a pot</span>
              </Link>
            </div>
          </div>
        ) : filteredPots.length === 0 ? (
          <div className="sheet-flat mt-6 rounded-xl px-6 py-12 text-center">
            <p className="text-sm font-medium text-ink-secondary">
              No pots match your current filter.
            </p>
            <button
              type="button"
              onClick={() => {
                setStatusFilter("all");
                setSearchQuery("");
              }}
              className="mt-2.5 font-mono text-xs font-semibold text-cobalt-text underline underline-offset-4"
            >
              Reset filters
            </button>
          </div>
        ) : (
          <div className="mt-6 grid gap-5 md:grid-cols-2 lg:grid-cols-3">
            {filteredPots.map((pot) => {
              const target = Number(pot.target_usd || 0);
              const balance = Number(pot.cached_balance_usd || 0);
              const ratio =
                target > 0 ? Math.min(100, Math.round((balance / target) * 100)) : 0;

              return (
                <Link
                  key={pot.id}
                  href={`/pot/${pot.slug}`}
                  className="sheet-interactive group flex min-w-0 flex-col justify-between rounded-xl p-5"
                >
                  <div className="min-w-0">
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <StatusPill status={pot.status} />
                        {pot.is_sandbox && <SandboxBadge />}
                      </div>
                      <span className="shrink-0 font-mono text-[10.5px] text-ink-muted">
                        {formatRelativeTime(pot.created_at)}
                      </span>
                    </div>

                    <h3 className="mt-4 truncate text-[18px] font-bold tracking-[-0.02em] text-ink group-hover:text-cobalt-text">
                      {pot.title}
                    </h3>
                    <p className="mt-1.5 line-clamp-2 text-[13px] leading-relaxed text-ink-secondary">
                      {pot.purpose}
                    </p>
                  </div>

                  <div className="mt-6 border-t border-dashed border-rule-strong pt-4">
                    <div className="flex items-end justify-between gap-3">
                      <div className="min-w-0">
                        <p className="font-mono text-[9.5px] tracking-[0.06em] text-ink-muted uppercase">
                          Balance / Target
                        </p>
                        <p className="mt-0.5 font-mono text-[14px] font-semibold text-ink tabular-nums">
                          {formatUsd(balance)}{" "}
                          <span className="font-normal text-ink-muted">
                            / {formatUsd(target)}
                          </span>
                        </p>
                      </div>

                      <div className="shrink-0 text-right">
                        <p className="font-mono text-[9.5px] tracking-[0.06em] text-ink-muted uppercase">
                          Virtual card
                        </p>
                        <p className="mt-0.5 font-mono text-[12px] font-medium text-cobalt-text tabular-nums">
                          {pot.last4 ? `•••• ${pot.last4}` : "Pending"}
                        </p>
                      </div>
                    </div>

                    <div className="mt-3 h-2 w-full overflow-hidden rounded-sm border border-frame bg-paper-deep">
                      <div
                        className="h-full bg-cobalt transition-[width] duration-200"
                        style={{ width: `${ratio}%` }}
                      />
                    </div>
                  </div>
                </Link>
              );
            })}
          </div>
        )}
      </section>

      <section
        id="how-it-works"
        className="scroll-mt-24 mt-18 border-t-[1.5px] border-frame pt-12 pb-6"
      >
        <h2 className="text-3xl font-extrabold tracking-[-0.03em] text-ink">
          How a pot reconciles
        </h2>

        <ol className="mt-8 grid divide-y divide-rule-strong border-y-[1.5px] border-frame md:grid-cols-3 md:divide-x md:divide-y-0">
          {[
            {
              num: "STEP 1",
              title: "Open the pot in USDC",
              body: "Set the allowed purpose and target amount. The opening deposit issues one online virtual card and locks in the itemized fee.",
            },
            {
              num: "STEP 2",
              title: "Share the public link",
              body: "Members send $5 or more in USDC on Solana straight to the payment address without registering an account.",
            },
            {
              num: "STEP 3",
              title: "Inspect every charge",
              body: "Purchases, declines with reasons, refunds, top-ups, and freezes appear in one open ledger tagged by webhook signature or API sync.",
            },
          ].map((item) => (
            <li key={item.num} className="py-6 md:px-6 md:first:pl-0 md:last:pr-0">
              <span className="inline-block rounded-sm bg-inv-bg px-2 py-0.5 font-mono text-[10px] font-semibold tracking-[0.06em] text-inv-text">
                {item.num}
              </span>
              <h3 className="mt-4 text-xl font-bold tracking-[-0.02em] text-ink">
                {item.title}
              </h3>
              <p className="mt-2 text-[14px] leading-relaxed text-ink-secondary">
                {item.body}
              </p>
            </li>
          ))}
        </ol>
      </section>
    </div>
  );
}
