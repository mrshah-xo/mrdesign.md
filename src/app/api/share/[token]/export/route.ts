// ============================================================
// GET /api/share/[token]/export?format=zip|md|json - PUBLIC
// download of the shared design package.
// ============================================================
//
// Ownership is intentionally NOT required here - that is the whole
// point of sharing. The token IS the authorization. Still rate
// limited (keyed on the caller cookie / IP) and strictly read-only:
// nothing writable exists anywhere under /api/share/**.
//
// Monetization: what a share link ships follows the OWNER's plan,
// not the visitor's (the owner is the one showing the design off).
//   format=md   - DESIGN.md, free on every plan (a DESIGN.md in the
//                 wild is an ad)
//   format=json - the free JSON payload (mrdesign pull's fallback),
//                 free on every plan
//   format=zip  - the full 10-artifact package: only when the
//                 project's owner is Pro/Studio, else 402 with
//                 upgrade:true. Without this gate a free owner's
//                 share URL was a side door around the paid owner
//                 export. Projects with no design yet 404.

import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { withSchemaRetry } from '@/lib/server/ensure-schema';
import { rateLimit } from '@/lib/server/rate-limit';
import { PLANS, planForOwner } from '@/lib/server/plans';
import {
  appendA11ySection,
  buildA11yReport,
  buildBrandSheetSvg,
  buildExportZip,
  buildMetadataJson,
  logoBase64,
  parseDesignRow,
  slugifyProjectName,
} from '@/lib/server/export';

export const runtime = 'nodejs';
export const maxDuration = 300;

const SHARE_EXPORT_LIMIT = 30; // per hour, keyed on caller cookie/IP

export async function GET(req: NextRequest, { params }: { params: Promise<{ token: string }> }) {
  try {
    const limited = rateLimit(req, 'share.export', SHARE_EXPORT_LIMIT);
    if (limited) {
      return NextResponse.json({ ok: false, error: limited }, { status: 429 });
    }
    const { token } = await params;
    const project = await withSchemaRetry(() =>
      db.project.findUnique({
        where: { shareToken: token },
        include: { analysis: true, audience: true, research: true, design: true },
      }),
    );
    if (!project) {
      return NextResponse.json({ ok: false, error: 'Share link not found' }, { status: 404 });
    }
    if (!project.design) {
      return NextResponse.json(
        { ok: false, error: 'This design is not ready yet' },
        { status: 404 },
      );
    }

    const design = parseDesignRow(project.design)!;
    const format = req.nextUrl.searchParams.get('format');
    const slug = slugifyProjectName(project.name);

    // ---------- DESIGN.md only ----------
    if (format === 'md') {
      return new NextResponse(appendA11ySection(design.markdown, design.tokens), {
        status: 200,
        headers: {
          'Content-Type': 'text/markdown; charset=utf-8',
          'Content-Disposition': `attachment; filename="mrdesign-${slug}-design.md"`,
        },
      });
    }

    // ---------- JSON payload (same shape as the owner export) ----------
    if (format === 'json') {
      return NextResponse.json({
        ok: true,
        data: {
          design_md: appendA11ySection(design.markdown, design.tokens),
          tokens: design.tokens,
          metadata: buildMetadataJson(project, project.audience, project.analysis, project.research, project.design),
          logo_base64: logoBase64(project.logoData),
          logo_mime: project.logoMime,
          brand_sheet_svg: buildBrandSheetSvg(design.tokens),
          a11y: { pairs: buildA11yReport(design.tokens).pairs },
        },
      });
    }

    // ---------- full package (default) ----------
    // Gated on the PROJECT OWNER's plan: a visitor cannot upgrade
    // someone else's design, so the ZIP ships only if the owner pays.
    // A null ownerToken (legacy row) stays locked - conservative.
    const ownerPlan = project.ownerToken
      ? await planForOwner(project.ownerToken)
      : PLANS.free;
    if (!ownerPlan.zipExport) {
      return NextResponse.json(
        {
          ok: false,
          error:
            'The complete ZIP design package (10 artifacts) follows the owner\'s plan, and this design\'s owner is on Free. Share links always ship DESIGN.md (format=md) and the JSON payload (format=json) on every plan - the owner can unlock the ZIP on /pricing.',
          upgrade: true,
        },
        { status: 402 },
      );
    }
    const zipBuffer = await buildExportZip(
      project,
      project.design,
      project.audience,
      project.analysis,
      project.research,
    );
    return new NextResponse(new Uint8Array(zipBuffer), {
      status: 200,
      headers: {
        'Content-Type': 'application/zip',
        'Content-Disposition': `attachment; filename="mrdesign-${slug}-design.zip"`,
        'Content-Length': String(zipBuffer.length),
      },
    });
  } catch (err) {
    console.error('GET /api/share/[token]/export failed:', err);
    return NextResponse.json({ ok: false, error: 'Share export failed' }, { status: 500 });
  }
}
