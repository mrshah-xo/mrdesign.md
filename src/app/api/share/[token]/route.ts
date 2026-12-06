// ============================================================
// GET /api/share/[token] - PUBLIC read-only share payload.
// ============================================================
//
// No owner cookie involved: anyone holding the token can read the
// design system it points at. The payload is deliberately sanitized
// - analysis arrives without the research/audience content, design
// arrives without logoFeedback, and neither the ownerToken nor any
// other project's data is reachable through it. Nothing writable
// exists anywhere under /api/share/**.

import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { withSchemaRetry } from '@/lib/server/ensure-schema';
import {
  buildA11yReport,
  parseAnalysisRow,
  parseShareDesign,
  parseThemeRow,
} from '@/lib/server/export';

export const runtime = 'nodejs';
export const maxDuration = 60;

export async function GET(_req: NextRequest, { params }: { params: Promise<{ token: string }> }) {
  try {
    const { token } = await params;
    const project = await withSchemaRetry(() =>
      db.project.findUnique({
        where: { shareToken: token },
        include: { analysis: true, design: true, themes: true },
      }),
    );
    if (!project) {
      return NextResponse.json({ ok: false, error: 'Share link not found' }, { status: 404 });
    }

    // Analysis, stripped to the shareable summary (no research, no audience).
    const analysis = parseAnalysisRow(project.analysis);
    const design = parseShareDesign(project.design);

    const response = NextResponse.json({
      ok: true,
      data: {
        name: project.name,
        description: project.description ?? '',
        status: project.status,
        logoDataUrl: project.logoData,
        analysis: analysis
          ? {
              palette: analysis.palette,
              styleTags: analysis.styleTags,
              mood: analysis.mood,
              description: analysis.description,
            }
          : null,
        design,
        themes: (project.themes ?? []).map(parseThemeRow),
        a11y: { pairs: design ? buildA11yReport(design.tokens).pairs : [] },
        updatedAt: project.updatedAt.toISOString(),
      },
    });
    return response;
  } catch (err) {
    console.error('GET /api/share/[token] failed:', err);
    return NextResponse.json({ ok: false, error: 'Could not load the share link' }, { status: 500 });
  }
}
