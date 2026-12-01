// ============================================================
// POST /api/templates/[slug]/save
// Bookmark counter for the template library (the SAVE button).
// One increment per call; the client keeps toggle state locally.
// ============================================================

import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { withSchemaRetry } from '@/lib/server/ensure-schema';
import { getTemplate } from '@/lib/templates';

export const runtime = 'nodejs';

export async function POST(
  _req: NextRequest,
  { params }: { params: Promise<{ slug: string }> }
) {
  const { slug } = await params;
  if (!getTemplate(slug)) {
    return NextResponse.json({ ok: false, error: 'Unknown template' }, { status: 404 });
  }

  try {
    const stat = await withSchemaRetry(() =>
      db.templateStat.upsert({
        where: { slug },
        create: { slug, saves: 1, installs: 0 },
        update: { saves: { increment: 1 } },
      })
    );
    return NextResponse.json({
      ok: true,
      data: { installs: stat.installs, saves: stat.saves },
    });
  } catch (err) {
    console.error(`POST /api/templates/${slug}/save failed:`, err);
    return NextResponse.json({ ok: false, error: 'Could not save bookmark' }, { status: 500 });
  }
}
