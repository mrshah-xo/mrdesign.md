// ============================================================
// Anonymous project ownership.
//
// Every visitor gets an opaque owner token in an httpOnly cookie.
// Projects are stamped with the token at creation time and every
// read/write filters by it - strangers can no longer list, open,
// export or delete each other's projects (the review's #1 finding).
//
// The token is 24 random bytes (base64url, 32 chars) minted on
// first contact and never expires server-side; the cookie keeps it
// for a year. No accounts, no PII - the token IS the identity.
// ============================================================

import { randomBytes } from 'crypto';
import type { NextRequest } from 'next/server';
import { db } from '@/lib/db';
import { withSchemaRetry } from './ensure-schema';
import { apiOwnerTokenForLicense, verifyLicenseKey } from './license';

export const OWNER_COOKIE = 'mrdesign_owner';

/**
 * Thrown when the caller PRESENTS a license key (`Authorization: Bearer
 * MRD-...`) and the key is malformed, forged or expired. A request with no
 * credentials at all gets a fresh anonymous identity as always - but a
 * presented-and-bad key must fail loudly (401 at the route), never silently
 * mint a junk anonymous owner per request.
 */
export class InvalidLicenseError extends Error {
  constructor(message = 'That license key is not valid (bad signature or expired)') {
    super(message);
    this.name = 'InvalidLicenseError';
  }
}

export function isInvalidLicenseError(err: unknown): boolean {
  return err instanceof InvalidLicenseError;
}

const TOKEN_PATTERN = /^[A-Za-z0-9_-]{16,64}$/;
const ONE_YEAR_S = 60 * 60 * 24 * 365;

/**
 * License keys double as API credentials: MCP / REST callers send
 * `Authorization: Bearer MRD-...` instead of a browser cookie. Each
 * verified key resolves to the owner token it was activated with; a
 * never-activated key deterministically maps to its own API identity
 * (apiOwnerTokenForLicense) so pure-API users keep one stable bucket.
 * Lookups are cached for a minute - the mapping only changes on
 * activation, and a stale minute is harmless.
 */
const LICENSE_CACHE = new Map<string, { token: string; at: number }>();
const LICENSE_CACHE_TTL_MS = 60_000;

function bearerLicense(req: NextRequest): string | null {
  const header = req.headers.get('authorization') || '';
  const m = /^Bearer\s+(MRD-[A-Za-z0-9_.-]+)$/i.exec(header.trim());
  return m ? m[1] : null;
}

async function licenseOwnerToken(req: NextRequest): Promise<string | null> {
  const key = bearerLicense(req);
  if (!key) return null;
  const license = verifyLicenseKey(key);
  if (!license) throw new InvalidLicenseError();

  const cached = LICENSE_CACHE.get(key);
  if (cached && Date.now() - cached.at < LICENSE_CACHE_TTL_MS) return cached.token;

  let token: string;
  try {
    const bound = await withSchemaRetry(() =>
      db.ownerBilling.findUnique({ where: { licenseKey: license.raw }, select: { ownerToken: true } }),
    );
    token = bound?.ownerToken || apiOwnerTokenForLicense(license);
  } catch {
    // Schema not healed yet - the deterministic API identity still works.
    token = apiOwnerTokenForLicense(license);
  }
  LICENSE_CACHE.set(key, { token, at: Date.now() });
  if (LICENSE_CACHE.size > 1000) LICENSE_CACHE.clear();
  return token;
}

/**
 * The caller's owner token, or null when the request carries none.
 * Browsers: the mrdesign_owner cookie. API/MCP callers: a verified
 * license key in the Authorization header. A malformed cookie falls
 * through to the license channel, never the other way around.
 */
export function ownerFromRequest(req: NextRequest): string | null {
  const token = req.cookies.get(OWNER_COOKIE)?.value ?? null;
  return token && TOKEN_PATTERN.test(token) ? token : null;
}

async function resolveOwner(req: NextRequest): Promise<string | null> {
  const cookieToken = ownerFromRequest(req);
  if (cookieToken) return cookieToken;
  return licenseOwnerToken(req);
}

/**
 * Read the caller's owner token, minting a fresh one when the request
 * has none (or a malformed one). A verified license key in the
 * Authorization header resolves to its owner identity and no cookie is
 * issued (API callers re-send the key on every request). Routes attach
 * `issuedCookie` (a raw set-cookie value, null when the cookie already
 * existed) to their JSON response so the very first visit also gets the
 * cookie.
 */
export async function getOrCreateOwnerToken(req: NextRequest): Promise<{
  token: string;
  issuedCookie: string | null;
}> {
  const existing = await resolveOwner(req);
  if (existing) return { token: existing, issuedCookie: null };
  const token = randomBytes(24).toString('base64url');
  const attrs = [
    `${OWNER_COOKIE}=${token}`,
    'Path=/',
    'HttpOnly',
    'SameSite=Lax',
    `Max-Age=${ONE_YEAR_S}`,
    ...(process.env.NODE_ENV === 'production' ? ['Secure'] : []),
  ].join('; ');
  return { token, issuedCookie: attrs };
}

/**
 * True when the given project row belongs to the caller. Rows created
 * before ownership shipped have ownerToken null - they belong to no one,
 * are invisible in every listing, and return 404 on direct access.
 */
export function ownsProject(projectOwnerToken: string | null, callerToken: string | null): boolean {
  return !!callerToken && !!projectOwnerToken && projectOwnerToken === callerToken;
}
