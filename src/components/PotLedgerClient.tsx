"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  copyToClipboard,
  formatCardNumber,
  formatDateTime,
  formatRelativeTime,
  formatUsd,
  formatUsdc,
  truncateAddress,
} from "@/components/format";
import {
  IconAlert,
  IconArrowDownLeft,
  IconArrowLeft,
  IconArrowUpRight,
  IconBan,
  IconBell,
  IconCard,
  IconCheck,
  IconCheckCircle,
  IconCode,
  IconCopy,
  IconExternal,
  IconEye,
  IconEyeOff,
  IconFlask,
  IconInfo,
  IconKey,
  IconLock,
  IconRefresh,
  IconShare,
  IconShieldCheck,
  IconSnowflake,
  IconUnlock,
  IconX,
} from "@/components/Icons";
import { ReconciliationPanel } from "@/components/ReconciliationPanel";
import {
  SandboxBadge,
  StatusPill,
  VerificationBadge,
} from "@/components/StatusPill";
import type {
  CardEventItem,
  CardSecretResponse,
  ContributeResponse,
  ContributionItem,
  PaymentInstruction,
  PotLedgerResponse,
} from "@/components/types";
import { VirtualCardVisual } from "@/components/VirtualCardVisual";
import { useWallet } from "@/components/WalletContext";

type LedgerTab = "activity" | "contributions" | "webhooks";
type EventFilter = "all" | "purchase" | "decline" | "topup" | "refund" | "freeze";

function EventIcon({ type }: { type: string }) {
  const t = type.toLowerCase();
  if (t === "purchase") {
    return (
      <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md border border-coral-border bg-coral-soft text-coral-ink">
        <IconArrowUpRight className="h-4 w-4" />
      </span>
    );
  }
  if (t === "decline" || t === "card_failed") {
    return (
      <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md border border-coral-border bg-coral-soft text-coral-ink">
        <IconBan className="h-4 w-4" />
      </span>
    );
  }
  if (t === "topup" || t === "refund") {
    return (
      <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md border border-emerald-border bg-emerald-soft text-emerald-ink">
        <IconArrowDownLeft className="h-4 w-4" />
      </span>
    );
  }
  if (t === "freeze") {
    return (
      <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md border border-frost-border bg-frost-soft text-frost-ink">
        <IconSnowflake className="h-4 w-4" />
      </span>
    );
  }
  if (t === "unfreeze" || t === "card_issued") {
    return (
      <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md border border-cobalt-text/60 bg-cobalt-soft text-cobalt-text">
        <IconCard className="h-4 w-4" />
      </span>
    );
  }
  return (
    <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md border border-rule-strong bg-paper-deep text-ink-secondary">
      <IconInfo className="h-4 w-4" />
    </span>
  );
}

function formatEventAmount(event: CardEventItem): {
  text: string;
  className: string;
} {
  const t = event.event_type.toLowerCase();
  if (t === "purchase") {
    return { text: `-${formatUsd(event.amount_usd)}`, className: "text-ink" };
  }
  if (t === "topup" || t === "refund") {
    return { text: `+${formatUsd(event.amount_usd)}`, className: "text-emerald-ink" };
  }
  if (t === "decline") {
    return { text: formatUsd(event.amount_usd), className: "text-coral-ink line-through" };
  }
  if (event.amount_usd > 0) {
    return { text: formatUsd(event.amount_usd), className: "text-ink-secondary" };
  }
  return { text: "Status", className: "text-ink-muted text-[10.5px]" };
}

