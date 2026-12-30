"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import React, { Suspense, useCallback, useEffect, useRef, useState } from "react";
import { copyToClipboard, truncateAddress } from "@/components/format";
import {
  BrandMark,
  IconCheck,
  IconCopy,
  IconMenu,
  IconPlus,
  IconWallet,
  IconX,
} from "@/components/Icons";
import { SandboxBadge } from "@/components/StatusPill";
import { ThemeToggle } from "@/components/ThemeToggle";
import { useWallet } from "@/components/WalletContext";

type NavSection = "home" | "pricing" | "how-it-works";

function flashSection(el: HTMLElement) {
  el.classList.remove("section-flash");
  void el.offsetWidth;
  el.classList.add("section-flash");
  window.setTimeout(() => {
    el.classList.remove("section-flash");
  }, 950);
}

function scrollHomeToSection(target: NavSection) {
  const prefersReduced =
    typeof window !== "undefined" &&
    window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
  const behavior: ScrollBehavior = prefersReduced ? "auto" : "smooth";

  if (target === "home") {
    window.scrollTo({ top: 0, behavior });
    window.history.replaceState(null, "", "/");
    return;
  }

  const el = document.getElementById(target);
  if (!el) return;
  const headerOffset = 64;
  const top = Math.max(0, el.getBoundingClientRect().top + window.scrollY - headerOffset);
  window.scrollTo({ top, behavior });
  window.history.replaceState(null, "", `/#${target}`);
  flashSection(el);
}

function useActiveHomeSection(pathname: string | null) {
  const [active, setActive] = useState<NavSection>("home");

  useEffect(() => {
    if (pathname !== "/") return;

    let rafId = 0;
    const computeActive = () => {
      const pricingEl = document.getElementById("pricing");
      const howEl = document.getElementById("how-it-works");
      const scrollY = window.scrollY;
      const docHeight = document.documentElement.scrollHeight;
      const viewHeight = window.innerHeight;
      const marker = scrollY + 140;

      if (howEl && (marker >= howEl.offsetTop || scrollY + viewHeight >= docHeight - 40)) {
        setActive("how-it-works");
      } else if (pricingEl && marker >= pricingEl.offsetTop) {
        setActive("pricing");
      } else {
        setActive("home");
      }
    };

    const onScroll = () => {
      window.cancelAnimationFrame(rafId);
      rafId = window.requestAnimationFrame(computeActive);
    };

    rafId = window.requestAnimationFrame(computeActive);
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll, { passive: true });
    return () => {
      window.cancelAnimationFrame(rafId);
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
    };
  }, [pathname]);

  return { active: pathname === "/" ? active : null, setActive };
}

function DesktopNav({ pathname }: { pathname: string | null }) {
  const { active, setActive } = useActiveHomeSection(pathname);

  const handleNavClick = useCallback(
    (e: React.MouseEvent<HTMLAnchorElement>, target: NavSection) => {
      if (pathname !== "/") return;
      e.preventDefault();
      setActive(target);
      scrollHomeToSection(target);
    },
    [pathname, setActive],
  );

  const navItems: Array<{ href: string; label: string; key: NavSection }> = [
    { href: "/", label: "Public pots", key: "home" },
    { href: "/#pricing", label: "Pricing", key: "pricing" },
    { href: "/#how-it-works", label: "How it works", key: "how-it-works" },
  ];

  return (
    <nav
      aria-label="Primary navigation"
      className="hidden items-center gap-1 lg:flex"
    >
      {navItems.map((item) => {
        const isActive = active === item.key;
        return (
          <Link
            key={item.href}
            href={item.href}
            onClick={(e) => handleNavClick(e, item.key)}
            aria-current={isActive ? "page" : undefined}
            className={`whitespace-nowrap rounded-md px-3 py-1.5 text-[13px] font-medium transition-colors ${
              isActive
                ? "bg-inv-bg text-inv-text"
                : "text-ink-secondary hover:bg-paper-deep hover:text-ink"
            }`}
          >
            {item.label}
          </Link>
        );
      })}
    </nav>
  );
}

function DesktopNavActive() {
  const pathname = usePathname();
  return <DesktopNav pathname={pathname} />;
}

