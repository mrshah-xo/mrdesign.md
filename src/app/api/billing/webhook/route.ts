// ============================================================
// POST /api/billing/webhook - Stripe events that flip plans.
//
// Zero SDKs: the signature is `t=<ts>,v1=<hmac_sha256(ts + "." + rawBody)>`
// verified with STRIPE_WEBHOOK_SECRET in constant time, exactly how
// the Stripe SDK does it internally. Raw body text is required for
// the signature, so nothing may consume the stream first.
//
// Handled events:
//   checkout.session.completed -> metadata.plan onto the owner token
//                                 from metadata.ownerToken (set by the
//                                 checkout route) or client_reference_id
//   customer.subscription.deleted -> downgrade that Stripe customer
//                                 back to free (matched by
//                                 OwnerBilling.stripeCustomerId)
//
// Configure in the Stripe dashboard: endpoint = <server>/api/billing/webhook,
// event = checkout.session.completed + customer.subscription.deleted.
// ============================================================

import { createHmac, timingSafeEqual } from 'crypto';
import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { withSchemaRetry } from '@/lib/server/ensure-schema';
import { paidPlanOrNull } from '@/lib/server/license';

export const runtime = 'nodejs';

function verifyStripeSignature(rawBody: string, header: string, secret: string): boolean {
  const parts = Object.fromEntries(
    header.split(',').map((piece) => {
      const idx = piece.indexOf('=');
      return idx > 0 ? [piece.slice(0, idx).trim(), piece.slice(idx + 1).trim()] : ['', ''];
    }),
  );
  const t = parts['t'];
  const v1 = parts['v1'];
  if (!t || !v1) return false;
  // Replay guard: reject signatures older than 5 minutes.
  const age = Math.abs(Date.now() / 1000 - Number(t));
  if (!Number.isFinite(age) || age > 300) return false;
  const expected = createHmac('sha256', secret).update(`${t}.${rawBody}`).digest('hex');
  const provided = Buffer.from(v1, 'utf8');
  const expectedBuf = Buffer.from(expected, 'utf8');
  if (provided.length !== expectedBuf.length) return false;
  return timingSafeEqual(provided, expectedBuf);
}

export async function POST(req: NextRequest) {
  const webhookSecret = process.env.STRIPE_WEBHOOK_SECRET?.trim();
  if (!webhookSecret) {
    return NextResponse.json({ ok: false, error: 'Webhook not configured (STRIPE_WEBHOOK_SECRET)' }, { status: 503 });
  }

  const rawBody = await req.text();
  const signature = req.headers.get('stripe-signature') || '';
  if (!verifyStripeSignature(rawBody, signature, webhookSecret)) {
    return NextResponse.json({ ok: false, error: 'Invalid signature' }, { status: 400 });
  }

  let event: { type?: string; data?: { object?: Record<string, unknown> } };
  try {
    event = JSON.parse(rawBody);
  } catch {
    return NextResponse.json({ ok: false, error: 'Invalid payload' }, { status: 400 });
  }

  try {
    const object = event.data?.object || {};

    if (event.type === 'checkout.session.completed') {
      const metadata = (object.metadata || {}) as { ownerToken?: string; plan?: string };
      const ownerToken =
        (typeof metadata.ownerToken === 'string' && metadata.ownerToken) ||
        (typeof object.client_reference_id === 'string' ? object.client_reference_id : '');
      const plan = paidPlanOrNull(String(metadata.plan || ''));
      const customer = typeof object.customer === 'string' ? object.customer : null;
      if (ownerToken && plan) {
        await withSchemaRetry(() =>
          db.ownerBilling.upsert({
            where: { ownerToken },
            update: { plan, stripeCustomerId: customer },
            create: {
              ownerToken,
              plan,
              stripeCustomerId: customer,
              monthStamp: new Date().toISOString().slice(0, 7),
            },
          }),
        );
      }
    } else if (event.type === 'customer.subscription.deleted') {
      const customer = typeof object.customer === 'string' ? object.customer : null;
      if (customer) {
        await withSchemaRetry(() =>
          db.ownerBilling.updateMany({
            where: { stripeCustomerId: customer },
            data: { plan: 'free' },
          }),
        );
      }
    }
    // Unhandled event types are acknowledged so Stripe stops retrying.
  } catch (err) {
    console.error('billing webhook handler failed:', err);
    // 500 makes Stripe retry - correct for transient DB issues.
    return NextResponse.json({ ok: false, error: 'Webhook handler failed' }, { status: 500 });
  }

  return NextResponse.json({ received: true });
}