export function PotLedgerClient() {
  const params = useParams<{ slug: string }>();
  const slug = params?.slug ?? "";
  const { wallet } = useWallet();

  const [data, setData] = useState<PotLedgerResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [syncing, setSyncing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [lastSyncedAt, setLastSyncedAt] = useState<string | null>(null);

  const [viewMode, setViewMode] = useState<"creator" | "public">("creator");
  const [activeTab, setActiveTab] = useState<LedgerTab>("activity");
  const [eventFilter, setEventFilter] = useState<EventFilter>("all");

  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const [cardSecret, setCardSecret] = useState<CardSecretResponse | null>(null);
  const [secretLoading, setSecretLoading] = useState(false);
  const [secretError, setSecretError] = useState<string | null>(null);

  const [freezeConfirm, setFreezeConfirm] = useState(false);
  const [freezeConfirmText, setFreezeConfirmText] = useState("");
  const [freezeBusy, setFreezeBusy] = useState(false);
  const [freezeError, setFreezeError] = useState<string | null>(null);
  const freezeDialogRef = useRef<HTMLDialogElement>(null);
  const freezeTriggerRef = useRef<HTMLElement | null>(null);
  const freezeInputRef = useRef<HTMLInputElement>(null);

  const isFreezeConfirmed =
    freezeConfirmText.trim().toUpperCase() === "FREEZE";

  useEffect(() => {
    const dialog = freezeDialogRef.current;
    if (!dialog) return;
    if (freezeConfirm) {
      freezeTriggerRef.current = document.activeElement as HTMLElement | null;
      if (!dialog.open) {
        dialog.showModal();
      }
      freezeInputRef.current?.focus();
    } else if (dialog.open) {
      dialog.close();
      freezeTriggerRef.current?.focus();
    }
  }, [freezeConfirm]);

  const [contribName, setContribName] = useState("");
  const [contribWalletOverride, setContribWalletOverride] = useState<
    string | null
  >(null);
  const contribWallet = contribWalletOverride ?? wallet ?? "";
  const [contribAmount, setContribAmount] = useState("10");
  const [contribSubmitting, setContribSubmitting] = useState(false);
  const [contribError, setContribError] = useState<string | null>(null);
  const [activePayment, setActivePayment] = useState<PaymentInstruction | null>(null);

  const [simBusyKey, setSimBusyKey] = useState<string | null>(null);
  const [simMerchant, setSimMerchant] = useState("OpenAI API");
  const [simAmount, setSimAmount] = useState("6.50");
  const [simOutcome, setSimOutcome] = useState<"approved" | "declined">("approved");
  const [simNotice, setSimNotice] = useState<{
    tone: "emerald" | "coral";
    text: string;
  } | null>(null);

  const copyWithFeedback = useCallback(async (key: string, value: string) => {
    const ok = await copyToClipboard(value);
    if (ok) {
      setCopiedKey(key);
      setTimeout(() => {
        setCopiedKey((prev) => (prev === key ? null : prev));
      }, 1800);
    }
  }, []);

  const fetchPot = useCallback(
    async (forceSync = false, silent = false) => {
      if (!slug) return;
      if (forceSync) {
        setSyncing(true);
      } else if (!silent) {
        setLoading(true);
      }
      setError(null);
      try {
        const qs = forceSync ? "?sync=1" : "";
        const res = await fetch(`/api/pots/${encodeURIComponent(slug)}${qs}`, {
          cache: "no-store",
        });
        const json = (await res.json()) as PotLedgerResponse & {
          error?: string;
        };
        if (!res.ok) {
          throw new Error(json.error || "Could not load this pot.");
        }
        setData(json);
        setLastSyncedAt(new Date().toISOString());
      } catch (err) {
        setError(
          err instanceof Error ? err.message : "Failed to load pot ledger.",
        );
      } finally {
        setLoading(false);
        setSyncing(false);
      }
    },
    [slug],
  );

  useEffect(() => {
    if (!slug) return;
    let active = true;
    (async () => {
      try {
        const res = await fetch(`/api/pots/${encodeURIComponent(slug)}`, {
          cache: "no-store",
        });
        const json = (await res.json()) as PotLedgerResponse & {
          error?: string;
        };
        if (!res.ok) {
          throw new Error(json.error || "Could not load this pot.");
        }
        if (active) {
          setData(json);
          setLastSyncedAt(new Date().toISOString());
        }
      } catch (err) {
        if (active) {
          setError(
            err instanceof Error ? err.message : "Failed to load pot ledger.",
          );
        }
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [slug]);

  const showCreatorControls = Boolean(data?.is_creator && viewMode === "creator");
  const showSandboxControls = Boolean(
    data?.pot.is_sandbox && data?.is_creator && viewMode === "creator",
  );

  const waitingContributions = useMemo(() => {
    return (data?.contributions ?? []).filter((c) => c.status === "waiting");
  }, [data?.contributions]);

  const openingContribution = useMemo(() => {
    return (data?.contributions ?? []).find(
      (c) => c.purpose === "card" && c.status === "waiting",
    );
  }, [data?.contributions]);

  const filteredEvents = useMemo(() => {
    const events = data?.card_events ?? [];
    if (eventFilter === "all") return events;
    if (eventFilter === "freeze") {
      return events.filter((e) =>
        ["freeze", "unfreeze", "card_issued", "card_failed"].includes(
          e.event_type.toLowerCase(),
        ),
      );
    }
    return events.filter((e) => e.event_type.toLowerCase() === eventFilter);
  }, [data?.card_events, eventFilter]);

  const verifiedWebhookCount = useMemo(() => {
    return (data?.webhook_logs ?? []).filter((w) => w.signature_valid).length;
  }, [data?.webhook_logs]);

  const handleRevealCard = async () => {
    if (cardSecret) {
      setCardSecret(null);
      setSecretError(null);
      return;
    }
    setSecretLoading(true);
    setSecretError(null);
    try {
      const res = await fetch(
        `/api/pots/${encodeURIComponent(slug)}/card-secret`,
        { cache: "no-store" },
      );
      const json = (await res.json()) as CardSecretResponse & {
        error?: string;
        retry_after?: number;
      };
      if (!res.ok) {
        const retryNote = json.retry_after
          ? ` Retry in ${json.retry_after}s.`
          : "";
        throw new Error(
          `${json.error || "Could not load virtual card details."}${retryNote}`,
        );
      }
      setCardSecret(json);
    } catch (err) {
      setSecretError(
        err instanceof Error ? err.message : "Failed to reveal virtual card.",
      );
    } finally {
      setSecretLoading(false);
    }
  };

  const handleRefreshCodes = async () => {
    setSecretLoading(true);
    setSecretError(null);
    try {
      const res = await fetch(
        `/api/pots/${encodeURIComponent(slug)}/card-secret`,
        { cache: "no-store" },
      );
      const json = (await res.json()) as CardSecretResponse & { error?: string };
      if (!res.ok) {
        throw new Error(json.error || "Could not refresh verification codes.");
      }
      setCardSecret(json);
    } catch (err) {
      setSecretError(
        err instanceof Error ? err.message : "Failed to refresh codes.",
      );
    } finally {
      setSecretLoading(false);
    }
  };

  const closeFreezeModal = useCallback(() => {
    if (freezeBusy) return;
    setFreezeConfirm(false);
    setFreezeConfirmText("");
    setFreezeError(null);
  }, [freezeBusy]);

  const handleFreezeToggle = async (action: "freeze" | "unfreeze") => {
    if (action === "freeze" && !isFreezeConfirmed) {
      setFreezeError('Type "FREEZE" to confirm freezing this virtual card.');
      return;
    }
    setFreezeBusy(true);
    setFreezeError(null);
    try {
      const payload =
        action === "freeze"
          ? { action: "freeze", confirm_text: "FREEZE" }
          : { action: "unfreeze" };
      const res = await fetch(`/api/pots/${encodeURIComponent(slug)}/freeze`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const json = (await res.json()) as {
        ok?: boolean;
        status?: string;
        error?: string;
      };
      if (!res.ok) {
        throw new Error(json.error || `Failed to ${action} virtual card.`);
      }
      setFreezeConfirm(false);
      setFreezeConfirmText("");
      await fetchPot(false, true);
    } catch (err) {
      setFreezeError(
        err instanceof Error ? err.message : "Status update failed.",
      );
    } finally {
      setFreezeBusy(false);
    }
  };

  const handleContribute = async (e: React.FormEvent) => {
    e.preventDefault();
    setContribError(null);
    const amount = Number(contribAmount);
    if (!contribName.trim()) {
      setContribError("Enter your display name.");
      return;
    }
    if (!Number.isFinite(amount) || amount < 5 || amount > 10000) {
      setContribError("Enter an amount between $5 and $10,000.");
      return;
    }

    setContribSubmitting(true);
    try {
      const res = await fetch(
        `/api/pots/${encodeURIComponent(slug)}/contribute`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            contributor_name: contribName.trim(),
            contributor_wallet: contribWallet.trim() || null,
            amount_usd: amount,
          }),
        },
      );
      const json = (await res.json()) as ContributeResponse & {
        error?: string;
        retry_after?: number;
      };
      if (!res.ok || !json.payment) {
        const retryNote = json.retry_after
          ? ` Retry in ${json.retry_after}s.`
          : "";
        throw new Error(
          `${json.error || "Could not create contribution payment."}${retryNote}`,
        );
      }
      setActivePayment(json.payment);
      setContribName("");
      await fetchPot(false, true);
    } catch (err) {
      setContribError(
        err instanceof Error ? err.message : "Failed to submit contribution.",
      );
    } finally {
      setContribSubmitting(false);
    }
  };

  const handleSimulatePay = async (paymentId: string) => {
    setSimBusyKey(`pay_${paymentId}`);
    setSimNotice(null);
    try {
      const res = await fetch("/api/demo/simulate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          slug,
          action: "pay",
          payment_id: paymentId,
        }),
      });
      const json = (await res.json()) as { error?: string };
      if (!res.ok) {
        throw new Error(json.error || "Payment simulation failed.");
      }
      if (activePayment?.id === paymentId) {
        setActivePayment(null);
      }
      setSimNotice({
        tone: "emerald",
        text: "Sandbox payment completed and ledger refreshed.",
      });
      await fetchPot(true, true);
    } catch (err) {
      setSimNotice({
        tone: "coral",
        text: err instanceof Error ? err.message : "Payment simulation failed.",
      });
    } finally {
      setSimBusyKey(null);
    }
  };

  const handleSimulateTransaction = async (
    merchant: string,
    amountUsd: number,
    outcome: "approved" | "declined",
    busyKey: string,
  ) => {
    if (!merchant.trim() || merchant.trim().length < 2) {
      setSimNotice({
        tone: "coral",
        text: "Enter a merchant name (at least 2 characters).",
      });
      return;
    }
    if (!Number.isFinite(amountUsd) || amountUsd < 0.5 || amountUsd > 5000) {
      setSimNotice({
        tone: "coral",
        text: "Simulated charge must be between $0.50 and $5,000.",
      });
      return;
    }

    setSimBusyKey(busyKey);
    setSimNotice(null);
    try {
      const res = await fetch("/api/demo/simulate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          slug,
          action: "transaction",
          merchant: merchant.trim(),
          amount_usd: amountUsd,
          outcome,
        }),
      });
      const json = (await res.json()) as { error?: string };
      if (!res.ok) {
        throw new Error(json.error || "Transaction simulation failed.");
      }
      setSimNotice({
        tone: "emerald",
        text: `Simulated ${outcome} charge of ${formatUsd(amountUsd)} at ${merchant.trim()}.`,
      });
      setActiveTab("activity");
      await fetchPot(true, true);
    } catch (err) {
      setSimNotice({
        tone: "coral",
        text: err instanceof Error ? err.message : "Simulation failed.",
      });
    } finally {
      setSimBusyKey(null);
    }
  };

  const handleCopyShareLink = async () => {
    if (typeof window === "undefined") return;
    await copyWithFeedback("share", window.location.href);
  };

  if (loading && !data) {
    return (
      <div className="mx-auto max-w-6xl px-4 py-12 sm:px-6 lg:px-8">
        <div className="h-5 w-32 animate-pulse rounded bg-paper-deep" />
        <div className="mt-4 h-10 w-80 max-w-full animate-pulse rounded bg-paper-deep" />
        <div className="mt-8 h-56 animate-pulse rounded-xl border-[1.5px] border-rule bg-sheet" />
        <div className="mt-6 grid gap-6 lg:grid-cols-[1.38fr_0.92fr]">
          <div className="h-96 animate-pulse rounded-xl border-[1.5px] border-rule bg-sheet" />
          <div className="h-96 animate-pulse rounded-xl border-[1.5px] border-rule bg-sheet" />
        </div>
      </div>
    );
  }

  if (error && !data) {
    return (
      <div className="mx-auto max-w-xl px-4 py-20 text-center sm:px-6">
        <div className="sheet rounded-xl p-8">
          <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-lg border-[1.5px] border-coral-border bg-coral-soft text-coral-ink">
            <IconAlert className="h-5 w-5" />
          </div>
          <h1 className="text-2xl font-bold text-ink">Unable to load pot</h1>
          <p className="mt-2 text-sm text-ink-secondary">{error}</p>
          <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
            <button
              type="button"
              onClick={() => void fetchPot(false)}
              className="btn-cobalt inline-flex min-h-11 items-center gap-2 rounded-md px-5 py-2 text-sm font-semibold"
            >
              <IconRefresh className="h-4 w-4" />
              <span>Retry</span>
            </button>
            <Link
              href="/"
              className="btn-paper inline-flex min-h-11 items-center rounded-md px-5 py-2 text-sm font-semibold"
            >
              Back to public pots
            </Link>
          </div>
        </div>
      </div>
    );
  }

  if (!data) return null;

  const { pot, reconciliation, contributions, webhook_logs, card_sync_warning } =
    data;

  const disclosureBody = (
    <div className="flex items-start gap-3">
      <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-md border border-white/20 bg-white/10 text-[#9db7ff]">
        <IconInfo className="h-4 w-4" />
      </span>
      <div className="space-y-2 text-xs leading-relaxed">
        <h2 className="font-mono text-[11px] font-semibold tracking-[0.06em] text-white uppercase">
          Transparency and custody disclosure
        </h2>
        <p>
          The pot creator controls the virtual card, including revealing its
          credentials and freezing or unfreezing it. OpenPot makes spending
          transparent on this public ledger rather than blocking purchases in
          advance.
        </p>
        <p>
          Deposits on live pots are verifiable on Solana via Solscan, while
          spending comes from Vibed signed webhooks (or API sync when webhooks
          are delayed or in local sandbox mode). Funds loaded onto the virtual
          card cannot be automatically refunded if the target is not met.
          Underpaid or failed payments settle to the operator API balance for
          manual review.
        </p>
      </div>
    </div>
  );

  return (
    <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6 sm:py-10 lg:px-8">
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <Link
          href="/"
          className="inline-flex min-h-8 items-center gap-1.5 font-mono text-xs font-medium text-ink-secondary transition-colors hover:text-cobalt-text"
        >
          <IconArrowLeft className="h-3.5 w-3.5" />
          <span>All public pots</span>
        </Link>

        {data.is_creator && (
          <div
            className="inline-flex items-center rounded-md border-[1.5px] border-frame bg-paper-deep p-0.5 font-mono text-[11px]"
            role="group"
            aria-label="Perspective switcher"
          >
            <button
              type="button"
              aria-pressed={viewMode === "creator"}
              onClick={() => setViewMode("creator")}
              className={`min-h-8 rounded-sm px-3 py-1 font-semibold uppercase transition-colors ${
                viewMode === "creator"
                  ? "bg-inv-bg text-inv-text"
                  : "text-ink-secondary hover:text-ink"
              }`}
            >
              Creator view
            </button>
            <button
              type="button"
              aria-pressed={viewMode === "public"}
              onClick={() => {
                setViewMode("public");
                setCardSecret(null);
                setSecretError(null);
                setFreezeConfirm(false);
                setFreezeConfirmText("");
                setFreezeError(null);
              }}
              className={`min-h-8 rounded-sm px-3 py-1 font-semibold uppercase transition-colors ${
                viewMode === "public"
                  ? "bg-cobalt text-white"
                  : "text-ink-secondary hover:text-ink"
              }`}
            >
              Public view
            </button>
          </div>
        )}
      </div>

      <header className="mb-6 flex flex-col gap-5 border-b-[1.5px] border-frame pb-6 lg:flex-row lg:items-end lg:justify-between">
        <div className="min-w-0 max-w-2xl">
          <div className="flex flex-wrap items-center gap-2">
            <StatusPill status={pot.status} />
            {pot.is_sandbox && <SandboxBadge />}
            {pot.has_telegram && (
              <span className="inline-flex items-center gap-1 rounded-sm border border-rule-strong bg-sheet px-2 py-0.5 font-mono text-[10px] font-medium text-ink-secondary uppercase">
                <IconBell className="h-3 w-3 text-cobalt-text" />
                <span>Telegram alerts</span>
              </span>
            )}
            <span className="font-mono text-[11px] text-ink-muted">
              Opened {formatRelativeTime(pot.created_at)}
            </span>
          </div>

          <h1 className="mt-3 text-3xl font-extrabold tracking-[-0.035em] text-ink sm:text-4xl lg:text-[42px] leading-[1.06]">
            {pot.title}
          </h1>
          <p className="mt-2 text-[15px] leading-relaxed text-ink-secondary">
            {pot.purpose}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => void handleCopyShareLink()}
            className="btn-paper inline-flex min-h-10 items-center gap-1.5 rounded-md px-4 py-2 text-xs font-semibold"
          >
            {copiedKey === "share" ? (
              <IconCheck className="h-3.5 w-3.5 text-emerald-ink" />
            ) : (
              <IconShare className="h-3.5 w-3.5 text-ink-muted" />
            )}
            <span>
              {copiedKey === "share" ? "Link copied" : "Copy receipt link"}
            </span>
          </button>

          <button
            type="button"
            disabled={syncing}
            onClick={() => void fetchPot(true, true)}
            className="btn-ink inline-flex min-h-10 items-center gap-1.5 rounded-md px-4 py-2 text-xs font-semibold"
          >
            <IconRefresh
              className={`h-3.5 w-3.5 ${syncing ? "animate-spin" : ""}`}
            />
            <span>{syncing ? "Syncing..." : "Sync ledger"}</span>
          </button>
        </div>
      </header>

      {(error || card_sync_warning || reconciliation.has_unsettled_payments) && (
        <div className="mb-5 space-y-2.5">
          {error && (
            <div
              role="alert"
              className="flex items-start gap-2.5 rounded-md border-[1.5px] border-coral-border bg-coral-soft px-4 py-3 text-xs font-medium text-coral-ink"
            >
              <IconAlert className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}
          {card_sync_warning && (
            <div className="flex items-start gap-2.5 rounded-md border-[1.5px] border-amber-border bg-amber-soft px-4 py-3 text-xs font-medium text-amber-ink">
              <IconAlert className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{card_sync_warning}</span>
            </div>
          )}
          {reconciliation.has_unsettled_payments && (
            <div
              role="alert"
              className="flex items-start gap-2.5 rounded-md border-[1.5px] border-coral-border bg-coral-soft px-4 py-3 text-xs font-medium leading-relaxed text-coral-ink"
            >
              <IconAlert className="mt-0.5 h-4 w-4 shrink-0" />
              <span>
                One or more contributions arrived underpaid or failed. Those
                payments are flagged in the Contributions tab and settle to the
                operator API balance for manual review.
              </span>
            </div>
          )}
        </div>
      )}

      {pot.status === "opening" && openingContribution && (
        <div className="sandbox-grid mb-6 rounded-xl border-[1.5px] border-amber-border p-5 sm:p-6">
          <div className="flex flex-col gap-5 lg:flex-row lg:items-center lg:justify-between">
            <div className="min-w-0 max-w-xl">
              <p className="inline-flex items-center gap-2 font-mono text-[10.5px] font-semibold tracking-[0.04em] text-amber-ink uppercase">
                <span className="h-2 w-2 rounded-full bg-amber-ink" aria-hidden="true" />
                Waiting for opening payment to issue the virtual card
              </p>
              <h2 className="mt-2 text-xl font-bold text-ink">
                Pay {formatUsdc(openingContribution.pay_amount)} to load{" "}
                {formatUsd(openingContribution.amount_usd)}
              </h2>
              <div className="mt-2.5 flex flex-wrap items-center gap-2 font-mono text-xs text-ink-secondary">
                <span
                  className="rounded-sm border border-rule-strong bg-surface px-2 py-0.5 text-ink"
                  title={openingContribution.pay_address}
                >
                  {truncateAddress(openingContribution.pay_address, 8, 8)}
                </span>
                <button
                  type="button"
                  onClick={() =>
                    void copyWithFeedback(
                      `open_addr_${openingContribution.id}`,
                      openingContribution.pay_address,
                    )
                  }
                  className="btn-paper inline-flex min-h-8 items-center gap-1 rounded-sm px-2.5 py-0.5 text-[11px] font-semibold"
                >
                  {copiedKey === `open_addr_${openingContribution.id}` ? (
                    <IconCheck className="h-3 w-3 text-emerald-ink" />
                  ) : (
                    <IconCopy className="h-3 w-3" />
                  )}
                  <span>
                    {copiedKey === `open_addr_${openingContribution.id}`
                      ? "Copied"
                      : "Copy address"}
                  </span>
                </button>
                <span>
                  Fees:{" "}
                  {formatUsd(
                    openingContribution.pay_amount -
                      openingContribution.amount_usd,
                  )}
                </span>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              {showSandboxControls && (
                <button
                  type="button"
                  disabled={
                    simBusyKey === `pay_${openingContribution.vibed_payment_id}`
                  }
                  onClick={() =>
                    void handleSimulatePay(openingContribution.vibed_payment_id)
                  }
                  className="btn-cobalt inline-flex min-h-10 items-center gap-2 rounded-md px-5 py-2.5 text-xs font-semibold"
                >
                  <IconFlask className="h-3.5 w-3.5" />
                  <span>
                    {simBusyKey === `pay_${openingContribution.vibed_payment_id}`
                      ? "Simulating payment..."
                      : "Simulate opening payment"}
                  </span>
                </button>
              )}

              {openingContribution.checkout_url && (
                <a
                  href={openingContribution.checkout_url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="btn-paper inline-flex min-h-10 items-center gap-1.5 rounded-md px-4 py-2.5 text-xs font-semibold"
                >
                  <span>Open checkout</span>
                  <IconExternal className="h-3.5 w-3.5" />
                </a>
              )}
            </div>
          </div>
        </div>
      )}

      <ReconciliationPanel
        reconciliation={reconciliation}
        targetUsd={pot.target_usd}
        hasCard={pot.has_card}
        updatedAt={pot.balance_updated_at || lastSyncedAt}
      />

      <div className="mt-7 grid items-start gap-7 lg:grid-cols-[1.38fr_0.92fr]">
        <div className="min-w-0 space-y-6">
          <section className="sheet overflow-hidden rounded-xl">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b-[1.5px] border-frame bg-paper-deep px-4 pt-3 pb-0 sm:px-6">
              <div className="flex flex-wrap items-center gap-1" role="tablist">
                {(
                  [
                    {
                      id: "activity" as LedgerTab,
                      label: "Card activity",
                      count: data.card_events.length,
                    },
                    {
                      id: "contributions" as LedgerTab,
                      label: "Contributions",
                      count: contributions.length,
                    },
                    {
                      id: "webhooks" as LedgerTab,
                      label: "Webhook proof",
                      count: webhook_logs.length,
                    },
                  ] as const
                ).map((tab) => {
                  const active = activeTab === tab.id;
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      role="tab"
                      aria-selected={active}
                      onClick={() => setActiveTab(tab.id)}
                      className={`inline-flex min-h-10 items-center gap-1.5 rounded-t-md border-x-[1.5px] border-t-[1.5px] px-3 py-2 text-xs font-bold transition-colors ${
                        active
                          ? "-mb-[1.5px] border-frame bg-sheet text-ink"
                          : "border-transparent bg-transparent text-ink-secondary hover:text-ink"
                      }`}
                    >
                      <span>{tab.label}</span>
                      <span
                        className={`rounded-sm px-1.5 py-0.5 font-mono text-[10px] tabular-nums ${
                          active
                            ? "bg-cobalt text-white"
                            : "bg-rule text-ink-secondary"
                        }`}
                      >
                        {tab.count}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="p-4 sm:p-6">
              {activeTab === "activity" && (
                <div>
                  {data.card_events.length > 0 && (
                    <div className="mb-4 flex flex-wrap items-center gap-1.5">
                      {(
                        [
                          { id: "all", label: "All" },
                          { id: "purchase", label: "Purchases" },
                          { id: "decline", label: "Declines" },
                          { id: "topup", label: "Top-ups" },
                          { id: "refund", label: "Refunds" },
                          { id: "freeze", label: "Status" },
                        ] as const
                      ).map((f) => (
                        <button
                          key={f.id}
                          type="button"
                          aria-pressed={eventFilter === f.id}
                          onClick={() => setEventFilter(f.id)}
                          className={`min-h-8 rounded-sm border px-2.5 py-0.5 font-mono text-[10.5px] font-semibold uppercase transition-colors ${
                            eventFilter === f.id
                              ? "border-frame bg-inv-bg text-inv-text"
                              : "border-rule-strong bg-surface text-ink-secondary hover:border-frame hover:text-ink"
                          }`}
                        >
                          {f.label}
                        </button>
                      ))}
                    </div>
                  )}

                  {filteredEvents.length === 0 ? (
                    <div className="rounded-lg border border-dashed border-rule-strong bg-paper-deep/55 px-5 py-12 text-center">
                      <IconCard className="mx-auto h-5 w-5 text-ink-muted" />
                      <p className="mt-3 text-sm font-bold text-ink">
                        No card activity recorded yet
                      </p>
                      <p className="mt-1 text-xs text-ink-secondary">
                        {pot.has_card
                          ? showSandboxControls
                            ? "Use the Sandbox controls on the right to simulate approved or declined charges."
                            : "Approved purchases, declines with reasons, top-ups, refunds, and freezes appear here."
                          : "Complete the opening payment to issue the shared virtual card."}
                      </p>
                    </div>
                  ) : (
                    <ul className="divide-y divide-dashed divide-rule-strong">
                      {filteredEvents.map((ev) => {
                        const amount = formatEventAmount(ev);
                        const isDecline = ev.event_type.toLowerCase() === "decline";
                        return (
                          <li
                            key={ev.id}
                            className="flex items-start justify-between gap-3 py-3.5 first:pt-1"
                          >
                            <div className="flex min-w-0 items-start gap-3">
                              <EventIcon type={ev.event_type} />
                              <div className="min-w-0">
                                <p className="truncate text-[14px] font-bold text-ink">
                                  {ev.merchant}
                                </p>
                                <div className="mt-1 flex flex-wrap items-center gap-1.5 font-mono text-[10.5px] text-ink-muted">
                                  <span className="capitalize">
                                    {ev.event_type.replace("_", " ")}
                                  </span>
                                  <span aria-hidden="true">·</span>
                                  <span>{formatDateTime(ev.created_at)}</span>
                                  <VerificationBadge
                                    verified={ev.signature_verified}
                                  />
                                </div>
                                {isDecline && ev.decline_reason && (
                                  <p className="mt-1.5 inline-flex items-center gap-1 rounded-sm border border-coral-border bg-coral-soft px-2 py-0.5 font-mono text-[10.5px] font-medium text-coral-ink">
                                    Reason: {ev.decline_reason}
                                  </p>
                                )}
                              </div>
                            </div>

                            <span
                              className={`shrink-0 pt-0.5 font-mono text-[14px] font-semibold tabular-nums ${amount.className}`}
                            >
                              {amount.text}
                            </span>
                          </li>
                        );
                      })}
                    </ul>
                  )}
                </div>
              )}

              {activeTab === "contributions" && (
                <div>
                  {contributions.length === 0 ? (
                    <p className="py-10 text-center text-sm text-ink-secondary">
                      No contributions yet.
                    </p>
                  ) : (
                    <ul className="space-y-3">
                      {contributions.map((c: ContributionItem) => {
                        const isFlagged = ["underpaid", "failed"].includes(
                          c.status.toLowerCase(),
                        );
                        const isWaiting = c.status.toLowerCase() === "waiting";
                        const showSolscan =
                          Boolean(c.solscan_url) && !pot.is_sandbox;

                        return (
                          <li
                            key={c.id}
                            className={`rounded-lg border-[1.5px] p-4 ${
                              isFlagged
                                ? "border-coral-border bg-coral-soft"
                                : "border-rule-strong bg-paper-deep/45"
                            }`}
                          >
                            <div className="flex flex-wrap items-start justify-between gap-3">
                              <div className="min-w-0">
                                <div className="flex flex-wrap items-center gap-2">
                                  <span className="text-[14px] font-bold text-ink">
                                    {c.contributor_name}
                                  </span>
                                  <span className="rounded-sm border border-rule-strong bg-surface px-1.5 py-0.5 font-mono text-[9.5px] font-medium text-ink-secondary uppercase">
                                    {c.purpose === "card"
                                      ? "Opening load"
                                      : "Top-up"}
                                  </span>
                                  <StatusPill status={c.status} />
                                </div>

                                <div className="mt-1.5 flex flex-wrap items-center gap-x-2.5 gap-y-1 font-mono text-[10.5px] text-ink-secondary">
                                  <span>{formatDateTime(c.created_at)}</span>
                                  {c.contributor_wallet && (
                                    <span title={c.contributor_wallet}>
                                      {truncateAddress(c.contributor_wallet, 4, 4)}
                                    </span>
                                  )}
                                  {showSolscan && c.solscan_url ? (
                                    <a
                                      href={c.solscan_url}
                                      target="_blank"
                                      rel="noopener noreferrer"
                                      className="inline-flex items-center gap-1 font-semibold text-cobalt-text underline underline-offset-2"
                                    >
                                      <span>
                                        {c.solana_tx_sig
                                          ? "Solscan tx"
                                          : "Solscan address"}
                                      </span>
                                      <IconExternal className="h-3 w-3" />
                                    </a>
                                  ) : (
                                    <SandboxBadge />
                                  )}
                                </div>
                              </div>

                              <div className="text-right font-mono tabular-nums">
                                <p className="text-[14.5px] font-semibold text-ink">
                                  {formatUsd(c.amount_usd)}{" "}
                                  <span className="text-[10.5px] font-normal text-ink-muted">
                                    loaded
                                  </span>
                                </p>
                                <p className="mt-0.5 text-[11px] text-ink-secondary">
                                  Paid {formatUsdc(c.pay_amount)}
                                </p>
                              </div>
                            </div>

                            {isFlagged && (
                              <div className="mt-3 flex items-start gap-2 rounded-md border border-coral-border bg-sheet px-3 py-2 text-[11.5px] font-medium text-coral-ink">
                                <IconAlert className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                                <span>
                                  {c.error_message ||
                                    (c.status === "underpaid"
                                      ? "Payment arrived underpaid and was routed to the operator API balance for manual review."
                                      : "Payment failed and settled to the operator API balance for manual review.")}
                                </span>
                              </div>
                            )}

                            {isWaiting && (
                              <div className="mt-3 flex flex-wrap items-center justify-between gap-2.5 border-t border-dashed border-rule-strong pt-3">
                                <div className="flex flex-wrap items-center gap-2 font-mono text-[11px] text-ink-secondary">
                                  <span title={c.pay_address}>
                                    {truncateAddress(c.pay_address, 6, 6)}
                                  </span>
                                  <button
                                    type="button"
                                    onClick={() =>
                                      void copyWithFeedback(
                                        `c_addr_${c.id}`,
                                        c.pay_address,
                                      )
                                    }
                                    className="btn-paper inline-flex min-h-8 items-center gap-1 rounded-sm px-2 py-0.5 text-[10px] font-semibold"
                                  >
                                    {copiedKey === `c_addr_${c.id}` ? (
                                      <IconCheck className="h-3 w-3 text-emerald-ink" />
                                    ) : (
                                      <IconCopy className="h-3 w-3" />
                                    )}
                                    <span>
                                      {copiedKey === `c_addr_${c.id}`
                                        ? "Copied"
                                        : "Copy"}
                                    </span>
                                  </button>
                                  {c.checkout_url && (
                                    <a
                                      href={c.checkout_url}
                                      target="_blank"
                                      rel="noopener noreferrer"
                                      className="inline-flex items-center gap-1 font-semibold text-cobalt-text underline underline-offset-2"
                                    >
                                      <span>Checkout</span>
                                      <IconExternal className="h-3 w-3" />
                                    </a>
                                  )}
                                </div>

                                {showSandboxControls && (
                                  <button
                                    type="button"
                                    disabled={
                                      simBusyKey === `pay_${c.vibed_payment_id}`
                                    }
                                    onClick={() =>
                                      void handleSimulatePay(c.vibed_payment_id)
                                    }
                                    className="btn-cobalt inline-flex min-h-8 items-center gap-1.5 rounded-sm px-3 py-1 font-mono text-[10.5px] font-semibold uppercase"
                                  >
                                    <IconFlask className="h-3 w-3" />
                                    <span>
                                      {simBusyKey === `pay_${c.vibed_payment_id}`
                                        ? "Paying..."
                                        : "Simulate pay"}
                                    </span>
                                  </button>
                                )}
                              </div>
                            )}
                          </li>
                        );
                      })}
                    </ul>
                  )}
                </div>
              )}

              {activeTab === "webhooks" && (
                <div>
                  <div className="mb-4 flex flex-wrap items-center justify-between gap-2 rounded-md border border-cobalt-text/50 bg-cobalt-soft px-4 py-2.5 text-xs font-medium text-cobalt-text">
                    <span className="inline-flex items-center gap-2">
                      <IconCode className="h-4 w-4 shrink-0" />
                      {verifiedWebhookCount} of {webhook_logs.length} deliveries
                      verified via HMAC-SHA256.
                    </span>
                    <span className="font-mono text-[10.5px] font-semibold">
                      x-vibed-signature
                    </span>
                  </div>

                  {webhook_logs.length === 0 ? (
                    <div className="rounded-lg border border-dashed border-rule-strong bg-paper-deep/55 px-5 py-12 text-center">
                      <IconShieldCheck className="mx-auto h-5 w-5 text-ink-muted" />
                      <p className="mt-3 text-sm font-bold text-ink">
                        No signed webhooks received yet
                      </p>
                      <p className="mx-auto mt-1 max-w-sm text-xs leading-relaxed text-ink-secondary">
                        Signed deliveries posted by Vibed appear here with their
                        HMAC status. Polled entries stay labeled API synced in
                        Card activity.
                      </p>
                    </div>
                  ) : (
                    <>
                      <ul className="space-y-2.5 sm:hidden">
                        {webhook_logs.map((w) => (
                          <li
                            key={w.id}
                            className="rounded-md border border-rule-strong bg-paper-deep/55 p-3.5 text-xs"
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span className="font-mono font-semibold text-ink">
                                {w.event_type}
                              </span>
                              <span
                                className={`rounded-sm border px-1.5 py-0.5 font-mono text-[10px] font-semibold uppercase ${
                                  w.livemode
                                    ? "border-frame bg-surface text-ink"
                                    : "border-amber-border bg-amber-soft text-amber-ink"
                                }`}
                              >
                                {w.livemode ? "Live" : "Sandbox"}
                              </span>
                            </div>
                            <div className="mt-2 flex items-center justify-between gap-2 font-mono text-[11px] text-ink-secondary">
                              <button
                                type="button"
                                onClick={() =>
                                  void copyWithFeedback(
                                    `whm_${w.id}`,
                                    w.vibed_event_id,
                                  )
                                }
                                className="inline-flex items-center gap-1"
                                title={w.vibed_event_id}
                              >
                                <span>
                                  {truncateAddress(w.vibed_event_id, 6, 4)}
                                </span>
                                {copiedKey === `whm_${w.id}` ? (
                                  <IconCheck className="h-3 w-3 text-emerald-ink" />
                                ) : (
                                  <IconCopy className="h-3 w-3" />
                                )}
                              </button>
                              <span
                                className={
                                  w.signature_valid
                                    ? "font-semibold text-emerald-ink"
                                    : "font-semibold text-coral-ink"
                                }
                              >
                                {w.signature_valid ? "Valid HMAC" : "Invalid"}
                              </span>
                            </div>
                            <p className="mt-1.5 font-mono text-[10.5px] text-ink-muted">
                              {formatDateTime(w.received_at)}
                            </p>
                          </li>
                        ))}
                      </ul>

                      <div className="hidden overflow-x-auto sm:block">
                        <table className="w-full text-left font-mono text-[11.5px]">
                          <thead>
                            <tr className="border-b-[1.5px] border-frame text-[10px] tracking-[0.06em] text-ink-secondary uppercase">
                              <th className="pb-2.5 font-semibold">Event type</th>
                              <th className="pb-2.5 font-semibold">Event ID</th>
                              <th className="pb-2.5 font-semibold">Signature</th>
                              <th className="pb-2.5 font-semibold">Mode</th>
                              <th className="pb-2.5 text-right font-semibold">
                                Received
                              </th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-dashed divide-rule-strong">
                            {webhook_logs.map((w) => (
                              <tr key={w.id}>
                                <td className="py-3 font-semibold text-ink">
                                  {w.event_type}
                                </td>
                                <td className="py-3">
                                  <button
                                    type="button"
                                    onClick={() =>
                                      void copyWithFeedback(
                                        `wh_${w.id}`,
                                        w.vibed_event_id,
                                      )
                                    }
                                    className="inline-flex items-center gap-1.5 text-ink-secondary hover:text-cobalt-text"
                                    title={`Copy ${w.vibed_event_id}`}
                                  >
                                    <span>
                                      {truncateAddress(w.vibed_event_id, 8, 6)}
                                    </span>
                                    {copiedKey === `wh_${w.id}` ? (
                                      <IconCheck className="h-3 w-3 text-emerald-ink" />
                                    ) : (
                                      <IconCopy className="h-3 w-3" />
                                    )}
                                  </button>
                                </td>
                                <td className="py-3">
                                  {w.signature_valid ? (
                                    <span className="inline-flex items-center gap-1 rounded-sm border border-emerald-border bg-emerald-soft px-1.5 py-0.5 text-[10px] font-semibold text-emerald-ink uppercase">
                                      <IconShieldCheck className="h-3 w-3" />
                                      Valid
                                    </span>
                                  ) : (
                                    <span className="inline-flex items-center gap-1 rounded-sm border border-coral-border bg-coral-soft px-1.5 py-0.5 text-[10px] font-semibold text-coral-ink uppercase">
                                      Invalid
                                    </span>
                                  )}
                                </td>
                                <td className="py-3">
                                  <span
                                    className={`rounded-sm border px-1.5 py-0.5 text-[10px] font-semibold uppercase ${
                                      w.livemode
                                        ? "border-frame bg-surface text-ink"
                                        : "border-amber-border bg-amber-soft text-amber-ink"
                                    }`}
                                  >
                                    {w.livemode ? "Live" : "Sandbox"}
                                  </span>
                                </td>
                                <td className="py-3 text-right text-ink-secondary tabular-nums">
                                  {formatDateTime(w.received_at)}
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    </>
                  )}
                </div>
              )}
            </div>
          </section>

          <section
            aria-label="Transparency and custody disclosure"
            className="disclosure-plaque hidden rounded-xl p-5 sm:p-6 lg:block"
          >
            {disclosureBody}
          </section>
        </div>

        <aside className="min-w-0 space-y-6">
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <span className="font-mono text-[10.5px] font-semibold tracking-[0.06em] text-ink-muted uppercase">
                Shared virtual card
              </span>
              <span className="font-mono text-[11px] font-medium text-ink">
                {pot.last4 ? `•••• ${pot.last4}` : "Pending issuance"}
              </span>
            </div>

            <VirtualCardVisual
              title={pot.title}
              last4={pot.last4}
              status={pot.status}
              balanceUsd={reconciliation.current_balance_usd}
              isSandbox={pot.is_sandbox}
              revealed={showCreatorControls ? cardSecret?.card : null}
            />

            {showCreatorControls && pot.has_card && (
              <div className="sheet space-y-3 rounded-xl p-4">
                <div className="flex items-center justify-between">
                  <span className="font-mono text-[10.5px] font-semibold tracking-[0.06em] text-cobalt-text uppercase">
                    Creator controls
                  </span>
                  <span className="font-mono text-[10px] text-ink-muted">
                    Hidden in Public view
                  </span>
                </div>

                <div className="grid grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    disabled={secretLoading}
                    onClick={() => void handleRevealCard()}
                    className="btn-paper inline-flex min-h-10 items-center justify-center gap-1.5 rounded-md px-3 py-2 text-xs font-semibold"
                  >
                    {cardSecret ? (
                      <IconEyeOff className="h-3.5 w-3.5" />
                    ) : (
                      <IconEye className="h-3.5 w-3.5 text-cobalt-text" />
                    )}
                    <span>
                      {secretLoading
                        ? "Loading..."
                        : cardSecret
                          ? "Hide details"
                          : "Reveal details"}
                    </span>
                  </button>

                  {pot.status === "frozen" ? (
                    <button
                      type="button"
                      disabled={freezeBusy}
                      onClick={() => void handleFreezeToggle("unfreeze")}
                      className="btn-cobalt inline-flex min-h-10 items-center justify-center gap-1.5 rounded-md px-3 py-2 text-xs font-semibold"
                    >
                      <IconUnlock className="h-3.5 w-3.5" />
                      <span>
                        {freezeBusy ? "Updating..." : "Unfreeze card"}
                      </span>
                    </button>
                  ) : (
                    <button
                      type="button"
                      disabled={freezeBusy || pot.status === "failed"}
                      onClick={() => {
                        setFreezeConfirmText("");
                        setFreezeError(null);
                        setFreezeConfirm(true);
                      }}
                      className="inline-flex min-h-10 items-center justify-center gap-1.5 rounded-md border-[1.5px] border-frost-border bg-frost-soft px-3 py-2 text-xs font-semibold text-frost-ink transition-colors hover:opacity-90 disabled:opacity-50"
                    >
                      <IconLock className="h-3.5 w-3.5" />
                      <span>Freeze card</span>
                    </button>
                  )}
                </div>

                {freezeError && !freezeConfirm && (
                  <p
                    role="alert"
                    className="rounded-md border border-coral-border bg-coral-soft px-3 py-2 text-[11.5px] font-medium text-coral-ink"
                  >
                    {freezeError}
                  </p>
                )}

                {secretError && (
                  <p
                    role="alert"
                    className="rounded-md border border-coral-border bg-coral-soft px-3 py-2 text-[11.5px] font-medium text-coral-ink"
                  >
                    {secretError}
                  </p>
                )}

                {cardSecret && (
                  <div className="space-y-3 rounded-lg border-[1.5px] border-dashed border-frame bg-paper-deep/70 p-3.5">
                    <div className="flex items-center justify-between">
                      <span className="inline-flex items-center gap-1.5 font-mono text-[10.5px] font-semibold text-ink uppercase">
                        <IconKey className="h-3.5 w-3.5 text-cobalt-text" />
                        Card credentials
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          setCardSecret(null);
                          setSecretError(null);
                        }}
                        className="font-mono text-[10.5px] font-semibold text-ink-secondary underline"
                      >
                        Clear
                      </button>
                    </div>

                    {cardSecret.card.number && (
                      <div className="flex items-center justify-between gap-2 rounded-md border border-rule-strong bg-surface px-3 py-2">
                        <div>
                          <p className="font-mono text-[9.5px] text-ink-muted uppercase">
                            Number
                          </p>
                          <p className="mt-0.5 font-mono text-xs font-semibold text-ink tabular-nums">
                            {formatCardNumber(cardSecret.card.number)}
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() =>
                            void copyWithFeedback(
                              "pan",
                              cardSecret.card.number || "",
                            )
                          }
                          className="flex h-8 w-8 items-center justify-center rounded text-ink-secondary hover:bg-paper-deep hover:text-ink"
                          aria-label="Copy card number"
                        >
                          {copiedKey === "pan" ? (
                            <IconCheck className="h-3.5 w-3.5 text-emerald-ink" />
                          ) : (
                            <IconCopy className="h-3.5 w-3.5" />
                          )}
                        </button>
                      </div>
                    )}

                    {(cardSecret.card.expiry || cardSecret.card.cvv) && (
                      <div className="grid grid-cols-2 gap-2">
                        <div className="rounded-md border border-rule-strong bg-surface px-3 py-2">
                          <p className="font-mono text-[9.5px] text-ink-muted uppercase">
                            Expiry
                          </p>
                          <p className="mt-0.5 font-mono text-xs font-semibold text-ink tabular-nums">
                            {cardSecret.card.expiry || "N/A"}
                          </p>
                        </div>
                        <div className="flex items-center justify-between rounded-md border border-rule-strong bg-surface px-3 py-2">
                          <div>
                            <p className="font-mono text-[9.5px] text-ink-muted uppercase">
                              CVV
                            </p>
                            <p className="mt-0.5 font-mono text-xs font-semibold text-ink tabular-nums">
                              {cardSecret.card.cvv || "N/A"}
                            </p>
                          </div>
                          {cardSecret.card.cvv && (
                            <button
                              type="button"
                              onClick={() =>
                                void copyWithFeedback(
                                  "cvv",
                                  cardSecret.card.cvv || "",
                                )
                              }
                              className="flex h-8 w-8 items-center justify-center rounded text-ink-secondary hover:bg-paper-deep"
                              aria-label="Copy CVV"
                            >
                              {copiedKey === "cvv" ? (
                                <IconCheck className="h-3.5 w-3.5 text-emerald-ink" />
                              ) : (
                                <IconCopy className="h-3.5 w-3.5" />
                              )}
                            </button>
                          )}
                        </div>
                      </div>
                    )}

                    {cardSecret.card.billing_address && (
                      <div className="flex items-start justify-between gap-2 rounded-md border border-rule-strong bg-surface px-3 py-2">
                        <div className="min-w-0">
                          <p className="font-mono text-[9.5px] text-ink-muted uppercase">
                            Billing address
                          </p>
                          <p className="mt-0.5 text-xs leading-relaxed text-ink">
                            {cardSecret.card.billing_address}
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() =>
                            void copyWithFeedback(
                              "addr",
                              cardSecret.card.billing_address || "",
                            )
                          }
                          className="flex h-8 w-8 shrink-0 items-center justify-center rounded text-ink-secondary hover:bg-paper-deep"
                          aria-label="Copy billing address"
                        >
                          {copiedKey === "addr" ? (
                            <IconCheck className="h-3.5 w-3.5 text-emerald-ink" />
                          ) : (
                            <IconCopy className="h-3.5 w-3.5" />
                          )}
                        </button>
                      </div>
                    )}

                    {cardSecret.card.details_url && (
                      <div className="rounded-md border border-cobalt-text/60 bg-cobalt-soft p-3">
                        <a
                          href={cardSecret.card.details_url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="btn-cobalt flex min-h-10 w-full items-center justify-center gap-2 rounded-md px-3 py-2 text-xs font-semibold"
                        >
                          <span>Open single-use virtual card view</span>
                          <IconExternal className="h-3.5 w-3.5" />
                        </a>
                        <p className="mt-2 text-[10.5px] leading-relaxed text-cobalt-text">
                          This issuer link is single-use and opens sensitive
                          virtual card details in a new tab.
                        </p>
                      </div>
                    )}

                    <div className="border-t border-dashed border-rule-strong pt-3">
                      <div className="mb-2 flex items-center justify-between">
                        <p className="font-mono text-[10px] font-semibold text-ink-secondary uppercase">
                          3DS verification codes
                        </p>
                        <button
                          type="button"
                          disabled={secretLoading}
                          onClick={() => void handleRefreshCodes()}
                          className="inline-flex min-h-8 items-center gap-1 font-mono text-[10.5px] font-semibold text-cobalt-text underline"
                        >
                          <IconRefresh
                            className={`h-3 w-3 ${secretLoading ? "animate-spin" : ""}`}
                          />
                          Refresh
                        </button>
                      </div>

                      {cardSecret.codes.length === 0 ? (
                        <p className="text-[11.5px] text-ink-muted">
                          No verification codes received yet.
                        </p>
                      ) : (
                        <ul className="space-y-2">
                          {cardSecret.codes.map((item, idx) => (
                            <li
                              key={`${item.code}-${idx}`}
                              className="flex items-center justify-between rounded-md border border-frame bg-surface px-3 py-2"
                            >
                              <div>
                                <p className="font-mono text-sm font-semibold tracking-widest text-ink tabular-nums">
                                  {item.code}
                                </p>
                                <p className="font-mono text-[10px] text-ink-muted">
                                  {item.kind} ·{" "}
                                  {formatRelativeTime(item.received_at)}
                                </p>
                              </div>
                              <button
                                type="button"
                                onClick={() =>
                                  void copyWithFeedback(
                                    `code_${idx}`,
                                    item.code,
                                  )
                                }
                                className="flex h-8 w-8 items-center justify-center rounded text-ink-secondary hover:bg-paper-deep"
                                aria-label="Copy verification code"
                              >
                                {copiedKey === `code_${idx}` ? (
                                  <IconCheck className="h-3.5 w-3.5 text-emerald-ink" />
                                ) : (
                                  <IconCopy className="h-3.5 w-3.5" />
                                )}
                              </button>
                            </li>
                          ))}
                        </ul>
                      )}
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>

          {showSandboxControls && (
            <div className="sandbox-grid rounded-xl border-[1.5px] border-amber-border p-5">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-amber-ink">
                  <IconFlask className="h-4 w-4" />
                  <h2 className="text-[14px] font-bold">
                    Sandbox judge controls
                  </h2>
                </div>
                <span className="rounded-sm border border-amber-border bg-sheet px-1.5 py-0.5 font-mono text-[9.5px] font-semibold text-amber-ink uppercase">
                  Test API
                </span>
              </div>

              <p className="mt-1.5 text-[11.5px] leading-relaxed text-ink-secondary">
                Simulate deposits and virtual card charges against the Vibed
                sandbox API.
              </p>

              {waitingContributions.length > 0 && (
                <div className="mt-4 space-y-2 border-t border-dashed border-amber-border pt-3.5">
                  <p className="font-mono text-[10px] font-semibold tracking-[0.06em] text-amber-ink uppercase">
                    Waiting payments ({waitingContributions.length})
                  </p>
                  {waitingContributions.map((c) => (
                    <div
                      key={c.id}
                      className="flex items-center justify-between gap-2 rounded-md border border-amber-border bg-sheet px-3 py-2"
                    >
                      <div className="min-w-0">
                        <p className="truncate text-xs font-bold text-ink">
                          {c.contributor_name} ·{" "}
                          <span className="font-mono text-amber-ink tabular-nums">
                            {formatUsd(c.amount_usd)}
                          </span>
                        </p>
                        <p className="font-mono text-[10px] text-ink-muted uppercase">
                          {c.purpose === "card" ? "Opening load" : "Top-up"}
                        </p>
                      </div>
                      <button
                        type="button"
                        disabled={simBusyKey === `pay_${c.vibed_payment_id}`}
                        onClick={() =>
                          void handleSimulatePay(c.vibed_payment_id)
                        }
                        className="min-h-8 shrink-0 rounded-sm border border-amber-border bg-amber-soft px-2.5 py-1 font-mono text-[10.5px] font-semibold text-amber-ink transition-colors hover:opacity-90 disabled:opacity-50"
                      >
                        {simBusyKey === `pay_${c.vibed_payment_id}`
                          ? "Paying..."
                          : "Simulate pay"}
                      </button>
                    </div>
                  ))}
                </div>
              )}

              {pot.has_card ? (
                <div className="mt-4 space-y-3 border-t border-dashed border-amber-border pt-3.5">
                  <p className="font-mono text-[10px] font-semibold tracking-[0.06em] text-amber-ink uppercase">
                    Quick simulated charges
                  </p>
                  <div className="grid gap-2">
                    <button
                      type="button"
                      disabled={simBusyKey !== null}
                      onClick={() =>
                        void handleSimulateTransaction(
                          "Anthropic API",
                          6,
                          "approved",
                          "preset_ai",
                        )
                      }
                      className="btn-paper flex min-h-9 items-center justify-between rounded-md px-3 py-2 text-left text-xs font-semibold"
                    >
                      <span>Anthropic API</span>
                      <span className="font-mono text-emerald-ink tabular-nums">
                        $6.00 · Approve
                      </span>
                    </button>
                    <button
                      type="button"
                      disabled={simBusyKey !== null}
                      onClick={() =>
                        void handleSimulateTransaction(
                          "Cloud VPS Hosting",
                          8.5,
                          "approved",
                          "preset_vps",
                        )
                      }
                      className="btn-paper flex min-h-9 items-center justify-between rounded-md px-3 py-2 text-left text-xs font-semibold"
                    >
                      <span>Cloud VPS Hosting</span>
                      <span className="font-mono text-emerald-ink tabular-nums">
                        $8.50 · Approve
                      </span>
                    </button>
                    <button
                      type="button"
                      disabled={simBusyKey !== null}
                      onClick={() =>
                        void handleSimulateTransaction(
                          "Over-limit Purchase",
                          99,
                          "declined",
                          "preset_decline",
                        )
                      }
                      className="btn-paper flex min-h-9 items-center justify-between rounded-md px-3 py-2 text-left text-xs font-semibold"
                    >
                      <span>Over-limit Purchase</span>
                      <span className="font-mono text-coral-ink tabular-nums">
                        $99.00 · Decline
                      </span>
                    </button>
                  </div>

                  <div className="border-t border-dashed border-amber-border pt-3.5">
                    <p className="mb-2 font-mono text-[10px] font-semibold tracking-[0.06em] text-amber-ink uppercase">
                      Custom simulated charge
                    </p>
                    <div className="space-y-2">
                      <div>
                        <label htmlFor="sim-merchant" className="sr-only">
                          Merchant name
                        </label>
                        <input
                          id="sim-merchant"
                          type="text"
                          value={simMerchant}
                          onChange={(e) => setSimMerchant(e.target.value)}
                          placeholder="Merchant name"
                          className="input-paper min-h-10 w-full rounded-md px-3 py-1.5"
                        />
                      </div>
                      <div className="grid grid-cols-[1fr_auto] gap-2">
                        <div>
                          <label htmlFor="sim-amount" className="sr-only">
                            Amount in USD
                          </label>
                          <input
                            id="sim-amount"
                            type="number"
                            min="0.50"
                            max="5000"
                            step="0.01"
                            value={simAmount}
                            onChange={(e) => setSimAmount(e.target.value)}
                            placeholder="Amount USD"
                            className="input-paper min-h-10 w-full rounded-md px-3 py-1.5 font-mono tabular-nums"
                          />
                        </div>
                        <div className="inline-flex rounded-md border-[1.5px] border-frame bg-surface p-0.5 font-mono text-[10.5px]">
                          <button
                            type="button"
                            aria-pressed={simOutcome === "approved"}
                            onClick={() => setSimOutcome("approved")}
                            className={`rounded-sm px-2.5 py-1 font-semibold uppercase ${
                              simOutcome === "approved"
                                ? "bg-[#0f764b] text-white"
                                : "text-ink-secondary"
                            }`}
                          >
                            Approve
                          </button>
                          <button
                            type="button"
                            aria-pressed={simOutcome === "declined"}
                            onClick={() => setSimOutcome("declined")}
                            className={`rounded-sm px-2.5 py-1 font-semibold uppercase ${
                              simOutcome === "declined"
                                ? "bg-[#b93627] text-white"
                                : "text-ink-secondary"
                            }`}
                          >
                            Decline
                          </button>
                        </div>
                      </div>
                      <button
                        type="button"
                        disabled={simBusyKey !== null}
                        onClick={() =>
                          void handleSimulateTransaction(
                            simMerchant,
                            Number(simAmount),
                            simOutcome,
                            "custom_tx",
                          )
                        }
                        className="btn-paper min-h-10 w-full rounded-md px-3.5 py-2 text-xs font-semibold"
                      >
                        {simBusyKey === "custom_tx"
                          ? "Running simulation..."
                          : `Simulate ${simOutcome} charge`}
                      </button>
                    </div>
                  </div>
                </div>
              ) : (
                <p className="mt-3 rounded-md border border-amber-border bg-sheet px-3 py-2 text-[11.5px] text-ink-secondary">
                  Simulate the opening payment first to issue the test virtual
                  card.
                </p>
              )}

              {simNotice && (
                <div
                  role={simNotice.tone === "coral" ? "alert" : "status"}
                  className={`mt-3 flex items-start gap-2 rounded-md border px-3 py-2 text-[11.5px] font-medium ${
                    simNotice.tone === "emerald"
                      ? "border-emerald-border bg-emerald-soft text-emerald-ink"
                      : "border-coral-border bg-coral-soft text-coral-ink"
                  }`}
                >
                  {simNotice.tone === "emerald" ? (
                    <IconCheckCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                  ) : (
                    <IconAlert className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                  )}
                  <span>{simNotice.text}</span>
                </div>
              )}
            </div>
          )}

          <div className="sheet overflow-hidden rounded-xl">
            <div className="border-b-[1.5px] border-frame bg-paper-deep px-5 py-3">
              <h2 className="text-[15px] font-bold text-ink">
                Contribute to this pot
              </h2>
              <p className="mt-0.5 text-[11.5px] text-ink-secondary">
                Send $5 or more in USDC on Solana. No login required.
              </p>
            </div>

            <div className="p-5">
              {pot.status !== "active" ? (
                <p className="rounded-md border border-dashed border-rule-strong bg-paper-deep/55 p-4 text-xs leading-relaxed text-ink-secondary">
                  {pot.status === "opening"
                    ? "Contributions open once the opening payment completes and the virtual card is issued."
                    : pot.status === "frozen"
                      ? "New contributions are paused while the creator has this virtual card frozen."
                      : "Contributions are closed because this pot is no longer active."}
                </p>
              ) : activePayment ? (
                <div className="space-y-3 rounded-lg border-[1.5px] border-emerald-border bg-emerald-soft p-4">
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 font-mono text-[11px] font-semibold text-emerald-ink uppercase">
                      <IconCheckCircle className="h-4 w-4" />
                      Payment ticket created
                    </span>
                    <button
                      type="button"
                      onClick={() => setActivePayment(null)}
                      className="font-mono text-[11px] font-semibold text-emerald-ink underline"
                    >
                      New contribution
                    </button>
                  </div>

                  <div className="space-y-2 text-xs">
                    <div className="flex items-center justify-between rounded-md border border-frame bg-surface px-3 py-2.5">
                      <div>
                        <p className="font-mono text-[9.5px] text-ink-muted uppercase">
                          Exact USDC to send
                        </p>
                        <p className="mt-0.5 font-mono text-sm font-semibold text-ink tabular-nums">
                          {formatUsdc(activePayment.pay_amount)}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() =>
                          void copyWithFeedback(
                            "pay_amt",
                            String(activePayment.pay_amount),
                          )
                        }
                        className="flex h-8 w-8 items-center justify-center rounded text-ink-secondary hover:bg-paper-deep"
                        aria-label="Copy payment amount"
                      >
                        {copiedKey === "pay_amt" ? (
                          <IconCheck className="h-3.5 w-3.5 text-emerald-ink" />
                        ) : (
                          <IconCopy className="h-3.5 w-3.5" />
                        )}
                      </button>
                    </div>

                    <div className="flex items-center justify-between gap-2 rounded-md border border-frame bg-surface px-3 py-2.5">
                      <div className="min-w-0">
                        <p className="font-mono text-[9.5px] text-ink-muted uppercase">
                          Solana deposit address
                        </p>
                        <p
                          className="mt-0.5 truncate font-mono text-[11.5px] font-medium text-ink"
                          title={activePayment.pay_address}
                        >
                          {activePayment.pay_address}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() =>
                          void copyWithFeedback(
                            "pay_addr",
                            activePayment.pay_address,
                          )
                        }
                        className="flex h-8 w-8 shrink-0 items-center justify-center rounded text-ink-secondary hover:bg-paper-deep"
                        aria-label="Copy deposit address"
                      >
                        {copiedKey === "pay_addr" ? (
                          <IconCheck className="h-3.5 w-3.5 text-emerald-ink" />
                        ) : (
                          <IconCopy className="h-3.5 w-3.5" />
                        )}
                      </button>
                    </div>
                  </div>

                  <div className="flex flex-col gap-2 pt-1">
                    {activePayment.checkout_url && (
                      <a
                        href={activePayment.checkout_url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="btn-cobalt inline-flex min-h-10 items-center justify-center gap-2 rounded-md px-4 py-2.5 text-xs font-semibold"
                      >
                        <span>Open checkout</span>
                        <IconExternal className="h-3.5 w-3.5" />
                      </a>
                    )}
                    {activePayment.solana_pay_url && !pot.is_sandbox && (
                      <a
                        href={activePayment.solana_pay_url}
                        className="btn-paper inline-flex min-h-10 items-center justify-center gap-2 rounded-md px-4 py-2 text-xs font-semibold"
                      >
                        <span>Open in Solana Pay wallet</span>
                      </a>
                    )}
                    {showSandboxControls && (
                      <button
                        type="button"
                        disabled={simBusyKey === `pay_${activePayment.id}`}
                        onClick={() => void handleSimulatePay(activePayment.id)}
                        className="btn-paper inline-flex min-h-10 items-center justify-center gap-2 rounded-md border-amber-border bg-amber-soft px-4 py-2 text-xs font-semibold text-amber-ink"
                      >
                        <IconFlask className="h-3.5 w-3.5" />
                        <span>
                          {simBusyKey === `pay_${activePayment.id}`
                            ? "Simulating payment..."
                            : "Simulate paying this contribution"}
                        </span>
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => void fetchPot(false, true)}
                      className="mt-1 inline-flex min-h-8 items-center justify-center gap-1.5 font-mono text-[11px] font-semibold text-emerald-ink underline"
                    >
                      <IconRefresh className="h-3 w-3" />
                      <span>Refresh payment status</span>
                    </button>
                  </div>
                </div>
              ) : (
                <form onSubmit={handleContribute} className="space-y-3.5">
                  <div>
                    <label
                      htmlFor="contrib-name"
                      className="mb-1 block text-[12px] font-bold text-ink"
                    >
                      Display name
                    </label>
                    <input
                      id="contrib-name"
                      type="text"
                      maxLength={50}
                      value={contribName}
                      onChange={(e) => setContribName(e.target.value)}
                      placeholder="e.g. Sam"
                      className="input-paper min-h-11 w-full rounded-md px-3 py-2"
                      required
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="contrib-amount"
                      className="mb-1 block text-[12px] font-bold text-ink"
                    >
                      Amount to load (USD)
                    </label>
                    <div className="relative">
                      <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 font-mono text-sm font-semibold text-ink-muted">
                        $
                      </span>
                      <input
                        id="contrib-amount"
                        type="number"
                        min={5}
                        max={10000}
                        step="0.01"
                        value={contribAmount}
                        onChange={(e) => setContribAmount(e.target.value)}
                        className="input-paper min-h-11 w-full rounded-md py-2 pl-7 pr-3 font-mono font-medium tabular-nums"
                        required
                      />
                    </div>
                    <div className="mt-2 flex flex-wrap gap-1.5">
                      {[5, 10, 25, 50].map((preset) => (
                        <button
                          key={preset}
                          type="button"
                          onClick={() => setContribAmount(String(preset))}
                          className={`min-h-8 rounded-sm border px-2.5 py-0.5 font-mono text-[11px] font-semibold tabular-nums transition-colors ${
                            Number(contribAmount) === preset
                              ? "border-frame bg-inv-bg text-inv-text"
                              : "border-rule-strong bg-surface text-ink-secondary hover:border-frame hover:text-ink"
                          }`}
                        >
                          ${preset}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div>
                    <label
                      htmlFor="contrib-wallet"
                      className="mb-1 block text-[12px] font-bold text-ink"
                    >
                      Solana wallet{" "}
                      <span className="font-mono text-[10px] font-normal text-ink-muted">
                        (optional)
                      </span>
                    </label>
                    <input
                      id="contrib-wallet"
                      type="text"
                      maxLength={64}
                      value={contribWallet}
                      onChange={(e) => setContribWalletOverride(e.target.value)}
                      placeholder="Optional attribution address"
                      className="input-paper min-h-11 w-full rounded-md px-3 py-2 font-mono"
                    />
                  </div>

                  {contribError && (
                    <p
                      role="alert"
                      className="rounded-md border border-coral-border bg-coral-soft px-3 py-2 text-xs font-medium text-coral-ink"
                    >
                      {contribError}
                    </p>
                  )}

                  <button
                    type="submit"
                    disabled={contribSubmitting}
                    className="btn-cobalt min-h-11 w-full rounded-md px-4 py-2.5 text-sm font-semibold"
                  >
                    {contribSubmitting
                      ? "Generating deposit address..."
                      : `Contribute ${
                          Number.isFinite(Number(contribAmount)) &&
                          Number(contribAmount) >= 5
                            ? formatUsd(Number(contribAmount))
                            : ""
                        }`}
                  </button>
                </form>
              )}
            </div>
          </div>
        </aside>
      </div>

      <section
        aria-label="Transparency and custody disclosure"
        className="disclosure-plaque mt-8 rounded-xl p-5 sm:p-6 lg:hidden"
      >
        {disclosureBody}
      </section>

      <dialog
        ref={freezeDialogRef}
        className="openpot-dialog"
        aria-labelledby="freeze-modal-title"
        onCancel={(e) => {
          if (freezeBusy) {
            e.preventDefault();
          }
        }}
        onClose={() => {
          setFreezeConfirm(false);
          setFreezeConfirmText("");
          setFreezeError(null);
          freezeTriggerRef.current?.focus();
        }}
        onClick={(e) => {
          if (e.target === freezeDialogRef.current) {
            closeFreezeModal();
          }
        }}
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (isFreezeConfirmed && !freezeBusy) {
              void handleFreezeToggle("freeze");
            }
          }}
          className="sheet relative rounded-xl p-6"
        >
          <button
            type="button"
            disabled={freezeBusy}
            onClick={closeFreezeModal}
            className="absolute right-3 top-3 flex h-9 w-9 items-center justify-center rounded-md border border-transparent text-ink-secondary transition-colors hover:border-frame hover:bg-paper-deep hover:text-ink disabled:opacity-50"
            aria-label="Close freeze dialog"
          >
            <IconX className="h-4 w-4" />
          </button>

          <div className="mb-4 flex h-10 w-10 items-center justify-center rounded-lg border-[1.5px] border-frost-border bg-frost-soft text-frost-ink">
            <IconSnowflake className="h-5 w-5" />
          </div>

          <h2
            id="freeze-modal-title"
            className="text-xl font-bold tracking-[-0.02em] text-ink"
          >
            Freeze shared virtual card?
          </h2>
          <p className="mt-2 text-sm leading-relaxed text-ink-secondary">
            Freezing blocks all spending on this virtual card and pauses new
            contributions until you unfreeze it.
          </p>

          <div className="mt-5">
            <label
              htmlFor="freeze-confirm-input"
              className="mb-1.5 block font-mono text-[11px] font-semibold tracking-[0.04em] text-ink uppercase"
            >
              Type <span className="text-frost-ink">FREEZE</span> to confirm
            </label>
            <input
              ref={freezeInputRef}
              id="freeze-confirm-input"
              type="text"
              autoComplete="off"
              spellCheck={false}
              value={freezeConfirmText}
              onChange={(e) => {
                setFreezeConfirmText(e.target.value);
                if (freezeError) setFreezeError(null);
              }}
              placeholder="FREEZE"
              className="input-paper min-h-11 w-full rounded-md px-3.5 py-2.5 font-mono uppercase tracking-[0.08em]"
            />
          </div>

          {freezeError && (
            <p
              role="alert"
              className="mt-3 rounded-md border border-coral-border bg-coral-soft px-3 py-2 text-xs font-medium text-coral-ink"
            >
              {freezeError}
            </p>
          )}

          <div className="mt-5 flex flex-col-reverse gap-2.5 sm:flex-row sm:justify-end">
            <button
              type="button"
              disabled={freezeBusy}
              onClick={closeFreezeModal}
              className="btn-paper min-h-10 rounded-md px-4 py-2 text-xs font-semibold"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={!isFreezeConfirmed || freezeBusy}
              className="inline-flex min-h-10 items-center justify-center gap-1.5 rounded-md border-[1.5px] border-frame bg-[#1f5580] px-4 py-2 font-mono text-xs font-semibold text-white transition-colors hover:bg-[#163f61] disabled:cursor-not-allowed disabled:opacity-45"
            >
              <IconLock className="h-3.5 w-3.5" />
              <span>{freezeBusy ? "Freezing..." : "Confirm freeze"}</span>
            </button>
          </div>
        </form>
      </dialog>
    </div>
  );
}
