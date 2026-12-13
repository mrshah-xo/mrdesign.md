// ============================================================
// POST /api/license/activate - bind a purchased license key to the
// caller's anonymous owner identity.
//
// License keys are HMAC-signed payloads minted offline with
// scripts/make-license.mjs (sellable through any checkout). This
// route verifies the signature locally (no third-party call), then
// binds the key to the caller's owner token:
//   - the browser flow: the mrdesign_owner cookie (minted on first
//     visit like everywhere else)
//   - the API/MCP flow: the key already IS the identity via
//     owner.ts; activation pins it to a stable bound token
//
// A key already bound to a different owner is rejected (409) so a
// leaked key cannot be re-bound by a second buyer. Re-activating in
// the same browser is idempotent.
// ============================================================

import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { withSchemaRetry } from '@/lib/server/ensure-schema';
import { isInvalidLicenseError, getOrCreateOwnerToken } from '@/lib/server/owner';
import { rateLimit } from '@/lib/server/rate-limit';
import { verifyLicenseKey } from '@/lib/server/license';

export const runtime = 'nodejs';

const ACTIVATE_LIMIT = 10; // per hour - typo-proofing, not anti-bruteforce

export async function POST(req: NextRequest) {
  try {
    const limited = rateLimit(req, 'license.activate', ACTIVATE_LIMIT);
    if (limited) {
      return NextResponse.json({ ok: false, error: limited }, { status: 429 });
    }

    const body = (await req.json().catch(() => null)) as { key?: string } | null;
    const key = typeof body?.key === 'string' ? body.key.trim() : '';
    if (!key) {
      return NextResponse.json({ ok: false, error: 'License key is required' }, { status: 400 });
    }

    const license = verifyLicenseKey(key);
    if (!license) {
      return NextResponse.json(
        { ok: false, error: 'That license key is not valid (bad signature or expired)' },
        { status: 400 },
      );
    }

    const { token, issuedCookie } = await getOrCreateOwnerToken(req);

    // Reject double-binding: the key belongs to whoever activated it first.
    const bound = await withSchemaRetry(() =>
      db.ownerBilling.findFirst({ where: { licenseKey: license.raw }, select: { ownerToken: true } }),
    );
    if (bound && bound.ownerToken !== token) {
      const res = NextResponse.json(
        { ok: false, error: 'This license key is already activated in another browser' },
        { status: 409 },
      );
      if (issuedCookie) res.headers.set('set-cookie', issuedCookie);
      return res;
    }

    await withSchemaRetry(() =>
      db.ownerBilling.upsert({
        where: { ownerToken: token },
        update: { licenseKey: license.raw, licensePlan: license.p, activatedAt: new Date() },
        create: {
          ownerToken: token,
          plan: 'free',
          licenseKey: license.raw,
          licensePlan: license.p,
          activatedAt: new Date(),
          monthStamp: new Date().toISOString().slice(0, 7),
        },
      }),
    );

    const response = NextResponse.json({
      ok: true,
      data: { plan: license.p, validUntil: license.exp > 0 ? license.exp * 1000 : null },
    });
    if (issuedCookie) response.headers.set('set-cookie', issuedCookie);
    return response;
  } catch (err) {
    if (isInvalidLicenseError(err)) {
      return NextResponse.json({ ok: false, error: (err as Error).message }, { status: 401 });
    }
    console.error('POST /api/license/activate failed:', err);
    return NextResponse.json({ ok: false, error: 'Could not activate the license key' }, { status: 500 });
  }
}
