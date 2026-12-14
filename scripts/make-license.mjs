#!/usr/bin/env node
// ============================================================
// License key minter + verifier for MrDesign.md (zero dependencies).
//
// Mint keys to sell (Gumroad, Lemon Squeezy, Stripe payment links,
// direct invoices - any checkout), then the buyer activates them in
// the app (/pricing) or uses them directly as API credentials:
//
//   node scripts/make-license.mjs --plan pro --count 5
//   node scripts/make-license.mjs --plan studio --count 1 --days 365
//   node scripts/make-license.mjs --verify "MRD-xxxx.yyyy"
//
// Keys default to ONE YEAR of validity (--days 365). A $12 key that
// never expires is a lifetime Pro sale by accident - pick the term
// deliberately: --days 31 for monthly keys, --days 0 only when you
// truly mean a lifetime grant.
//
// The signing secret resolves in the same order the server uses:
//   1. MRDESIGN_BILLING_SECRET in the environment
//   2. MRDESIGN_BILLING_SECRET in .env.local, then .env (what Next.js
//      loads for `next dev` / `next start`)
//   3. the .billing-secret file beside package.json (created on first
//      use, gitignored)
// Keys ONLY verify on a deployment holding that same secret, so mint
// keys on the machine that runs the app that will accept them. Minting
// on a different machine (or a fresh clone) produces keys the app
// rejects with a signing-secret mismatch.
//
// Key shape: MRD-<payload_b64url>.<hmac_b64url>
//   payload = { p: "pro"|"studio", iat, exp, n }   exp 0 = never
// ============================================================

import { createHmac, randomBytes, timingSafeEqual } from 'crypto';
import { existsSync, readFileSync, writeFileSync } from 'fs';
import { join, resolve } from 'path';

const args = process.argv.slice(2);

function argOf(flag) {
  const idx = args.indexOf(flag);
  return idx >= 0 ? args[idx + 1] : undefined;
}

const REPO_ROOT = resolve(new URL('.', import.meta.url).pathname, '..');
const SECRET_FILE = join(REPO_ROOT, '.billing-secret');

// Minimal .env reader (no dependencies): NAME=VALUE lines, optional
// quotes/export prefix, comments and blanks skipped. Returns the first
// file that defines the name - .env.local before .env, matching
// Next.js precedence so the minter agrees with `next dev`.
function envFileValue(name) {
  for (const file of ['.env.local', '.env']) {
    const path = join(REPO_ROOT, file);
    if (!existsSync(path)) continue;
    for (const line of readFileSync(path, 'utf8').split(/\r?\n/)) {
      const m = /^\s*(?:export\s+)?([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*?)\s*$/.exec(line);
      if (!m || m[1] !== name || !m[2]) continue;
      let value = m[2];
      if ((value.startsWith('"') && value.endsWith('"')) || (value.startsWith("'") && value.endsWith("'"))) {
        value = value.slice(1, -1);
      }
      if (value) return { value, file };
    }
  }
  return null;
}

function billingSecret() {
  const fromEnv = process.env.MRDESIGN_BILLING_SECRET;
  if (fromEnv && fromEnv.trim()) return { secret: fromEnv.trim(), source: 'MRDESIGN_BILLING_SECRET (environment)' };
  const fromEnvFile = envFileValue('MRDESIGN_BILLING_SECRET');
  if (fromEnvFile) return { secret: fromEnvFile.value, source: `MRDESIGN_BILLING_SECRET (${fromEnvFile.file})` };
  if (existsSync(SECRET_FILE)) {
    const fromFile = readFileSync(SECRET_FILE, 'utf8').trim();
    if (fromFile) return { secret: fromFile, source: '.billing-secret file' };
  }
  // Same fallback as the server: create the file once, use it forever.
  const generated = randomBytes(32).toString('hex');
  writeFileSync(SECRET_FILE, generated + '\n', { mode: 0o600 });
  return { secret: generated, source: `.billing-secret file (newly generated at ${SECRET_FILE})` };
}

let resolvedSecret = null;

function secret() {
  if (!resolvedSecret) resolvedSecret = billingSecret();
  return resolvedSecret;
}

function sign(payloadB64) {
  return createHmac('sha256', secret().secret).update(payloadB64).digest('base64url');
}

function mint(plan, days) {
  const now = Math.floor(Date.now() / 1000);
  const payload = {
    p: plan,
    iat: now,
    exp: days > 0 ? now + days * 86400 : 0,
    n: randomBytes(6).toString('base64url'),
  };
  const payloadB64 = Buffer.from(JSON.stringify(payload)).toString('base64url');
  return `MRD-${payloadB64}.${sign(payloadB64)}`;
}

function verify(key) {
  const trimmed = String(key || '').trim();
  const m = /^MRD-([A-Za-z0-9_-]+)\.([A-Za-z0-9_-]+)$/.exec(trimmed);
  if (!m) return { valid: false, reason: 'malformed key' };
  const [_, payloadB64, sig] = m;
  const expected = Buffer.from(sign(payloadB64), 'utf8');
  const provided = Buffer.from(sig, 'utf8');
  if (provided.length !== expected.length || !timingSafeEqual(provided, expected)) {
    return { valid: false, reason: 'bad signature (wrong secret?)' };
  }
  let payload;
  try {
    payload = JSON.parse(Buffer.from(payloadB64, 'base64url').toString('utf8'));
  } catch {
    return { valid: false, reason: 'undecodable payload' };
  }
  if (payload.exp > 0 && payload.exp * 1000 < Date.now()) {
    return { valid: false, reason: `expired ${new Date(payload.exp * 1000).toISOString()}` };
  }
  return { valid: true, plan: payload.p, issued: new Date(payload.iat * 1000).toISOString(), expires: payload.exp > 0 ? new Date(payload.exp * 1000).toISOString() : 'never' };
}

// ---------- CLI ----------

const verifyTarget = argOf('--verify');

// Make mismatches visible before anyone wastes a key: which secret is
// signing (mint) or checking (verify), and the consequence of it.
console.error(`[make-license] secret in use: ${secret().source}`);
console.error('[make-license] keys verify only where that same secret exists (the machine that runs the app)');

if (verifyTarget) {
  const result = verify(verifyTarget);
  console.log(JSON.stringify(result, null, 2));
  process.exit(result.valid ? 0 : 1);
}

const plan = (argOf('--plan') || '').toLowerCase();
const count = Math.max(1, Math.min(100, parseInt(argOf('--count') || '1', 10)));
const days = parseInt(argOf('--days') || '365', 10); // default 365; 0 = explicit lifetime

if (plan !== 'pro' && plan !== 'studio') {
  console.error('usage: node scripts/make-license.mjs --plan pro|studio [--count N] [--days N]  (default 365; 0 = lifetime)');
  console.error('       node scripts/make-license.mjs --verify "MRD-..."');
  process.exit(1);
}

for (let i = 0; i < count; i++) {
  console.log(mint(plan, days));
}

// Term report on stderr - stdout stays keys-only so piping/looping
// over minted keys keeps working.
if (days > 0) {
  const until = new Date(Date.now() + days * 86400 * 1000).toISOString().slice(0, 10);
  console.error(`[make-license] ${count} ${plan} key(s) minted, valid ${days} days (until ${until}). Pass --days 0 only for a deliberate lifetime grant.`);
} else {
  console.error(`[make-license] ${count} ${plan} key(s) minted, NEVER expiring (explicit lifetime via --days 0).`);
}
