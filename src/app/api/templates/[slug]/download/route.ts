// ============================================================
// GET /api/templates/[slug]/download
// Streams the raw DESIGN.md as an attachment and counts the
// install. The file ships in public/templates/, so this route only
// has to locate it, bump the counter and set headers.
// ============================================================

import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { withSchemaRetry } from '@/lib/server/ensure-schema';
import { getTemplate } from '@/lib/templates';

export const runtime = 'nodejs';

export async function GET(
  _req: NextRequest,
  { params }: { params: Promise<{ slug: string }> }
) {
  const { slug } = await params;
  const meta = getTemplate(slug);
  if (!meta) {
    return NextResponse.json({ ok: false, error: 'Unknown template' }, { status: 404 });
  }

  let markdown: string;
  try {
    markdown = readFileSync(join(process.cwd(), 'public', 'templates', `${slug}.md`), 'utf8');
  } catch {
    return NextResponse.json({ ok: false, error: 'Template file missing' }, { status: 404 });
  }

  // Fire-and-forget the counter: a stats hiccup must never block a download.
  withSchemaRetry(() =>
    db.templateStat.upsert({
      where: { slug },
      create: { slug, installs: 1, saves: 0 },
      update: { installs: { increment: 1 } },
    })
  ).catch((err) => console.warn(`install counter failed for ${slug}:`, err));

  return new NextResponse(markdown, {
    status: 200,
    headers: {
      'Content-Type': 'text/markdown; charset=utf-8',
      'Content-Disposition': `attachment; filename="${slug}.DESIGN.md"`,
      'Cache-Control': 'public, max-age=3600',
      // Machine-readable provenance alongside the in-file comment - any
      // agent that fetched the file can trace exactly where it came from.
      'X-Template-Source': 'VoltAgent/awesome-design-md',
      'X-Template-Source-Url': `https://github.com/VoltAgent/awesome-design-md/blob/main/design-md/${slug}/DESIGN.md`,
      'X-Template-License': 'MIT',
    },
  });
}
