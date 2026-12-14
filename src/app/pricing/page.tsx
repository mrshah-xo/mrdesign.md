'use client';

// ============================================================
// /pricing - plans, license-key activation and Stripe checkout.
//
// Reads /api/billing/status (plan + monthly usage) on mount and
// renders the three tiers with the caller's current tier marked.
// Two upgrade channels, both fully wired:
//   - Stripe Checkout (POST /api/billing/checkout) when the server
//     has STRIPE_SECRET_KEY + price IDs configured
//   - license keys (POST /api/license/activate) minted offline with
//     scripts/make-license.mjs - works with zero third-party setup
//
// Plain JSX + Tailwind per the repo rules (Astryx primitives are for
// dialogs; the app uses divs and spans throughout).
// ============================================================

import { useCallback, useEffect, useState } from 'react';
import { Check, KeyRound, Loader2, Sparkles } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';

interface BillingStatus {
  plan: string;
  planLabel: string;
  price: string;
  projectsUsed: number;
  projectsLimit: number | null;
  zipExport: boolean;
  licenseActivated: boolean;
  checkoutConfigured: boolean;
}

const TIERS = [
  {
    key: 'free',
    label: 'Free',
    price: '$0',
    tagline: 'Try the full pipeline, keep your DESIGN.md.',
    features: [
      '3 projects per month',
      'AI logo analysis + audience + research',
      'DESIGN.md, tokens.json and JSON export',
      'Public read-only share link',
    ],
  },
  {
    key: 'pro',
    label: 'Pro',
    price: '$12/mo',
    tagline: 'The complete design package, every time.',
    features: [
      'Unlimited projects',
      'Full 10-artifact ZIP design package',
      'Tailwind + shadcn + Figma + CSS token files',
      'WCAG a11y report + brand sheet SVG',
      'API & MCP access with your license key',
    ],
  },
  {
    key: 'studio',
    label: 'Studio',
    price: '$49/mo',
    tagline: 'For agencies shipping client brands.',
    features: [
      'Everything in Pro',
      'Priority pipeline queue',
      'White-label use in client work',
      'Volume API limits',
      'Early access to template marketplace',
    ],
  },
];

