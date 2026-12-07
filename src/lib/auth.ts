import crypto from "node:crypto";
import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { getSql } from "./db";
import { AccountSummary, DEFAULT_READER_SETTINGS, ReaderSettings } from "./types";

const SESSION_COOKIE = "reader_session";
const SESSION_MAX_AGE = 60 * 60 * 24 * 30; // 30 days

function getSessionSecret(): string {
  const secret = process.env.SESSION_SECRET;
  if (secret && secret.length >= 16) return secret;
  if (process.env.NODE_ENV === "production") {
    throw new Error("SESSION_SECRET must be set in production.");
  }
  return crypto
    .createHash("sha256")
    .update(process.env.DATABASE_URL || "reader-dev-fallback-secret")
    .digest("hex");
}

export function hashPin(pin: string): { salt: string; hash: string } {
  const salt = crypto.randomBytes(16).toString("hex");
  const hash = crypto.scryptSync(pin, salt, 64).toString("hex");
  return { salt, hash };
}

export function verifyPin(pin: string, expectedHash: string, salt: string): boolean {
  const derived = crypto.scryptSync(pin, salt, 64);
  const expected = Buffer.from(expectedHash, "hex");
  if (derived.length !== expected.length) return false;
  return crypto.timingSafeEqual(derived, expected);
}

export function signSessionToken(accountId: string): string {
  const exp = Math.floor(Date.now() / 1000) + SESSION_MAX_AGE;
  const payload = `${accountId}.${exp}`;
  const sig = crypto
    .createHmac("sha256", getSessionSecret())
    .update(payload)
    .digest("base64url");
  return `${payload}.${sig}`;
}

export function verifySessionToken(token: string): string | null {
  const parts = token.split(".");
  if (parts.length !== 3) return null;
  const [accountId, expStr, sig] = parts;
  const exp = Number(expStr);
  if (!accountId || !Number.isFinite(exp) || exp < Math.floor(Date.now() / 1000)) {
    return null;
  }
  const payload = `${accountId}.${expStr}`;
  const expectedSig = crypto
    .createHmac("sha256", getSessionSecret())
    .update(payload)
    .digest("base64url");

  const sigBuf = Buffer.from(sig);
  const expBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expBuf.length) return null;
  if (!crypto.timingSafeEqual(sigBuf, expBuf)) return null;
  return accountId;
}

export function attachSessionCookie(res: NextResponse, accountId: string) {
  const token = signSessionToken(accountId);
  res.cookies.set(SESSION_COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: SESSION_MAX_AGE,
  });
}

export function clearSessionCookie(res: NextResponse) {
  res.cookies.set(SESSION_COOKIE, "", {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 0,
  });
}

export async function getSessionAccount(): Promise<AccountSummary | null> {
  const cookieStore = await cookies();
  const token = cookieStore.get(SESSION_COOKIE)?.value;
  if (!token) return null;

  const accountId = verifySessionToken(token);
  if (!accountId) return null;

  const sql = getSql();
  const rows = await sql<
    Array<{ id: string; display_name: string; settings: Partial<ReaderSettings> | null }>
  >`
    SELECT id, display_name, settings
    FROM public.reader_accounts
    WHERE id = ${accountId}
    LIMIT 1
  `;

  if (rows.length === 0) return null;
  const row = rows[0];
  return {
    id: row.id,
    displayName: row.display_name,
    settings: { ...DEFAULT_READER_SETTINGS, ...(row.settings ?? {}) },
  };
}
