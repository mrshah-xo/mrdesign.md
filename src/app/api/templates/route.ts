// ============================================================
// GET /api/templates
// Template library index merged with live install/save counters.
// ============================================================

import { NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { withSchemaRetry } from '@/lib/server/ensure-schema';
import { getTemplateLibrary } from '@/lib/templates';

export const runtime = 'nodejs';

export async function GET() {
  try {
    const library = getTemplateLibrary();

    // Counters are additive metadata; a stats failure must not take the
    // gallery down - fall back to zeroed counters.
    let stats: Record<string, { installs: number; saves: number }> = {};
    try {
      const rows = await withSchemaRetry(() => db.templateStat.findMany());
      stats = Object.fromEntries(
        rows.map((r) => [r.slug, { installs: r.installs, saves: r.saves }])
      );
    } catch (err) {
      console.warn('GET /api/templates: stats unavailable:', err);
    }

    const templates = library.templates.map((t) => ({
      ...t,
      installs: stats[t.slug]?.installs ?? 0,
      saves: stats[t.slug]?.saves ?? 0,
    }));

    return NextResponse.json({
      ok: true,
      data: { categories: library.categories, bestFor: library.bestFor, templates },
    });
  } catch (err) {
    console.error('GET /api/templates failed:', err);
    return NextResponse.json({ ok: false, error: 'Failed to load templates' }, { status: 500 });
  }
}
