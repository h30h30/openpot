import Link from "next/link";
import React from "react";
import { BrandMark } from "@/components/Icons";

export function SiteFooter() {
  return (
    <footer className="mt-20 border-t-[1.5px] border-frame bg-paper-deep">
      <div className="mx-auto flex max-w-6xl flex-col gap-6 px-4 py-10 sm:flex-row sm:items-end sm:justify-between sm:px-6 lg:px-8">
        <div className="space-y-2">
          <Link href="/" className="inline-flex items-center gap-2 text-ink">
            <BrandMark className="h-6 w-6" />
            <span className="text-[16px] font-bold tracking-[-0.03em]">
              OpenPot
            </span>
          </Link>
          <p className="max-w-md text-xs leading-relaxed text-ink-secondary">
            Shared virtual card pots with public Solana deposit proofs and
            signed spending records. Virtual cards issued via Vibed Cards API.
          </p>
        </div>

        <nav
          aria-label="Footer navigation"
          className="flex flex-wrap items-center gap-5 font-mono text-[11.5px] font-medium text-ink-secondary"
        >
          <Link href="/" className="underline-offset-4 hover:text-cobalt-text hover:underline">
            Public pots
          </Link>
          <Link href="/new" className="underline-offset-4 hover:text-cobalt-text hover:underline">
            Create pot
          </Link>
          <Link href="/#pricing" className="underline-offset-4 hover:text-cobalt-text hover:underline">
            Pricing
          </Link>
          <Link href="/#how-it-works" className="underline-offset-4 hover:text-cobalt-text hover:underline">
            How it works
          </Link>
        </nav>
      </div>
    </footer>
  );
}
