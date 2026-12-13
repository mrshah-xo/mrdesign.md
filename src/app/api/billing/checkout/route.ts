// ============================================================
// POST /api/billing/checkout - start a Stripe Checkout session for
// a paid plan.
//
// Zero SDKs: the session is one form-encoded POST to api.stripe.com
// with the secret key from the environment. Everything is gated on
// server env vars, so a server without Stripe configured answers a
// graceful { configured: false } and points the buyer at license
// keys instead - the monetization works on BOTH channels out of the
// box:
//
//   STRIPE_SECRET_KEY          sk_live_... / sk_test_...
//   MRDESIGN_STRIPE_PRICE_PRO     price_... recurring ($12/mo)
//   MRDESIGN_STRIPE_PRICE_STUDIO price_... recurring ($49/mo)
//   MRDESIGN_PUBLIC_URL        https base URL for success/cancel
//                              redirects (falls back to the request
//                              origin)
//
// The caller's owner token travels in checkout session metadata so
// the webhook can flip the plan without any account system.
// ============================================================

import { NextRequest, NextResponse } from 'next/server';
import { isInvalidLicenseError, getOrCreateOwnerToken } from '@/lib/server/owner';
import { paidPlanOrNull } from '@/lib/server/license';

export const runtime = 'nodejs';

function publicOrigin(req: NextRequest): string {
  const configured = process.env.MRDESIGN_PUBLIC_URL?.trim().replace(/\/+$/, '');
  if (configured) return configured;
  const proto = req.headers.get('x-forwarded-proto') || req.nextUrl.protocol.replace(':', '');
  const host = req.headers.get('x-forwarded-host') || req.headers.get('host') || req.nextUrl.host;
  return `${proto}://${host}`;
}

function priceIdFor(plan: string): string | undefined {
  return plan === 'pro'
    ? process.env.MRDESIGN_STRIPE_PRICE_PRO?.trim() || undefined
    : process.env.MRDESIGN_STRIPE_PRICE_STUDIO?.trim() || undefined;
}

export async function POST(req: NextRequest) {
  try {
    const secret = process.env.STRIPE_SECRET_KEY?.trim();
    const body = (await req.json().catch(() => null)) as { plan?: string } | null;
    const plan = paidPlanOrNull(body?.plan || '');

    if (!plan) {
      return NextResponse.json({ ok: false, error: 'plan must be "pro" or "studio"' }, { status: 400 });
    }
    if (!secret) {
      return NextResponse.json({
        ok: true,
        data: {
          configured: false,
          message:
            'Stripe checkout is not configured on this server yet (missing STRIPE_SECRET_KEY). Activate a license key below instead - the server owner can mint keys with scripts/make-license.mjs.',
        },
      });
    }
    const price = priceIdFor(plan);
    if (!price) {
      return NextResponse.json({
        ok: true,
        data: {
          configured: false,
          message: `Stripe is configured but the ${plan} price ID is missing (set MRDESIGN_STRIPE_PRICE_${plan.toUpperCase()}).`,
        },
      });
    }

    const { token, issuedCookie } = await getOrCreateOwnerToken(req);
    const origin = publicOrigin(req);

    const params = new URLSearchParams();
    params.set('mode', 'subscription');
    params.set('line_items[0][price]', price);
    params.set('line_items[0][quantity]', '1');
    params.set('success_url', `${origin}/pricing?checkout=success`);
    params.set('cancel_url', `${origin}/pricing?checkout=cancelled`);
    params.set('client_reference_id', token);
    params.set('metadata[ownerToken]', token);
    params.set('metadata[plan]', plan);
    params.set('allow_promotion_codes', 'true');

    let stripeRes: Response;
    try {
      stripeRes = await fetch('https://api.stripe.com/v1/checkout/sessions', {
        method: 'POST',
        headers: {
          authorization: `Bearer ${secret}`,
          'content-type': 'application/x-www-form-urlencoded',
        },
        body: params.toString(),
        signal: AbortSignal.timeout(30000),
      });
    } catch (err) {
    if (isInvalidLicenseError(err)) {
      return NextResponse.json({ ok: false, error: (err as Error).message }, { status: 401 });
    }
      console.error('stripe checkout unreachable:', err);
      return NextResponse.json({ ok: false, error: 'Could not reach Stripe' }, { status: 502 });
    }

    const payload = (await stripeRes.json().catch(() => ({}))) as {
      url?: string;
      error?: { message?: string };
    };
    if (!stripeRes.ok || !payload.url) {
      console.error('stripe checkout error:', stripeRes.status, payload.error?.message);
      return NextResponse.json({ ok: false, error: 'Stripe rejected the checkout session' }, { status: 502 });
    }

    const response = NextResponse.json({ ok: true, data: { configured: true, url: payload.url } });
    if (issuedCookie) response.headers.set('set-cookie', issuedCookie);
    return response;
  } catch (err) {
    if (isInvalidLicenseError(err)) {
      return NextResponse.json({ ok: false, error: (err as Error).message }, { status: 401 });
    }
    console.error('POST /api/billing/checkout failed:', err);
    return NextResponse.json({ ok: false, error: 'Could not start checkout' }, { status: 500 });
  }
}
