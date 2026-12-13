// ============================================================
// POST /api/projects/[id]/design/template  { slug }
// "Start from a template": seeds the project's design spec from a
// prebuilt system - tokens converted from the template analysis and
// the raw DESIGN.md as markdown. The user can regenerate with AI at
// any time; this exists to skip blank-canvas work when a curated
// system already fits.
//
// Scoped to the caller's anonymous owner token (checked before any
// slug validation, so strangers can't probe templates against a
// project that isn't theirs - a project that is not yours returns
// the same 404 as a missing one). Mutating endpoint - rate limited
// per owner.
// ============================================================

import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { withSchemaRetry } from '@/lib/server/ensure-schema';
import { getTemplate, getTemplateLibrary } from '@/lib/templates';
import { templateToTokens } from '@/lib/template-tokens';
import { recommendTemplates } from '@/lib/server/template-recommend';
import { isInvalidLicenseError, getOrCreateOwnerToken, ownsProject } from '@/lib/server/owner';
import { rateLimit } from '@/lib/server/rate-limit';

export const runtime = 'nodejs';
export const maxDuration = 60;

const TEMPLATE_LIMIT = 20; // applies per hour, per owner

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const limited = rateLimit(req, 'template.apply', TEMPLATE_LIMIT);
    if (limited) {
      return NextResponse.json({ ok: false, error: limited }, { status: 429 });
    }
    const { id } = await params;
    const { token, issuedCookie } = await getOrCreateOwnerToken(req);
    // Ownership gate FIRST (before slug validation): strangers see the
    // same 404 as a missing project - no existence leak.
    const owner = await db.project.findUnique({ where: { id }, select: { ownerToken: true } });
    if (!owner || !ownsProject(owner.ownerToken, token)) {
      return NextResponse.json({ ok: false, error: 'Project not found' }, { status: 404 });
    }

    const body = (await req.json().catch(() => null)) as { slug?: string } | null;
    const slug = body?.slug;
    if (!slug) {
      return NextResponse.json({ ok: false, error: 'Template slug is required' }, { status: 400 });
    }

    const template = getTemplate(slug);
    if (!template) {
      return NextResponse.json({ ok: false, error: 'Unknown template' }, { status: 404 });
    }

    const project = await withSchemaRetry(() =>
      db.project.findUnique({
        where: { id },
        include: { analysis: true, audience: true, research: true, design: true },
      })
    );
    if (!project) {
      return NextResponse.json({ ok: false, error: 'Project not found' }, { status: 404 });
    }

    // Tokens: full DesignTokens derived from the template analysis.
    const tokens = templateToTokens(template);

    // Markdown: the EXACT upstream DESIGN.md (verbatim from
    // VoltAgent/awesome-design-md, provenance comment included) - nothing
    // prepended, nothing rewritten, so agents always get the real file.
    let markdown: string;
    try {
      markdown = readFileSync(join(process.cwd(), 'public', 'templates', `${slug}.md`), 'utf8');
    } catch {
      markdown = template.description;
    }

    // Honest fit score: the deterministic recommendation score when the
    // project has a logo analysis, neutral 60 otherwise. Live counters
    // join the scoring so popularity plays its usual small part.
    let matchScore = 60;
    try {
      if (project.analysis) {
        let counters: Record<string, { installs: number; saves: number }> = {};
        try {
          const rows = await withSchemaRetry(() => db.templateStat.findMany());
          counters = Object.fromEntries(
            rows.map((r) => [r.slug, { installs: r.installs, saves: r.saves }])
          );
        } catch { /* scoring works without counters */ }
        const library = getTemplateLibrary();
        const scored = recommendTemplates(
          library.templates,
          {
            palette: JSON.parse(project.analysis.palette ?? '[]'),
            styleTags: JSON.parse(project.analysis.styleTags ?? '[]'),
            industry: project.analysis.industry ?? 'other',
            mood: project.analysis.mood ?? undefined,
            description: project.analysis.description ?? undefined,
          },
          100,
          counters
        );
        const hit = scored.find((s) => s.slug === slug);
        if (hit) matchScore = Math.max(35, Math.min(98, hit.score + 40));
      }
    } catch { /* keep neutral */ }

    const logoFeedback = {
      verdict: `Starting from the ${template.name} template - regenerate with AI for the full logo fit report.`,
      issues: [] as Array<{ severity: string; title: string; detail: string }>,
      suggestions: [
        {
          title: 'Blend with your research',
          detail: 'Run design generation in the research step to merge this system with your audience findings and logo analysis.',
        },
        {
          title: 'Tune the tokens',
          detail: 'Every color, radius and type step is editable in the design step - nothing here is locked.',
        },
      ],
    };

    const now = new Date();
    const spec = await withSchemaRetry(() =>
      db.designSpec.upsert({
        where: { projectId: id },
        create: {
          projectId: id,
          tokens: JSON.stringify(tokens),
          markdown,
          matchScore,
          logoFeedback: JSON.stringify(logoFeedback),
          createdAt: now,
          updatedAt: now,
        },
        update: { tokens: JSON.stringify(tokens), markdown, matchScore, logoFeedback: JSON.stringify(logoFeedback), updatedAt: now },
      })
    );

    await withSchemaRetry(() =>
      db.project.update({ where: { id }, data: { status: 'design_ready' } })
    );

    // Count the install too - applying a template IS an install.
    await withSchemaRetry(() =>
      db.templateStat.upsert({
        where: { slug },
        create: { slug, installs: 1, saves: 0 },
        update: { installs: { increment: 1 } },
      })
    ).catch(() => undefined);

    const response = NextResponse.json({
      ok: true,
      data: {
        design: {
          tokens,
          markdown,
          matchScore,
          logoFeedback,
        },
        spec: { id: spec.id },
      },
    });
    if (issuedCookie) response.headers.set('set-cookie', issuedCookie);
    return response;
  } catch (err) {
    if (isInvalidLicenseError(err)) {
      return NextResponse.json({ ok: false, error: (err as Error).message }, { status: 401 });
    }
    console.error('POST /api/projects/[id]/design/template failed:', err);
    return NextResponse.json({ ok: false, error: 'Could not apply template' }, { status: 500 });
  }
}
