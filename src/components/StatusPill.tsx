import React from "react";
import { IconClock, IconFlask, IconShieldCheck } from "@/components/Icons";

type Tone = "emerald" | "amber" | "coral" | "slate" | "blue" | "cobalt";

const TONE_CLASSES: Record<Tone, string> = {
  emerald: "border-emerald-border bg-emerald-soft text-emerald-ink",
  amber: "border-amber-border bg-amber-soft text-amber-ink",
  coral: "border-coral-border bg-coral-soft text-coral-ink",
  slate: "border-rule-strong bg-paper-deep text-ink-secondary",
  blue: "border-frost-border bg-frost-soft text-frost-ink",
  cobalt: "border-cobalt-text bg-cobalt-soft text-cobalt-text",
};

export function StatusPill({
  status,
  className = "",
}: {
  status: string;
  className?: string;
}) {
  const s = status.toLowerCase();
  let tone: Tone = "slate";
  let label = status;

  if (s === "active") {
    tone = "emerald";
    label = "Active";
  } else if (s === "completed") {
    tone = "emerald";
    label = "Completed";
  } else if (s === "opening") {
    tone = "amber";
    label = "Opening";
  } else if (s === "waiting") {
    tone = "amber";
    label = "Waiting";
  } else if (s === "paid" || s === "processing") {
    tone = "amber";
    label = s === "paid" ? "Paid" : "Processing";
  } else if (s === "frozen") {
    tone = "blue";
    label = "Frozen";
  } else if (s === "failed") {
    tone = "coral";
    label = "Failed";
  } else if (s === "underpaid") {
    tone = "coral";
    label = "Underpaid";
  } else if (s === "expired") {
    tone = "slate";
    label = "Expired";
  }

  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-sm border px-2 py-0.5 font-mono text-[10px] font-semibold tracking-[0.06em] uppercase whitespace-nowrap ${TONE_CLASSES[tone]} ${className}`}
    >
      <span className="h-1.5 w-1.5 rounded-full bg-current" aria-hidden="true" />
      <span>{label}</span>
    </span>
  );
}

export function VerificationBadge({ verified }: { verified: boolean }) {
  if (verified) {
    return (
      <span className="inline-flex items-center gap-1 rounded-sm border border-cobalt-text/60 bg-cobalt-soft px-1.5 py-0.5 font-mono text-[9.5px] font-semibold tracking-[0.04em] text-cobalt-text uppercase whitespace-nowrap">
        <IconShieldCheck className="h-3 w-3" />
        <span>Signed webhook</span>
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 rounded-sm border border-rule-strong bg-paper px-1.5 py-0.5 font-mono text-[9.5px] font-medium tracking-[0.04em] text-ink-secondary uppercase whitespace-nowrap">
      <IconClock className="h-3 w-3" />
      <span>API synced</span>
    </span>
  );
}

export function SandboxBadge({ className = "" }: { className?: string }) {
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-sm border border-amber-border bg-amber-soft px-1.5 py-0.5 font-mono text-[9.5px] font-semibold tracking-[0.05em] text-amber-ink uppercase whitespace-nowrap ${className}`}
    >
      <IconFlask className="h-2.5 w-2.5" />
      <span>Sandbox</span>
    </span>
  );
}
