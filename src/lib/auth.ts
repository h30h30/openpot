import crypto from "node:crypto";
import { cookies } from "next/headers";
import bs58 from "bs58";
import nacl from "tweetnacl";

const COOKIE_NAME = "openpot_session";
const SESSION_TTL_SECONDS = 60 * 60 * 24 * 7; // 7 days

export interface SessionPayload {
  wallet?: string;
  demoPotSlugs?: string[];
  exp: number;
}

function getSessionSecret(): string {
  const secret = process.env.SESSION_SECRET;
  if (!secret || secret.length < 16) {
    throw new Error("Missing or weak SESSION_SECRET in environment.");
  }
  return secret;
}

function signPayload(encoded: string): string {
  return crypto
    .createHmac("sha256", getSessionSecret())
    .update(encoded)
    .digest("hex");
}

export function createSessionToken(payload: Omit<SessionPayload, "exp">): string {
  const full: SessionPayload = {
    ...payload,
    exp: Math.floor(Date.now() / 1000) + SESSION_TTL_SECONDS,
  };
  const encoded = Buffer.from(JSON.stringify(full), "utf8").toString("base64url");
  const sig = signPayload(encoded);
  return `${encoded}.${sig}`;
}

export function verifySessionToken(token: string | undefined): SessionPayload | null {
  if (!token) return null;
  const parts = token.split(".");
  if (parts.length !== 2) return null;

  const [encoded, sig] = parts;
  const expected = signPayload(encoded);
  const a = Buffer.from(expected, "utf8");
  const b = Buffer.from(sig, "utf8");
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
    return null;
  }

  try {
    const parsed = JSON.parse(
      Buffer.from(encoded, "base64url").toString("utf8"),
    ) as SessionPayload;
    if (!parsed.exp || parsed.exp < Math.floor(Date.now() / 1000)) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export async function getSession(): Promise<SessionPayload | null> {
  const store = await cookies();
  return verifySessionToken(store.get(COOKIE_NAME)?.value);
}

export async function setSession(
  payload: Omit<SessionPayload, "exp">,
): Promise<void> {
  const token = createSessionToken(payload);
  const store = await cookies();
  store.set(COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: SESSION_TTL_SECONDS,
  });
}

export async function addDemoPotAccess(slug: string): Promise<void> {
  const current = (await getSession()) ?? { exp: 0 };
  const existing = current.demoPotSlugs ?? [];
  const updated = existing.includes(slug) ? existing : [...existing, slug];
  await setSession({
    wallet: current.wallet,
    demoPotSlugs: updated,
  });
}

export function buildSignMessage(wallet: string, nonce: string): string {
  return [
    "Sign in to OpenPot to manage your shared virtual card.",
    `Wallet: ${wallet}`,
    `Nonce: ${nonce}`,
  ].join("\n");
}

export function verifySolanaWalletSignature(
  wallet: string,
  message: string,
  signatureBase58: string,
): boolean {
  try {
    const pubKeyBytes = bs58.decode(wallet);
    const sigBytes = bs58.decode(signatureBase58);
    if (pubKeyBytes.length !== 32 || sigBytes.length !== 64) {
      return false;
    }
    const messageBytes = new TextEncoder().encode(message);
    return nacl.sign.detached.verify(messageBytes, sigBytes, pubKeyBytes);
  } catch {
    return false;
  }
}

export function canManagePot(
  session: SessionPayload | null,
  pot: { slug: string; creator_wallet: string | null; is_sandbox: boolean },
): boolean {
  if (!session) return false;
  if (pot.creator_wallet && session.wallet === pot.creator_wallet) {
    return true;
  }
  if (pot.is_sandbox && session.demoPotSlugs?.includes(pot.slug)) {
    return true;
  }
  return false;
}