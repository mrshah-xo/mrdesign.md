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
import { verifyLicenseKeyDetailed } from '@/lib/server/license';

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

    // Rejections explain themselves: the overwhelmingly common real-world
    // failure is a key minted on a machine holding a DIFFERENT billing
    // secret than this deployment (a fresh clone auto-generates its own
    // .billing-secret) - so that message tells the holder exactly how to
    // get keys that activate here.
    const result = verifyLicenseKeyDetailed(key);
    if (!result.license) {
      const message =
        result.reason === 'expired'
          ? `This license key expired on ${result.expiredAt?.slice(0, 10) ?? 'an earlier date'}.`
          : result.reason === 'bad-signature'
            ? 'This key was not minted for this deployment (signing-secret mismatch). A key only verifies where the same MRDESIGN_BILLING_SECRET (or .billing-secret file) exists as on the machine that minted it. To get keys that activate here, run this on the machine that serves the app: node scripts/make-license.mjs --plan pro'
            : "That doesn't look like a license key - expected the MRD-<payload>.<signature> shape printed by scripts/make-license.mjs.";
      return NextResponse.json({ ok: false, error: message }, { status: 400 });
    }
    const license = result.license;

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