function MobileNavLinks({
  onClose,
}: {
  onClose: () => void;
}) {
  const pathname = usePathname();

  const handleClick = (
    e: React.MouseEvent<HTMLAnchorElement>,
    target: NavSection,
  ) => {
    onClose();
    if (pathname !== "/") return;
    e.preventDefault();
    scrollHomeToSection(target);
  };

  return (
    <>
      <Link
        href="/"
        onClick={(e) => handleClick(e, "home")}
        className="flex min-h-11 items-center rounded-md px-3 text-sm font-medium text-ink hover:bg-paper-deep"
      >
        Public pots
      </Link>
      <Link
        href="/#pricing"
        onClick={(e) => handleClick(e, "pricing")}
        className="flex min-h-11 items-center rounded-md px-3 text-sm font-medium text-ink hover:bg-paper-deep"
      >
        Pricing
      </Link>
      <Link
        href="/#how-it-works"
        onClick={(e) => handleClick(e, "how-it-works")}
        className="flex min-h-11 items-center rounded-md px-3 text-sm font-medium text-ink hover:bg-paper-deep"
      >
        How it works
      </Link>
    </>
  );
}

function NewPotButton({ pathname }: { pathname: string | null }) {
  return (
    <Link
      href="/new"
      className={`hidden min-h-9 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-md px-3.5 py-1.5 text-[13px] font-semibold sm:inline-flex ${
        pathname === "/new" ? "btn-ink" : "btn-cobalt"
      }`}
    >
      <IconPlus className="h-3.5 w-3.5" />
      <span>New pot</span>
    </Link>
  );
}

function NewPotButtonActive() {
  const pathname = usePathname();
  return <NewPotButton pathname={pathname} />;
}

