// ============================================================
// Offline-verifiable license keys.
//
// MrDesign.md has no accounts - identity is an anonymous owner
// token (see owner.ts) - so paid plans are sold as license keys
// the buyer can activate in any browser. A key is a signed JSON
// payload:
//
//   MRD-<payload_b64url>.<sig_b64url>
//   payload = { p: "pro" | "studio", iat, exp, n }
//
// The signature is HMAC-SHA256 over the exact payload string with
// the billing secret, so the server can verify keys with zero
// third-party dependencies and no network calls. Keys are minted
// offline with scripts/make-license.mjs (sell them through any
// checkout - Gumroad, Lemon Squeezy, Stripe payment links - and
// paste the generated keys into the delivery email).
//
// Secret resolution: MRDESIGN_BILLING_SECRET env var wins; without
// it the secret lives in `.billing-secret` next to package.json
// (gitignored, auto-created on first use) so a dev server can
// verify its own keys out of the box. In real deployments ALWAYS
// set the env var - a secret file on a server disk is only as safe
// as that disk.
// ============================================================

import { createHmac, randomBytes, timingSafeEqual } from 'crypto';
import { existsSync, readFileSync, writeFileSync } from 'fs';
import { join } from 'path';

export type PaidPlan = 'pro' | 'studio';

export interface LicensePayload {
  p: PaidPlan;
  iat: number;
  exp: number; // unix seconds, 0 = never expires
  n: string; // nonce, makes every key unique
}

const KEY_PREFIX = 'MRD-';

let cachedSecret: string | null = null;

/** The billing secret (env wins, else .billing-secret beside package.json). */
export function billingSecret(): string {
  if (cachedSecret) return cachedSecret;
  const fromEnv = process.env.MRDESIGN_BILLING_SECRET;
  if (fromEnv && fromEnv.trim()) {
    cachedSecret = fromEnv.trim();
    return cachedSecret;
  }
  const file = join(process.cwd(), '.billing-secret');
  try {
    const fromFile = readFileSync(file, 'utf8').trim();
    if (fromFile) {
      cachedSecret = fromFile;
      return cachedSecret;
    }
  } catch {
    /* missing - generate below */
  }
  const generated = randomBytes(32).toString('hex');
  try {
    writeFileSync(file, generated + '\n', { mode: 0o600 });
  } catch {
    // Read-only FS (rare): fall back to an ephemeral secret. Keys minted
    // by scripts/make-license.mjs with the same env/file would not match
    // a re-generated ephemeral secret after restart, so deployments are
    // expected to set MRDESIGN_BILLING_SECRET explicitly.
  }
  cachedSecret = generated;
  return cachedSecret;
}

function b64url(input: Buffer | string): string {
  return Buffer.from(input).toString('base64url');
}

/** Constant-time HMAC comparison. */
function sigMatches(payloadB64: string, sigB64: string): boolean {
  const expected = createHmac('sha256', billingSecret()).update(payloadB64).digest();
  let provided: Buffer;
  try {
    provided = Buffer.from(sigB64, 'base64url');
  } catch {
    return false;
  }
  if (provided.length !== expected.length) return false;
  return timingSafeEqual(provided, expected);
}

/** Mint `count` license keys for `plan`. Used by scripts/make-license.mjs. */
export function mintLicenseKeys(plan: PaidPlan, count: number, daysValid: number): string[] {
  const keys: string[] = [];
  const now = Math.floor(Date.now() / 1000);
  for (let i = 0; i < count; i++) {
    const payload: LicensePayload = {
      p: plan,
      iat: now,
      exp: daysValid > 0 ? now + daysValid * 86400 : 0,
      n: randomBytes(6).toString('base64url'),
    };
    const payloadB64 = b64url(JSON.stringify(payload));
    const sig = b64url(createHmac('sha256', billingSecret()).update(payloadB64).digest());
    keys.push(`${KEY_PREFIX}${payloadB64}.${sig}`);
  }
  return keys;
}

export interface VerifiedLicense extends LicensePayload {
  /** The exact signed payload string - the stable identity for lookups. */
  raw: string;
}

export type LicenseRejectReason =
  | 'malformed' // not the MRD-<payload>.<sig> shape at all
  | 'bad-signature' // well-formed, but signed with a DIFFERENT billing secret (or forged)
  | 'expired'; // correctly signed, past its exp

export interface LicenseVerifyResult {
  license: VerifiedLicense | null;
  reason?: LicenseRejectReason;
  /** ISO timestamp of the expiry, present only for reason 'expired'. */
  expiredAt?: string;
}

/**
 * Verify a presented key and report WHY it failed, so the activation
 * UI can give the holder an actionable message (the common real-world
 * case: the key was minted on a machine/deployment holding a different
 * billing secret than the one verifying it).
 */
export function verifyLicenseKeyDetailed(key: string): LicenseVerifyResult {
  const trimmed = (key || '').trim();
  if (!trimmed.startsWith(KEY_PREFIX)) return { license: null, reason: 'malformed' };
  const rest = trimmed.slice(KEY_PREFIX.length);
  const dot = rest.indexOf('.');
  if (dot <= 0 || dot === rest.length - 1) return { license: null, reason: 'malformed' };
  const payloadB64 = rest.slice(0, dot);
  const sigB64 = rest.slice(dot + 1);
  if (!sigMatches(payloadB64, sigB64)) return { license: null, reason: 'bad-signature' };

  let payload: LicensePayload;
  try {
    const decoded = JSON.parse(Buffer.from(payloadB64, 'base64url').toString('utf8')) as LicensePayload;
    if ((decoded.p !== 'pro' && decoded.p !== 'studio') || typeof decoded.exp !== 'number') {
      return { license: null, reason: 'malformed' };
    }
    payload = decoded;
  } catch {
    return { license: null, reason: 'malformed' };
  }
  if (payload.exp > 0 && payload.exp * 1000 < Date.now()) {
    return { license: null, reason: 'expired', expiredAt: new Date(payload.exp * 1000).toISOString() };
  }
  return { license: { ...payload, raw: payloadB64 } };
}

/**
 * Verify a presented key. Returns the decoded payload with its raw
 * signed string, or null when the key is malformed, forged or expired.
 */
export function verifyLicenseKey(key: string): VerifiedLicense | null {
  return verifyLicenseKeyDetailed(key).license;
}

/**
 * Stable owner identity for API-only use of a license (MCP / REST
 * callers that never open a browser). Deterministic from the signed
 * payload + secret, so the same key always maps to the same project
 * identity without any binding step.
 */
export function apiOwnerTokenForLicense(license: VerifiedLicense): string {
  return createHmac('sha256', billingSecret()).update('api-owner|' + license.raw).digest('base64url').slice(0, 32);
}

/** "pro" / "studio" - or null when the string is not a plan name. */
export function paidPlanOrNull(value: string): PaidPlan | null {
  return value === 'pro' || value === 'studio' ? value : null;
}
