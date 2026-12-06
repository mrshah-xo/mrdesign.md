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

export const OWNER_COOKIE = 'mrdesign_owner';

const TOKEN_PATTERN = /^[A-Za-z0-9_-]{16,64}$/;
const ONE_YEAR_S = 60 * 60 * 24 * 365;

/** The caller's owner token, or null when the request carries none. */
export function ownerFromRequest(req: NextRequest): string | null {
  const token = req.cookies.get(OWNER_COOKIE)?.value ?? null;
  return token && TOKEN_PATTERN.test(token) ? token : null;
}

/**
 * Read the caller's owner token, minting a fresh one when the request
 * has none (or a malformed one). Routes attach `issuedCookie` (a raw
 * set-cookie value, null when the cookie already existed) to their
 * JSON response so the very first visit also gets the cookie.
 */
export function getOrCreateOwnerToken(req: NextRequest): {
  token: string;
  issuedCookie: string | null;
} {
  const existing = ownerFromRequest(req);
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