export default function PricingPage() {
  const [status, setStatus] = useState<BillingStatus | null>(null);
  const [loading, setLoading] = useState(true);
  const [keyInput, setKeyInput] = useState('');
  const [activating, setActivating] = useState(false);
  const [notice, setNotice] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);
  const [checkoutBusy, setCheckoutBusy] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    try {
      const res = await fetch('/api/billing/status');
      const payload = await res.json();
      if (payload.ok) setStatus(payload.data);
    } catch {
      /* keep whatever we have */
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    refresh();
    // Checkout round-trip banners (success_url / cancel_url land here).
    const params = new URLSearchParams(window.location.search);
    if (params.get('checkout') === 'success') {
      setNotice({
        kind: 'ok',
        text: 'Payment received - your plan activates the moment the Stripe webhook lands (a few seconds).',
      });
    } else if (params.get('checkout') === 'cancelled') {
      setNotice({ kind: 'err', text: 'Checkout cancelled - nothing was charged.' });
    }
  }, [refresh]);

  async function activate() {
    const key = keyInput.trim();
    if (!key) return;
    setActivating(true);
    setNotice(null);
    try {
      const res = await fetch('/api/license/activate', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ key }),
      });
      const payload = await res.json();
      if (payload.ok) {
        setKeyInput('');
        setNotice({
          kind: 'ok',
          text: `License activated - the ${payload.data.plan} plan is live on this browser.`,
        });
        await refresh();
      } else {
        setNotice({ kind: 'err', text: payload.error || 'Activation failed' });
      }
    } catch {
      setNotice({ kind: 'err', text: 'Activation failed - is the server reachable?' });
    } finally {
      setActivating(false);
    }
  }

  async function checkout(plan: string) {
    setCheckoutBusy(plan);
    setNotice(null);
    try {
      const res = await fetch('/api/billing/checkout', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ plan }),
      });
      const payload = await res.json();
      if (payload.ok && payload.data?.url) {
        window.location.assign(payload.data.url);
        return;
      }
      setNotice({ kind: 'err', text: payload.data?.message || payload.error || 'Checkout unavailable' });
    } catch {
      setNotice({ kind: 'err', text: 'Checkout failed - is the server reachable?' });
    } finally {
      setCheckoutBusy(null);
    }
  }

  const currentPlan = status?.plan || 'free';

  return (
    <div className="min-h-dvh bg-neutral-950 text-white">
      <div className="mx-auto w-full max-w-5xl px-4 py-12">
        <div className="text-center">
          <a href="/" className="font-identity text-2xl text-white/90 transition-opacity hover:opacity-70">
            MrDesign.md
          </a>
          <h1 className="mt-6 text-3xl font-semibold tracking-tight sm:text-4xl">Pricing</h1>
          <p className="mx-auto mt-3 max-w-xl text-pretty text-white/70">
            Logo in, DESIGN.md out. The pipeline is free to try; paid plans unlock the
            complete design package and API access. Bring-your-own-key for AI - your
            credits, never ours.
          </p>
          {!loading && status && (
            <p className="mt-4 inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/5 px-4 py-1.5 text-sm text-white/80">
              <Sparkles className="size-3.5" />
              {status.licenseActivated ? 'License active' : 'Current plan'}:{' '}
              <span className="font-semibold text-white">{status.planLabel}</span>
              {status.projectsLimit !== null
                ? ` · ${status.projectsUsed}/${status.projectsLimit} projects this month`
                : ' · unlimited projects'}
            </p>
          )}
        </div>

        {notice && (
          <div
            className={
              'mx-auto mt-6 max-w-2xl rounded-xl border px-4 py-3 text-sm ' +
              (notice.kind === 'ok'
                ? 'border-emerald-400/30 bg-emerald-400/10 text-emerald-200'
                : 'border-amber-400/30 bg-amber-400/10 text-amber-200')
            }
            role="status"
          >
            {notice.text}
          </div>
        )}

        <div className="mt-10 grid gap-5 md:grid-cols-3">
          {TIERS.map((tier) => {
            const isCurrent = tier.key === currentPlan;
            const isPaid = tier.key !== 'free';
            void isPaid;
            return (
              <div
                key={tier.key}
                className={
                  'flex flex-col rounded-2xl border p-6 ' +
                  (tier.key === 'pro'
                    ? 'border-white/40 bg-white/[0.08] shadow-[0_16px_48px_rgb(0_0_0/0.35)]'
                    : 'border-white/10 bg-white/[0.04]')
                }
              >
                <div className="flex items-baseline justify-between">
                  <h2 className="text-lg font-semibold">{tier.label}</h2>
                  {isCurrent && (
                    <span className="rounded-full border border-emerald-400/40 bg-emerald-400/10 px-2.5 py-0.5 text-xs text-emerald-200">
                      Your plan
                    </span>
                  )}
                </div>
                <div className="mt-3 text-3xl font-semibold tracking-tight">{tier.price}</div>
                <p className="mt-2 text-sm text-white/60">{tier.tagline}</p>
                <ul className="mt-5 flex-1 space-y-2.5 text-sm text-white/80">
                  {tier.features.map((feature) => (
                    <li key={feature} className="flex items-start gap-2">
                      <Check className="mt-0.5 size-4 shrink-0 text-emerald-300" />
                      {feature}
                    </li>
                  ))}
                </ul>
                <div className="mt-6">
                  {tier.key === 'free' ? (
                    // Status pill, not a fake button: the shadcn outline variant
                    // paints bg-background (white) and inherits this page's
                    // text-white - white-on-white, invisible. A plain pill with
                    // explicit colors is always legible on the dark page.
                    <div
                      aria-current={isCurrent ? 'true' : undefined}
                      className="flex h-9 w-full items-center justify-center rounded-full border border-white/20 bg-white/[0.04] text-sm text-white/75"
                    >
                      {isCurrent ? 'Your plan' : 'Default plan'}
                    </div>
                  ) : (
                    <Button
                      className={
                        'w-full rounded-full ' +
                        (tier.key === 'pro'
                          ? ''
                          : // Studio (outline): override the light-theme tokens -
                            // bg-background + inherited text-white are white on white.
                            'border-white/25 bg-transparent text-white hover:bg-white/10 hover:text-white')
                      }
                      variant={tier.key === 'pro' ? 'default' : 'outline'}
                      disabled={isCurrent || checkoutBusy === tier.key}
                      onClick={() => checkout(tier.key)}
                    >
                      {checkoutBusy === tier.key ? (
                        <Loader2 className="size-4 animate-spin" />
                      ) : isCurrent ? (
                        'Your plan'
                      ) : (
                        'Upgrade to ' + tier.label
                      )}
                    </Button>
                  )}
                </div>
              </div>
            );
          })}
        </div>

        <div className="mt-10 rounded-2xl border border-white/10 bg-white/[0.04] p-6">
          <div className="flex items-start gap-3">
            <KeyRound className="mt-0.5 size-5 shrink-0 text-white/70" />
            <div className="flex-1">
              <h2 className="font-semibold">Have a license key?</h2>
              <p className="mt-1 text-sm text-white/60">
                Paste it here to unlock your plan on this browser. Keys are HMAC-signed
                offline and verified without any third-party service. The same key works
                as an API credential (Authorization: Bearer) in the MCP server and CLI.
              </p>
              <div className="mt-4 flex max-w-xl flex-col gap-2 sm:flex-row">
                <Input
                  value={keyInput}
                  onChange={(event) => setKeyInput(event.target.value)}
                  onKeyDown={(event) => {
                    if (event.key === 'Enter') void activate();
                  }}
                  placeholder="MRD-xxxxxxxxxx.yyyyyyyyyy"
                  className="flex-1 font-mono text-sm"
                  aria-label="License key"
                />
                <Button
                  onClick={() => void activate()}
                  disabled={activating || !keyInput.trim()}
                  className="rounded-full"
                >
                  {activating ? <Loader2 className="size-4 animate-spin" /> : 'Activate'}
                </Button>
              </div>
            </div>
          </div>
        </div>

        <p className="mt-10 text-center text-sm text-white/40">
          <a href="/" className="underline-offset-4 transition-colors hover:text-white/70 hover:underline">
            &larr; Back to MrDesign.md
          </a>
        </p>
      </div>
    </div>
  );
}
