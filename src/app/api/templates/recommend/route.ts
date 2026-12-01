// ============================================================
// POST /api/templates/recommend
// Deterministic logo-driven recommendations: the logo analysis the
// pipeline already produced (palette, style tags, industry) is
// scored against the template library - no AI call, instant.
// ============================================================

import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { withSchemaRetry } from '@/lib/server/ensure-schema';
import { getTemplateLibrary, getTemplate } from '@/lib/templates';
import { recommendTemplates, type RecommendInput } from '@/lib/server/template-recommend';

export const runtime = 'nodejs';

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json().catch(() => null)) as (RecommendInput & {
      withStats?: boolean;
    }) | null;
    if (!body || !Array.isArray(body.palette)) {
      return NextResponse.json(
        { ok: false, error: 'Expected { palette, styleTags, industry }' },
        { status: 400 }
      );
    }

    const library = getTemplateLibrary();

    // Live counters feed both the popularity nudge in the scorer and the
    // "popular" decoration in the UI - merged into the template shape so
    // cards can render them directly.
    let counters: Record<string, { installs: number; saves: number }> = {};
    try {
      const rows = await withSchemaRetry(() => db.templateStat.findMany());
      counters = Object.fromEntries(
        rows.map((r) => [r.slug, { installs: r.installs, saves: r.saves }])
      );
    } catch {
      /* counters are optional decoration */
    }

    const scored = recommendTemplates(library.templates, body, 8, counters);

    const recommendations = scored
      .map(({ slug, score, reasons }) => {
        const template = getTemplate(slug);
        if (!template) return null;
        return {
          template: {
            ...template,
            installs: counters[slug]?.installs ?? 0,
            saves: counters[slug]?.saves ?? 0,
          },
          score,
          reasons,
        };
      })
      .filter((r): r is NonNullable<typeof r> => !!r);

    return NextResponse.json({ ok: true, data: { recommendations } });
  } catch (err) {
    console.error('POST /api/templates/recommend failed:', err);
    return NextResponse.json({ ok: false, error: 'Recommendation failed' }, { status: 500 });
  }
}
