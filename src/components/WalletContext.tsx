"use client";

import bs58 from "bs58";
import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from "react";
import { IconExternal, IconFlask, IconWallet, IconX } from "@/components/Icons";
import type { AuthSessionResponse } from "@/components/types";

interface SolanaPublicKeyLike {
  toString: () => string;
  toBase58?: () => string;
}

interface SolanaProvider {
  isPhantom?: boolean;
  isSolflare?: boolean;
  publicKey?: SolanaPublicKeyLike | null;
  connect: () => Promise<{ publicKey?: SolanaPublicKeyLike } | void>;
  disconnect?: () => Promise<void>;
  signMessage: (
    message: Uint8Array,
    display?: string,
  ) => Promise<{ signature: Uint8Array } | Uint8Array>;
}

declare global {
  interface Window {
    phantom?: {
      solana?: SolanaProvider;
    };
    solana?: SolanaProvider;
    solflare?: SolanaProvider;
  }
}

interface WalletContextValue {
  wallet: string | null;
  demoPotSlugs: string[];
  isSandbox: boolean;
  sessionLoaded: boolean;
  connecting: boolean;
  authError: string | null;
  clearAuthError: () => void;
  connectWallet: () => Promise<string | null>;
  disconnectWallet: () => Promise<void>;
  refreshSession: () => Promise<AuthSessionResponse | null>;
}

const WalletContext = createContext<WalletContextValue | null>(null);

function getInjectedSolanaProvider(): SolanaProvider | null {
  if (typeof window === "undefined") return null;
  return window.phantom?.solana || window.solana || window.solflare || null;
}