export function SiteHeader() {
  const {
    wallet,
    isSandbox,
    sessionLoaded,
    connecting,
    authError,
    clearAuthError,
    connectWallet,
    disconnectWallet,
  } = useWallet();

  const [menuOpen, setMenuOpen] = useState(false);
  const [walletDropdownOpen, setWalletDropdownOpen] = useState(false);
  const [copied, setCopied] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    function handleClickOutside(e: MouseEvent) {
      if (
        dropdownRef.current &&
        !dropdownRef.current.contains(e.target as Node)
      ) {
        setWalletDropdownOpen(false);
      }
    }
    function handleEscape(e: KeyboardEvent) {
      if (e.key === "Escape") {
        setWalletDropdownOpen(false);
        setMenuOpen(false);
      }
    }
    document.addEventListener("mousedown", handleClickOutside);
    document.addEventListener("keydown", handleEscape);
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
      document.removeEventListener("keydown", handleEscape);
    };
  }, []);

  const handleCopyWallet = async () => {
    if (!wallet) return;
    const ok = await copyToClipboard(wallet);
    if (ok) {
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    }
  };

  return (
    <header className="header-bar sticky top-0 z-40 backdrop-blur-sm">
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-3 px-4 sm:gap-4 sm:px-6 lg:px-8">
        <div className="flex items-center gap-2.5 sm:gap-3">
          <Link
            href="/"
            className="flex items-center gap-2.5 text-ink transition-opacity hover:opacity-80"
          >
            <BrandMark className="h-7 w-7 shrink-0" />
            <span className="text-[17px] font-bold tracking-[-0.03em]">
              OpenPot
            </span>
          </Link>
          {sessionLoaded && isSandbox && (
            <span className="hidden sm:inline-flex">
              <SandboxBadge />
            </span>
          )}
        </div>

        <Suspense fallback={<DesktopNav pathname={null} />}>
          <DesktopNavActive />
        </Suspense>

        <div className="flex items-center gap-2">
          <ThemeToggle />

          {wallet ? (
            <div className="relative" ref={dropdownRef}>
              <button
                type="button"
                aria-expanded={walletDropdownOpen}
                onClick={() => setWalletDropdownOpen((v) => !v)}
                className="btn-paper inline-flex min-h-9 shrink-0 items-center gap-2 whitespace-nowrap rounded-md px-3 py-1.5 font-mono text-[12px] font-medium"
                title={wallet}
              >
                <span className="h-2 w-2 rounded-full bg-emerald-ink" aria-hidden="true" />
                <span>{truncateAddress(wallet, 4, 4)}</span>
              </button>

              {walletDropdownOpen && (
                <div className="sheet absolute right-0 mt-2 w-60 rounded-lg p-1.5">
                  <div className="border-b border-dashed border-rule px-3 py-2">
                    <p className="font-mono text-[10px] tracking-[0.06em] text-ink-muted uppercase">
                      Solana session
                    </p>
                    <p
                      className="mt-0.5 truncate font-mono text-xs font-medium text-ink"
                      title={wallet}
                    >
                      {truncateAddress(wallet, 8, 6)}
                    </p>
                  </div>
                  <div className="mt-1 space-y-0.5">
                    <button
                      type="button"
                      onClick={() => void handleCopyWallet()}
                      className="flex min-h-9 w-full items-center gap-2 rounded-md px-3 py-2 text-left text-xs font-medium text-ink transition-colors hover:bg-paper-deep"
                    >
                      {copied ? (
                        <IconCheck className="h-3.5 w-3.5 text-emerald-ink" />
                      ) : (
                        <IconCopy className="h-3.5 w-3.5 text-ink-muted" />
                      )}
                      <span>{copied ? "Address copied" : "Copy full address"}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setWalletDropdownOpen(false);
                        void disconnectWallet();
                      }}
                      className="flex min-h-9 w-full items-center gap-2 rounded-md px-3 py-2 text-left text-xs font-medium text-coral-ink transition-colors hover:bg-coral-soft"
                    >
                      <IconX className="h-3.5 w-3.5" />
                      <span>Disconnect</span>
                    </button>
                  </div>
                </div>
              )}
            </div>
          ) : (
            <button
              type="button"
              disabled={connecting}
              onClick={() => void connectWallet()}
              className="btn-paper inline-flex min-h-9 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-md px-3 py-1.5 text-[13px] font-medium"
            >
              <IconWallet className="h-3.5 w-3.5 shrink-0 text-cobalt-text" />
              <span className="hidden sm:inline">
                {connecting ? "Signing..." : "Connect wallet"}
              </span>
              <span className="sm:hidden">
                {connecting ? "Signing..." : "Connect"}
              </span>
            </button>
          )}

          <Suspense fallback={<NewPotButton pathname={null} />}>
            <NewPotButtonActive />
          </Suspense>

          <button
            type="button"
            onClick={() => setMenuOpen((v) => !v)}
            className="btn-paper inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-md lg:hidden"
            aria-label="Toggle navigation menu"
            aria-expanded={menuOpen}
          >
            {menuOpen ? (
              <IconX className="h-4 w-4" />
            ) : (
              <IconMenu className="h-4 w-4" />
            )}
          </button>
        </div>
      </div>

      {authError && (
        <div className="border-t border-coral-border bg-coral-soft">
          <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-4 py-2 text-xs font-medium text-coral-ink sm:px-6 lg:px-8">
            <span>{authError}</span>
            <button
              type="button"
              onClick={clearAuthError}
              className="flex h-7 w-7 items-center justify-center rounded hover:bg-coral-soft"
              aria-label="Dismiss error"
            >
              <IconX className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      )}

      {menuOpen && (
        <nav
          aria-label="Mobile navigation"
          className="border-t-[1.5px] border-frame bg-sheet px-4 py-3 lg:hidden"
        >
          <div className="flex flex-col gap-1.5">
            <Suspense fallback={null}>
              <MobileNavLinks onClose={() => setMenuOpen(false)} />
            </Suspense>
            <Link
              href="/new"
              onClick={() => setMenuOpen(false)}
              className="btn-cobalt mt-1 inline-flex min-h-11 items-center justify-center gap-1.5 rounded-md px-3.5 py-2.5 text-sm font-semibold"
            >
              <IconPlus className="h-4 w-4" />
              <span>Create a pot</span>
            </Link>
            {sessionLoaded && isSandbox && (
              <div className="mt-1 px-3">
                <SandboxBadge />
              </div>
            )}
          </div>
        </nav>
      )}
    </header>
  );
}
