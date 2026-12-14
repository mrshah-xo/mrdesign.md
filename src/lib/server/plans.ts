// ============================================================
// Plans and monthly quota for the monetization layer.
//
// Identity is the anonymous owner token (cookie in browsers, license
// key over the API - see owner.ts). Every caller gets a row in
// OwnerBilling: either pre-created on first quota touch, or created
// by activating a license key / completing a Stripe checkout.
//
// Quotas are per calendar month and reset lazily: whenever the
// stored month stamp differs from the current one the counters are
// zeroed on read. Single-instance honest limitation, same as the
// in-process rate limiter.
//
// Free:  3 new projects / month, DESIGN.md + tokens + JSON export,
//        no ZIP design package
// Pro:   unlimited projects, the full 10-artifact ZIP package
// Studio: everything Pro has today, plus service-level promises
//        (support, roadmap input). Code-feature claims live here
//        ONLY once the code actually ships them.
// ============================================================

import { db } from '@/lib/db';
import { withSchemaRetry } from './ensure-schema';
import type { PaidPlan } from './license';

export interface PlanDef {
  key: string;
  label: string;
  price: string;
  projectsPerMonth: number | null; // null = unlimited
  zipExport: boolean;
  tagline: string;
  features: string[];
}

export const PLANS: Record<string, PlanDef> = {
  free: {
    key: 'free',
    label: 'Free',
    price: '$0',
    projectsPerMonth: 3,
    zipExport: false,
    tagline: 'Try the full pipeline, keep your DESIGN.md.',
    features: [
      '3 projects per month',
      'AI logo analysis + audience + research',
      'DESIGN.md, tokens.json and JSON export',
      'Public read-only share link',
    ],
  },
  pro: {
    key: 'pro',
    label: 'Pro',
    price: '$12/mo',
    projectsPerMonth: null,
    zipExport: true,
    tagline: 'The complete design package, every time.',
    features: [
      'Unlimited projects',
      'Full 10-artifact ZIP design package',
      'Tailwind + shadcn + Figma + CSS token files',
      'WCAG a11y report + brand sheet SVG',
      'API & MCP access with your license key',
    ],
  },
  studio: {
    key: 'studio',
    label: 'Studio',
    price: '$49/mo',
    projectsPerMonth: null,
    zipExport: true,
    tagline: 'For agencies shipping client brands.',
    features: [
      'Everything in Pro',
      'Direct support from the builder',
      'A say in what ships next',
      'Early access to new features as they land',
    ],
  },
};

export interface BillingRow {
  ownerToken: string;
  plan: string; // 'free' until a Stripe checkout flips it
  licenseKey: string | null;
  licensePlan: string | null; // 'pro' | 'studio' once activated
  monthStamp: string;
  projectsUsed: number;
  exportsUsed: number;
  stripeCustomerId: string | null;
}

function currentMonth(): string {
  return new Date().toISOString().slice(0, 7); // YYYY-MM
}

async function touchBilling(ownerToken: string): Promise<BillingRow> {
  const month = currentMonth();
  const existing = await withSchemaRetry(() =>
    db.ownerBilling.findUnique({ where: { ownerToken } }),
  );
  if (existing) {
    if (existing.monthStamp !== month) {
      // Lazy monthly reset.
      const reset = await withSchemaRetry(() =>
        db.ownerBilling.update({
          where: { ownerToken },
          data: { monthStamp: month, projectsUsed: 0, exportsUsed: 0 },
        }),
      );
      return reset as BillingRow;
    }
    return existing as BillingRow;
  }
  const created = await withSchemaRetry(() =>
    db.ownerBilling.create({
      data: { ownerToken, plan: 'free', monthStamp: month, projectsUsed: 0, exportsUsed: 0 },
    }),
  );
  return created as BillingRow;
}

/** The effective plan: an activated license wins over the base plan. */
export function effectivePlan(row: BillingRow): PlanDef {
  const key = (row.licensePlan || row.plan || 'free').toLowerCase();
  return PLANS[key] || PLANS.free;
}

export async function planForOwner(ownerToken: string): Promise<PlanDef> {
  const row = await touchBilling(ownerToken);
  return effectivePlan(row);
}

export interface QuotaResult {
  allowed: boolean;
  plan: PlanDef;
  used: number;
  limit: number | null; // null = unlimited
  reason?: string;
}

/** Quota check for one new project. Does NOT consume - call consumeProject after success. */
export async function checkProjectQuota(ownerToken: string): Promise<QuotaResult> {
  const row = await touchBilling(ownerToken);
  const plan = effectivePlan(row);
  const limit = plan.projectsPerMonth;
  return {
    allowed: limit === null || row.projectsUsed < limit,
    plan,
    used: row.projectsUsed,
    limit,
    reason:
      limit === null
        ? undefined
        : `Free plan limit reached: ${row.projectsUsed}/${limit} projects this month. Upgrade on /pricing or activate a license key.`,
  };
}

export async function consumeProject(ownerToken: string): Promise<void> {
  const row = await touchBilling(ownerToken);
  await withSchemaRetry(() =>
    db.ownerBilling.update({
      where: { ownerToken },
      data: { projectsUsed: row.projectsUsed + 1 },
    }),
  );
}

export interface BillingStatus {
  plan: PlanDef;
  month: string;
  projectsUsed: number;
  projectsLimit: number | null;
  licenseActivated: boolean;
  checkoutConfigured: boolean;
}

export async function billingStatusFor(ownerToken: string): Promise<BillingStatus> {
  const row = await touchBilling(ownerToken);
  const plan = effectivePlan(row);
  return {
    plan,
    month: row.monthStamp,
    projectsUsed: row.projectsUsed,
    projectsLimit: plan.projectsPerMonth,
    licenseActivated: Boolean(row.licenseKey),
    checkoutConfigured: Boolean(process.env.STRIPE_SECRET_KEY),
  };
}
