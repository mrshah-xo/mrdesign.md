// ============================================================
// GET /api/billing/status - the caller's plan, monthly usage and
// which checkout channels are configured on this server. Powers the
// /pricing page and any plan chip in the wizard.
// ============================================================

import { NextRequest, NextResponse } from 'next/server';
import { isInvalidLicenseError, getOrCreateOwnerToken } from '@/lib/server/owner';
import { billingStatusFor } from '@/lib/server/plans';

export const runtime = 'nodejs';

export async function GET(req: NextRequest) {
  try {
    const { token, issuedCookie } = await getOrCreateOwnerToken(req);
    const status = await billingStatusFor(token);

    const response = NextResponse.json({
      ok: true,
      data: {
        plan: status.plan.key,
        planLabel: status.plan.label,
        price: status.plan.price,
        projectsUsed: status.projectsUsed,
        projectsLimit: status.projectsLimit, // null = unlimited
        zipExport: status.plan.zipExport,
        licenseActivated: status.licenseActivated,
        checkoutConfigured: status.checkoutConfigured,
      },
    });
    if (issuedCookie) response.headers.set('set-cookie', issuedCookie);
    return response;
  } catch (err) {
    if (isInvalidLicenseError(err)) {
      return NextResponse.json({ ok: false, error: (err as Error).message }, { status: 401 });
    }
    console.error('GET /api/billing/status failed:', err);
    return NextResponse.json({ ok: false, error: 'Could not read billing status' }, { status: 500 });
  }
}
