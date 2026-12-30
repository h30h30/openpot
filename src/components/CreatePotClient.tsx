"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import React, { useEffect, useMemo, useState } from "react";
import {
  estimateOpeningBreakdown,
  formatUsd,
  formatUsdc,
  truncateAddress,
} from "@/components/format";
import {
  IconAlert,
  IconArrowLeft,
  IconArrowRight,
  IconBell,
  IconFlask,
  IconInfo,
  IconWallet,
} from "@/components/Icons";
import type { CreatePotResponse, PricingResponse } from "@/components/types";
import { VirtualCardVisual } from "@/components/VirtualCardVisual";
import { useWallet } from "@/components/WalletContext";

type FieldName = "title" | "purpose" | "targetUsd" | "initialAmountUsd" | "creatorName";

export function CreatePotClient() {
  const router = useRouter();
  const {
    wallet,
    isSandbox: authIsSandbox,
    connecting,
    connectWallet,
    refreshSession,
  } = useWallet();

  const [pricing, setPricing] = useState<PricingResponse | null>(null);
  const [pricingLoading, setPricingLoading] = useState(true);
  const [pricingError, setPricingError] = useState<string | null>(null);

  const [selectedMode, setSelectedMode] = useState<"wallet" | "demo" | null>(
    null,
  );

  const [title, setTitle] = useState("");
  const [purpose, setPurpose] = useState("");
  const [targetUsd, setTargetUsd] = useState("50");
  const [initialAmountUsd, setInitialAmountUsd] = useState("20");
  const [creatorName, setCreatorName] = useState("");
  const [telegramChatId, setTelegramChatId] = useState("");
  const [showTelegram, setShowTelegram] = useState(false);

  const [touched, setTouched] = useState<Partial<Record<FieldName, boolean>>>({});
  const [submitAttempted, setSubmitAttempted] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const isSandbox = Boolean(pricing?.is_sandbox ?? authIsSandbox);

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const res = await fetch("/api/pricing", { cache: "no-store" });
        const json = (await res.json()) as PricingResponse & { error?: string };
        if (!res.ok) {
          throw new Error(json.error || "Failed to load pricing.");
        }
        if (active) setPricing(json);
      } catch (err) {
        if (active) {
          setPricingError(
            err instanceof Error
              ? err.message
              : "Could not load live fee schedule.",
          );
        }
      } finally {
        if (active) setPricingLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  const mode: "wallet" | "demo" =
    selectedMode ?? (wallet ? "wallet" : isSandbox ? "demo" : "wallet");

  const parsedTarget = Number(targetUsd);
  const parsedInitial = Number(initialAmountUsd);
  const minLoad = pricing?.online_card?.topup_min_usd ?? 5;

  const fieldErrors = useMemo<Partial<Record<FieldName, string>>>(() => {
    const errs: Partial<Record<FieldName, string>> = {};
    const t = title.trim();
    const p = purpose.trim();
    const n = creatorName.trim();

    if (t.length < 2 || t.length > 80) {
      errs.title = "Enter a pot title between 2 and 80 characters.";
    }
    if (p.length < 2 || p.length > 240) {
      errs.purpose = "Describe the allowed purpose in 2 to 240 characters.";
    }
    if (!Number.isFinite(parsedTarget) || parsedTarget < 5 || parsedTarget > 50000) {
      errs.targetUsd = "Set a target between $5 and $50,000.";
    }
    if (
      !Number.isFinite(parsedInitial) ||
      parsedInitial < minLoad ||
      parsedInitial > 10000
    ) {
      errs.initialAmountUsd = `Set an opening load between $${minLoad} and $10,000.`;
    }
    if (n.length < 1 || n.length > 50) {
      errs.creatorName = "Enter your display name (1 to 50 characters).";
    }
    return errs;
  }, [creatorName, minLoad, parsedInitial, parsedTarget, purpose, title]);

  const showError = (field: FieldName) =>
    Boolean((touched[field] || submitAttempted) && fieldErrors[field]);

  const breakdown = useMemo(() => {
    if (!pricing?.online_card) return null;
    return estimateOpeningBreakdown(
      Number.isFinite(parsedInitial) ? parsedInitial : 0,
      pricing.online_card,
    );
  }, [parsedInitial, pricing]);

  const coveragePct = useMemo(() => {
    if (
      !Number.isFinite(parsedTarget) ||
      parsedTarget <= 0 ||
      !Number.isFinite(parsedInitial) ||
      parsedInitial <= 0
    ) {
      return 0;
    }
    return Math.min(100, Math.round((parsedInitial / parsedTarget) * 100));
  }, [parsedInitial, parsedTarget]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitAttempted(true);
    setFormError(null);

    if (Object.keys(fieldErrors).length > 0) {
      setFormError("Fix the highlighted fields before creating the pot.");
      return;
    }

    const useDemo = mode === "demo" && isSandbox;

    if (!useDemo && !wallet) {
      const connected = await connectWallet();
      if (!connected) {
        setFormError(
          isSandbox
            ? "Connect a Solana wallet to create a signed pot, or switch to Sandbox Demo mode."
            : "Connect and sign with a Solana wallet to create a pot.",
        );
        return;
      }
    }

    setSubmitting(true);
    try {
      const res = await fetch("/api/pots", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: title.trim(),
          purpose: purpose.trim(),
          target_usd: parsedTarget,
          initial_amount_usd: parsedInitial,
          creator_name: creatorName.trim(),
          telegram_chat_id: telegramChatId.trim() || null,
          is_demo: useDemo,
        }),
      });

      const json = (await res.json()) as CreatePotResponse & {
        error?: string;
        retry_after?: number;
      };

      if (!res.ok || !json.pot?.slug) {
        const retryHint = json.retry_after
          ? ` Retry in ${json.retry_after} seconds.`
          : "";
        throw new Error(
          `${json.error || "Could not create the pot."}${retryHint}`,
        );
      }

      if (useDemo) {
        await refreshSession();
      }
      router.push(`/pot/${json.pot.slug}`);
    } catch (err) {
      setFormError(
        err instanceof Error ? err.message : "Unexpected error creating pot.",
      );
    } finally {
      setSubmitting(false);
    }
  };

  const applyTemplate = (
    sampleTitle: string,
    samplePurpose: string,
    sampleTarget: string,
    sampleInitial: string,
  ) => {
    setTitle(sampleTitle);
    setPurpose(samplePurpose);
    setTargetUsd(sampleTarget);
    setInitialAmountUsd(sampleInitial);
    if (!creatorName) setCreatorName("Alex");
    setFormError(null);
  };

  return (
    <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6 sm:py-12 lg:px-8">
      <div className="mb-8 border-b-[1.5px] border-frame pb-6">
        <Link
          href="/"
          className="inline-flex min-h-8 items-center gap-1.5 font-mono text-xs font-medium text-ink-secondary transition-colors hover:text-cobalt-text"
        >
          <IconArrowLeft className="h-3.5 w-3.5" />
          <span>Back to public pots</span>
        </Link>

        <h1 className="mt-4 text-3xl font-extrabold tracking-[-0.035em] text-ink sm:text-4xl">
          Create a shared pot
        </h1>
        <p className="mt-2 max-w-xl text-[15px] leading-relaxed text-ink-secondary">
          Set the allowed purpose, funding target, and opening virtual card
          load. The estimate on the right updates live from the card tariff.
        </p>
      </div>

      <div className="grid items-start gap-8 lg:grid-cols-[1.2fr_0.8fr]">
        <form
          onSubmit={handleSubmit}
          noValidate
          className="sheet rounded-xl p-5 sm:p-7"
        >
          {isSandbox && (
            <fieldset className="mb-6">
              <legend className="mb-2 font-mono text-[10.5px] font-semibold tracking-[0.06em] text-ink-muted uppercase">
                Creation mode
              </legend>
              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                <button
                  type="button"
                  aria-pressed={mode === "demo"}
                  onClick={() => {
                    setSelectedMode("demo");
                    setFormError(null);
                  }}
                  className={`flex min-h-11 items-start gap-3 rounded-lg border-[1.5px] p-3.5 text-left transition-colors ${
                    mode === "demo"
                      ? "border-amber-border bg-amber-soft"
                      : "border-rule-strong bg-surface hover:border-frame"
                  }`}
                >
                  <span className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-md border border-amber-border bg-sheet text-amber-ink">
                    <IconFlask className="h-3.5 w-3.5" />
                  </span>
                  <span>
                    <span className="block text-[13px] font-bold text-ink">
                      Sandbox Demo
                    </span>
                    <span className="mt-0.5 block text-[11.5px] text-ink-secondary">
                      No wallet needed. Grants creator controls in this browser.
                    </span>
                  </span>
                </button>

                <button
                  type="button"
                  aria-pressed={mode === "wallet"}
                  onClick={() => {
                    setSelectedMode("wallet");
                    setFormError(null);
                  }}
                  className={`flex min-h-11 items-start gap-3 rounded-lg border-[1.5px] p-3.5 text-left transition-colors ${
                    mode === "wallet"
                      ? "border-cobalt-text bg-cobalt-soft"
                      : "border-rule-strong bg-surface hover:border-frame"
                  }`}
                >
                  <span className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-md border border-cobalt-text/60 bg-sheet text-cobalt-text">
                    <IconWallet className="h-3.5 w-3.5" />
                  </span>
                  <span>
                    <span className="block text-[13px] font-bold text-ink">
                      Solana Wallet
                    </span>
                    <span className="mt-0.5 block text-[11.5px] text-ink-secondary">
                      {wallet
                        ? `Signed in: ${truncateAddress(wallet, 4, 4)}`
                        : "Sign with Phantom or Solflare."}
                    </span>
                  </span>
                </button>
              </div>
            </fieldset>
          )}

          <div className="mb-6 flex flex-wrap items-center gap-2 border-b border-dashed border-rule pb-5">
            <span className="font-mono text-[10.5px] font-semibold text-ink-muted uppercase">
              Prefill example:
            </span>
            <button
              type="button"
              onClick={() =>
                applyTemplate(
                  "Team AI Tools Split",
                  "Shared OpenAI, Anthropic, and Cursor seats for our 4-person sprint.",
                  "100",
                  "25",
                )
              }
              className="min-h-8 rounded-sm border border-rule-strong bg-paper-deep px-2.5 py-0.5 font-mono text-[11px] font-medium text-ink transition-colors hover:border-frame"
            >
              AI tools
            </button>
            <button
              type="button"
              onClick={() =>
                applyTemplate(
                  "Community Server Pot",
                  "Monthly VPS, database hosting, and domain renewals for the group.",
                  "60",
                  "20",
                )
              }
              className="min-h-8 rounded-sm border border-rule-strong bg-paper-deep px-2.5 py-0.5 font-mono text-[11px] font-medium text-ink transition-colors hover:border-frame"
            >
              Servers
            </button>
            <button
              type="button"
              onClick={() =>
                applyTemplate(
                  "Hackathon API Credits",
                  "Shared API usage and cloud test environments for hackathon weekend.",
                  "50",
                  "15",
                )
              }
              className="min-h-8 rounded-sm border border-rule-strong bg-paper-deep px-2.5 py-0.5 font-mono text-[11px] font-medium text-ink transition-colors hover:border-frame"
            >
              API credits
            </button>
          </div>

          <div className="space-y-5">
            <div>
              <label
                htmlFor="pot-title"
                className="mb-1.5 flex items-center justify-between text-[13px] font-bold text-ink"
              >
                <span>Pot title</span>
                <span className="font-mono text-[11px] font-normal text-ink-muted">
                  {title.length}/80
                </span>
              </label>
              <input
                id="pot-title"
                type="text"
                maxLength={80}
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                onBlur={() => setTouched((t) => ({ ...t, title: true }))}
                aria-invalid={showError("title")}
                aria-describedby={showError("title") ? "pot-title-err" : undefined}
                placeholder="e.g. Claude & Vercel Split"
                className="input-paper min-h-11 w-full rounded-md px-3.5 py-2.5"
              />
              {showError("title") && (
                <p id="pot-title-err" className="mt-1.5 text-xs font-medium text-coral-ink">
                  {fieldErrors.title}
                </p>
              )}
            </div>

            <div>
              <label
                htmlFor="pot-purpose"
                className="mb-1.5 flex items-center justify-between text-[13px] font-bold text-ink"
              >
                <span>Allowed purpose</span>
                <span className="font-mono text-[11px] font-normal text-ink-muted">
                  {purpose.length}/240
                </span>
              </label>
              <textarea
                id="pot-purpose"
                rows={3}
                maxLength={240}
                value={purpose}
                onChange={(e) => setPurpose(e.target.value)}
                onBlur={() => setTouched((t) => ({ ...t, purpose: true }))}
                aria-invalid={showError("purpose")}
                aria-describedby={showError("purpose") ? "pot-purpose-err" : undefined}
                placeholder="State plainly what this shared virtual card will pay for so contributors can audit charges against it."
                className="input-paper w-full resize-none rounded-md px-3.5 py-2.5 leading-relaxed"
              />
              {showError("purpose") && (
                <p id="pot-purpose-err" className="mt-1.5 text-xs font-medium text-coral-ink">
                  {fieldErrors.purpose}
                </p>
              )}
            </div>

            <div className="grid gap-5 sm:grid-cols-2">
              <div>
                <label
                  htmlFor="pot-target"
                  className="mb-1.5 block text-[13px] font-bold text-ink"
                >
                  Target amount (USD)
                </label>
                <div className="relative">
                  <span className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 font-mono text-sm font-semibold text-ink-muted">
                    $
                  </span>
                  <input
                    id="pot-target"
                    type="number"
                    min={5}
                    max={50000}
                    step="0.01"
                    value={targetUsd}
                    onChange={(e) => setTargetUsd(e.target.value)}
                    onBlur={() => setTouched((t) => ({ ...t, targetUsd: true }))}
                    aria-invalid={showError("targetUsd")}
                    aria-describedby={showError("targetUsd") ? "pot-target-err" : undefined}
                    className="input-paper min-h-11 w-full rounded-md py-2.5 pl-7 pr-3.5 font-mono font-medium tabular-nums"
                  />
                </div>
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {[25, 50, 100, 250].map((v) => (
                    <button
                      key={v}
                      type="button"
                      onClick={() => setTargetUsd(String(v))}
                      className={`min-h-8 rounded-sm border px-2.5 py-0.5 font-mono text-[11px] font-semibold tabular-nums transition-colors ${
                        Number(targetUsd) === v
                          ? "border-frame bg-inv-bg text-inv-text"
                          : "border-rule-strong bg-surface text-ink-secondary hover:border-frame hover:text-ink"
                      }`}
                    >
                      ${v}
                    </button>
                  ))}
                </div>
                {showError("targetUsd") && (
                  <p id="pot-target-err" className="mt-1.5 text-xs font-medium text-coral-ink">
                    {fieldErrors.targetUsd}
                  </p>
                )}
              </div>

              <div>
                <label
                  htmlFor="pot-initial"
                  className="mb-1.5 block text-[13px] font-bold text-ink"
                >
                  Opening virtual card load (USD)
                </label>
                <div className="relative">
                  <span className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 font-mono text-sm font-semibold text-ink-muted">
                    $
                  </span>
                  <input
                    id="pot-initial"
                    type="number"
                    min={minLoad}
                    max={10000}
                    step="0.01"
                    value={initialAmountUsd}
                    onChange={(e) => setInitialAmountUsd(e.target.value)}
                    onBlur={() =>
                      setTouched((t) => ({ ...t, initialAmountUsd: true }))
                    }
                    aria-invalid={showError("initialAmountUsd")}
                    aria-describedby={
                      showError("initialAmountUsd") ? "pot-initial-err" : undefined
                    }
                    className="input-paper min-h-11 w-full rounded-md py-2.5 pl-7 pr-3.5 font-mono font-medium tabular-nums"
                  />
                </div>
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {[10, 20, 50, 100].map((v) => (
                    <button
                      key={v}
                      type="button"
                      onClick={() => setInitialAmountUsd(String(v))}
                      className={`min-h-8 rounded-sm border px-2.5 py-0.5 font-mono text-[11px] font-semibold tabular-nums transition-colors ${
                        Number(initialAmountUsd) === v
                          ? "border-frame bg-inv-bg text-inv-text"
                          : "border-rule-strong bg-surface text-ink-secondary hover:border-frame hover:text-ink"
                      }`}
                    >
                      ${v}
                    </button>
                  ))}
                </div>
                {showError("initialAmountUsd") && (
                  <p id="pot-initial-err" className="mt-1.5 text-xs font-medium text-coral-ink">
                    {fieldErrors.initialAmountUsd}
                  </p>
                )}
              </div>
            </div>

            <div>
              <label
                htmlFor="creator-name"
                className="mb-1.5 block text-[13px] font-bold text-ink"
              >
                Your display name
              </label>
              <input
                id="creator-name"
                type="text"
                maxLength={50}
                value={creatorName}
                onChange={(e) => setCreatorName(e.target.value)}
                onBlur={() => setTouched((t) => ({ ...t, creatorName: true }))}
                aria-invalid={showError("creatorName")}
                aria-describedby={
                  showError("creatorName") ? "creator-name-err" : undefined
                }
                placeholder="Shown on the opening contribution line"
                className="input-paper min-h-11 w-full rounded-md px-3.5 py-2.5"
              />
              {showError("creatorName") && (
                <p id="creator-name-err" className="mt-1.5 text-xs font-medium text-coral-ink">
                  {fieldErrors.creatorName}
                </p>
              )}
            </div>

            <div className="rounded-lg border border-dashed border-rule-strong bg-paper-deep/60 p-4">
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md border border-frame bg-surface text-ink">
                    <IconBell className="h-3.5 w-3.5" />
                  </span>
                  <div>
                    <p className="text-[13px] font-bold text-ink">
                      Telegram group alerts{" "}
                      <span className="font-mono text-[10.5px] font-normal text-ink-muted">
                        (optional)
                      </span>
                    </p>
                    <p className="text-[11.5px] text-ink-secondary">
                      Send deposits, charges, declines, and freezes to a chat.
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  aria-expanded={showTelegram}
                  onClick={() => setShowTelegram((v) => !v)}
                  className="min-h-8 shrink-0 font-mono text-xs font-semibold text-cobalt-text underline underline-offset-4"
                >
                  {showTelegram ? "Hide" : "Add Chat ID"}
                </button>
              </div>

              {showTelegram && (
                <div className="mt-3.5 border-t border-dashed border-rule-strong pt-3.5">
                  <label
                    htmlFor="telegram-chat-id"
                    className="mb-1.5 block font-mono text-[11px] font-medium text-ink-secondary"
                  >
                    Telegram Chat ID
                  </label>
                  <input
                    id="telegram-chat-id"
                    type="text"
                    maxLength={64}
                    value={telegramChatId}
                    onChange={(e) => setTelegramChatId(e.target.value)}
                    aria-describedby="telegram-chat-id-help"
                    placeholder="-1001234567890"
                    className="input-paper min-h-11 w-full rounded-md px-3.5 py-2 font-mono"
                  />
                  <p
                    id="telegram-chat-id-help"
                    className="mt-2 text-[11.5px] leading-relaxed text-ink-secondary"
                  >
                    Add{" "}
                    <a
                      href="https://t.me/openpot_alerts_bot"
                      target="_blank"
                      rel="noopener noreferrer"
                      className="font-mono font-semibold text-cobalt-text underline underline-offset-2 transition-colors hover:text-ink"
                    >
                      @openpot_alerts_bot
                    </a>{" "}
                    to your Telegram group first (or send it{" "}
                    <span className="font-mono text-ink">/start</span> for DMs)
                    so alerts can be delivered.
                  </p>
                </div>
              )}
            </div>
          </div>

          {formError && (
            <div
              role="alert"
              className="mt-5 flex items-start gap-2.5 rounded-md border-[1.5px] border-coral-border bg-coral-soft px-4 py-3 text-xs font-medium text-coral-ink"
            >
              <IconAlert className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{formError}</span>
            </div>
          )}

          <div className="mt-6 flex flex-col gap-3 border-t-[1.5px] border-frame pt-5 sm:flex-row sm:items-center sm:justify-between">
            <p className="font-mono text-[11px] text-ink-secondary">
              {mode === "demo" && isSandbox
                ? "Creates a sandbox test pot with simulated virtual card."
                : wallet
                  ? `Creating as ${truncateAddress(wallet, 4, 4)}.`
                  : "Prompts your Solana wallet to sign before creating."}
            </p>

            <button
              type="submit"
              disabled={submitting || connecting}
              className="btn-cobalt inline-flex min-h-11 items-center justify-center gap-2 rounded-md px-6 py-2.5 text-sm font-semibold whitespace-nowrap"
            >
              <span>
                {submitting
                  ? "Creating pot..."
                  : connecting
                    ? "Waiting for wallet..."
                    : mode === "demo" && isSandbox
                      ? "Launch Sandbox Pot"
                      : wallet
                        ? "Create Pot"
                        : "Connect & Create"}
              </span>
              {!submitting && <IconArrowRight className="h-4 w-4" />}
            </button>
          </div>
        </form>

        <aside className="space-y-6 lg:sticky lg:top-24">
          <div>
            <p className="mb-2.5 font-mono text-[10.5px] font-semibold tracking-[0.06em] text-ink-muted uppercase">
              Virtual card preview
            </p>
            <VirtualCardVisual
              title={title.trim() || "Your Shared Pot"}
              status="active"
              balanceUsd={
                Number.isFinite(parsedInitial) && parsedInitial > 0
                  ? parsedInitial
                  : 0
              }
              isSandbox={mode === "demo" || isSandbox}
            />
          </div>

          <div className="sheet overflow-hidden rounded-xl">
            <div className="flex items-center justify-between border-b-[1.5px] border-frame bg-paper-deep px-5 py-3">
              <h2 className="font-mono text-[10.5px] font-semibold tracking-[0.08em] text-ink uppercase">
                Estimated opening payment
              </h2>
              {pricing && (
                <span className="rounded-sm border border-frame bg-surface px-1.5 py-0.5 font-mono text-[9.5px] font-semibold text-ink uppercase">
                  {pricing.is_sandbox ? "Sandbox rates" : "Live rates"}
                </span>
              )}
            </div>

            <div className="p-5">
              {pricingLoading ? (
                <div className="space-y-2.5">
                  {[0, 1, 2, 3].map((i) => (
                    <div
                      key={i}
                      className="h-5 animate-pulse rounded bg-paper-deep"
                    />
                  ))}
                </div>
              ) : pricingError || !breakdown || !pricing?.online_card ? (
                <p className="text-xs font-medium text-coral-ink">
                  {pricingError || "Could not load fee estimate."}
                </p>
              ) : (
                <>
                  <dl className="space-y-2.5 font-mono text-[12.5px]">
                    <div className="flex items-center justify-between gap-2">
                      <dt className="text-ink-secondary">Opening load</dt>
                      <dd className="font-medium text-ink tabular-nums">
                        {formatUsd(breakdown.loadUsd)}
                      </dd>
                    </div>
                    <div className="flex items-center justify-between gap-2">
                      <dt className="text-ink-secondary">Card issuance</dt>
                      <dd className="font-medium text-ink tabular-nums">
                        {formatUsd(breakdown.issuanceFee)}
                      </dd>
                    </div>
                    <div className="flex items-center justify-between gap-2">
                      <dt className="text-ink-secondary">
                        Top-up fee ({pricing.online_card.topup_fee_percent}% +{" "}
                        {formatUsd(pricing.online_card.topup_fixed_fee_usd)})
                      </dt>
                      <dd className="font-medium text-amber-ink tabular-nums">
                        {formatUsd(breakdown.topupFee)}
                      </dd>
                    </div>

                    <div className="border-t border-dashed border-frame pt-3">
                      <div className="flex items-baseline justify-between gap-2">
                        <dt className="font-bold text-ink">Est. total</dt>
                        <dd className="text-xl font-semibold text-cobalt-text tabular-nums">
                          ~{formatUsdc(breakdown.estimatedTotalUsdc)}
                        </dd>
                      </div>
                    </div>
                  </dl>

                  {Number.isFinite(parsedTarget) && parsedTarget > 0 && (
                    <div className="mt-4 rounded-md border border-rule bg-paper-deep/65 p-3">
                      <div className="flex items-center justify-between font-mono text-[11px]">
                        <span className="text-ink-secondary">
                          Target coverage
                        </span>
                        <span className="font-semibold text-ink tabular-nums">
                          {coveragePct}% of {formatUsd(parsedTarget)}
                        </span>
                      </div>
                      <div className="mt-2 h-2 overflow-hidden rounded-sm border border-frame bg-surface">
                        <div
                          className="h-full bg-cobalt transition-[width] duration-200"
                          style={{ width: `${coveragePct}%` }}
                        />
                      </div>
                    </div>
                  )}

                  <div className="mt-4 flex items-start gap-2 text-[11px] leading-relaxed text-ink-secondary">
                    <IconInfo className="mt-0.5 h-3.5 w-3.5 shrink-0 text-ink-muted" />
                    <span>
                      Estimate uses live pricing. The exact USDC deposit quote
                      is issued on creation. Funds loaded onto the virtual card
                      cannot be automatically refunded if the target is not met.
                    </span>
                  </div>
                </>
              )}
            </div>
          </div>
        </aside>
      </div>
    </div>
  );
}
