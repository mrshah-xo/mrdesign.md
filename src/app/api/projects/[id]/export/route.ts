// ============================================================
// GET /api/projects/[id]/export?format=json - full export JSON
// GET /api/projects/[id]/export?format=md   - DESIGN.md download
// GET /api/projects/[id]/export?format=tokens - tokens.json download
// GET /api/projects/[id]/export (or ?format=zip) - .zip download
// ============================================================
//
// Owner-gated like every other project route: a project that is not
// yours returns the same 404 as a missing one (no existence leak) and
// nothing is built for strangers. The minted owner cookie is attached
// to every response - including the binary downloads - so first-visit
// download links still work.

import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { withSchemaRetry } from '@/lib/server/ensure-schema';
import { getOrCreateOwnerToken, ownsProject } from '@/lib/server/owner';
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

/** Attach the minted cookie (when any) to a response. */
function withCookie(res: NextResponse, issuedCookie: string | null): NextResponse {
  if (issuedCookie) res.headers.set('set-cookie', issuedCookie);
  return res;
}

export async function GET(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params;
    const { token, issuedCookie } = getOrCreateOwnerToken(req);
    const project = await withSchemaRetry(() =>
      db.project.findUnique({
        where: { id },
        include: { analysis: true, audience: true, research: true, design: true },
      }),
    );
    if (!project || !ownsProject(project.ownerToken, token)) {
      return withCookie(
        NextResponse.json({ ok: false, error: 'Project not found' }, { status: 404 }),
        issuedCookie,
      );
    }
    if (!project.design) {
      return withCookie(
        NextResponse.json(
          { ok: false, error: 'Generate a design before exporting' },
          { status: 409 },
        ),
        issuedCookie,
      );
    }

    const design = parseDesignRow(project.design)!;
    const format = req.nextUrl.searchParams.get('format');
    const slug = slugifyProjectName(project.name);

    // ---------- JSON export ----------
    if (format === 'json') {
      const res = NextResponse.json({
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
      return withCookie(res, issuedCookie);
    }

    // ---------- DESIGN.md download ----------
    if (format === 'md') {
      const res = new NextResponse(appendA11ySection(design.markdown, design.tokens), {
        status: 200,
        headers: {
          'Content-Type': 'text/markdown; charset=utf-8',
          'Content-Disposition': `attachment; filename="${slug}-DESIGN.md"`,
        },
      });
      return withCookie(res, issuedCookie);
    }

    // ---------- tokens.json download ----------
    if (format === 'tokens') {
      const res = new NextResponse(JSON.stringify(design.tokens, null, 2), {
        status: 200,
        headers: {
          'Content-Type': 'application/json; charset=utf-8',
          'Content-Disposition': `attachment; filename="${slug}-tokens.json"`,
        },
      });
      return withCookie(res, issuedCookie);
    }

    // ---------- .zip download (default) ----------
    const zipBuffer = await buildExportZip(
      project,
      project.design,
      project.audience,
      project.analysis,
      project.research,
    );
    const filename = `${slug}-design-package.zip`;
    const res = new NextResponse(new Uint8Array(zipBuffer), {
      status: 200,
      headers: {
        'Content-Type': 'application/zip',
        'Content-Disposition': `attachment; filename="${filename}"`,
        'Content-Length': String(zipBuffer.length),
      },
    });
    return withCookie(res, issuedCookie);
  } catch (err) {
    console.error('GET /api/projects/[id]/export failed:', err);
    return NextResponse.json({ ok: false, error: 'Export failed' }, { status: 500 });
  }
}