export function WalletProvider({ children }: { children: React.ReactNode }) {
  const [wallet, setWallet] = useState<string | null>(null);
  const [demoPotSlugs, setDemoPotSlugs] = useState<string[]>([]);
  const [isSandbox, setIsSandbox] = useState<boolean>(false);
  const [sessionLoaded, setSessionLoaded] = useState<boolean>(false);
  const [connecting, setConnecting] = useState<boolean>(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [showNoWalletModal, setShowNoWalletModal] = useState<boolean>(false);
  const dialogRef = useRef<HTMLDialogElement>(null);
  const triggerRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (showNoWalletModal) {
      triggerRef.current = document.activeElement as HTMLElement | null;
      if (!dialog.open) {
        dialog.showModal();
      }
    } else if (dialog.open) {
      dialog.close();
      triggerRef.current?.focus();
    }
  }, [showNoWalletModal]);

  const refreshSession = useCallback(async () => {
    try {
      const res = await fetch("/api/auth/verify", { cache: "no-store" });
      if (!res.ok) return null;
      const data = (await res.json()) as AuthSessionResponse;
      setWallet(data.wallet ?? null);
      setDemoPotSlugs(data.demo_pot_slugs ?? []);
      setIsSandbox(Boolean(data.is_sandbox));
      return data;
    } catch {
      return null;
    } finally {
      setSessionLoaded(true);
    }
  }, []);

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const res = await fetch("/api/auth/verify", { cache: "no-store" });
        if (!res.ok) return;
        const data = (await res.json()) as AuthSessionResponse;
        if (!active) return;
        setWallet(data.wallet ?? null);
        setDemoPotSlugs(data.demo_pot_slugs ?? []);
        setIsSandbox(Boolean(data.is_sandbox));
      } catch {
        // Keep defaults on error
      } finally {
        if (active) setSessionLoaded(true);
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  const clearAuthError = useCallback(() => {
    setAuthError(null);
  }, []);

  const connectWallet = useCallback(async (): Promise<string | null> => {
    setAuthError(null);
    const provider = getInjectedSolanaProvider();
    if (!provider) {
      setShowNoWalletModal(true);
      return null;
    }

    setConnecting(true);
    try {
      const connectRes = await provider.connect();
      const pubKey =
        (connectRes && "publicKey" in connectRes
          ? connectRes.publicKey
          : null) ?? provider.publicKey;
      const address = pubKey?.toBase58
        ? pubKey.toBase58()
        : pubKey?.toString();

      if (!address) {
        throw new Error("Wallet did not return a Solana address.");
      }

      const nonceRes = await fetch("/api/auth/nonce", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ wallet: address }),
      });
      const nonceData = (await nonceRes.json()) as {
        nonce?: string;
        message?: string;
        error?: string;
      };
      if (!nonceRes.ok || !nonceData.nonce || !nonceData.message) {
        throw new Error(nonceData.error || "Could not start wallet sign-in.");
      }

      const messageBytes = new TextEncoder().encode(nonceData.message);
      const signed = await provider.signMessage(messageBytes, "utf8");
      const signatureBytes =
        signed instanceof Uint8Array ? signed : signed.signature;

      if (!signatureBytes || signatureBytes.length === 0) {
        throw new Error("Wallet returned an empty signature.");
      }

      const signature = bs58.encode(signatureBytes);

      const verifyRes = await fetch("/api/auth/verify", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          wallet: address,
          nonce: nonceData.nonce,
          signature,
        }),
      });
      const verifyData = (await verifyRes.json()) as {
        ok?: boolean;
        wallet?: string;
        error?: string;
      };
      if (!verifyRes.ok || !verifyData.wallet) {
        throw new Error(verifyData.error || "Signature verification failed.");
      }

      setWallet(verifyData.wallet);
      await refreshSession();
      return verifyData.wallet;
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : "Wallet connection failed.";
      if (msg.toLowerCase().includes("reject")) {
        setAuthError("Signature request was canceled in your wallet.");
      } else {
        setAuthError(msg);
      }
      return null;
    } finally {
      setConnecting(false);
    }
  }, [refreshSession]);

  const disconnectWallet = useCallback(async () => {
    setAuthError(null);
    try {
      await fetch("/api/auth/verify", { method: "DELETE" });
    } catch {
      // Clear local state regardless
    }
    try {
      const provider = getInjectedSolanaProvider();
      await provider?.disconnect?.();
    } catch {
      // Ignore provider disconnect errors
    }
    setWallet(null);
    setDemoPotSlugs([]);
    await refreshSession();
  }, [refreshSession]);

  return (
    <WalletContext.Provider
      value={{
        wallet,
        demoPotSlugs,
        isSandbox,
        sessionLoaded,
        connecting,
        authError,
        clearAuthError,
        connectWallet,
        disconnectWallet,
        refreshSession,
      }}
    >
      {children}

      <dialog
        ref={dialogRef}
        className="openpot-dialog"
        aria-labelledby="wallet-modal-title"
        onClose={() => {
          setShowNoWalletModal(false);
          triggerRef.current?.focus();
        }}
        onClick={(e) => {
          if (e.target === dialogRef.current) {
            setShowNoWalletModal(false);
          }
        }}
      >
        <div className="sheet relative rounded-xl p-6">
          <button
            type="button"
            onClick={() => setShowNoWalletModal(false)}
            className="absolute right-3 top-3 flex h-9 w-9 items-center justify-center rounded-md border border-transparent text-ink-secondary transition-colors hover:border-frame hover:bg-paper-deep hover:text-ink"
            aria-label="Close wallet dialog"
          >
            <IconX className="h-4 w-4" />
          </button>

          <div className="mb-4 flex h-10 w-10 items-center justify-center rounded-lg border-[1.5px] border-frame bg-cobalt-soft text-cobalt-text">
            <IconWallet className="h-5 w-5" />
          </div>

          <h2
            id="wallet-modal-title"
            className="text-xl font-bold tracking-[-0.02em] text-ink"
          >
            No Solana wallet detected
          </h2>
          <p className="mt-2 text-sm leading-relaxed text-ink-secondary">
            Install Phantom or Solflare to sign in and create live shared pots.
            Viewing public ledgers and contributing USDC does not require
            signing in.
          </p>

          <div className="mt-5 grid gap-2.5 sm:grid-cols-2">
            <a
              href="https://phantom.app/"
              target="_blank"
              rel="noopener noreferrer"
              className="btn-paper flex min-h-11 items-center justify-between rounded-md px-4 py-2.5 text-sm font-semibold"
            >
              <span>Phantom</span>
              <IconExternal className="h-3.5 w-3.5 text-ink-muted" />
            </a>
            <a
              href="https://solflare.com/"
              target="_blank"
              rel="noopener noreferrer"
              className="btn-paper flex min-h-11 items-center justify-between rounded-md px-4 py-2.5 text-sm font-semibold"
            >
              <span>Solflare</span>
              <IconExternal className="h-3.5 w-3.5 text-ink-muted" />
            </a>
          </div>

          {isSandbox && (
            <div className="mt-4 flex items-start gap-2.5 rounded-md border border-amber-border bg-amber-soft px-3.5 py-3 text-xs leading-relaxed text-amber-ink">
              <IconFlask className="mt-0.5 h-3.5 w-3.5 shrink-0" />
              <span>
                Sandbox mode is active. You can open a demo pot from the home
                page or Create pot page without a wallet.
              </span>
            </div>
          )}
        </div>
      </dialog>
    </WalletContext.Provider>
  );
}

export function useWallet(): WalletContextValue {
  const ctx = useContext(WalletContext);
  if (!ctx) {
    throw new Error("useWallet must be used inside WalletProvider");
  }
  return ctx;
}
