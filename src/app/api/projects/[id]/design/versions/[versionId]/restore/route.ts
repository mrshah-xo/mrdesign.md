// ============================================================
// POST /api/projects/[id]/design/versions/[versionId]/restore
// Bring a previous DesignVersion snapshot back as the current
// design (undo for the refine passes).
// ============================================================
//
// Owner-gated and rate limited. Sequence:
//   1. verify the version belongs to this project (404 otherwise),
//   2. snapshot the CURRENT DesignSpec as a new DesignVersion
//      (label "restore", changes null) BEFORE overwriting it, so a
//      restore is itself undoable,
//   3. prune the version list to the 10 newest rows,
//   4. overwrite the spec's tokens/markdown from the version
//      (changes reset to null - the restore itself makes no edits),
//   5. answer with the SAME envelope as GET /api/projects/[id]
//      (full ProjectDetail) so the client can refresh its state.

import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { withSchemaRetry } from '@/lib/server/ensure-schema';
import { isInvalidLicenseError, getOrCreateOwnerToken, ownsProject } from '@/lib/server/owner';
import { rateLimit } from '@/lib/server/rate-limit';
import { toProjectDetail } from '@/lib/server/export';

export const runtime = 'nodejs';
export const maxDuration = 60;

const RESTORE_LIMIT = 20; // per hour
const VERSIONS_KEEP = 10;

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string; versionId: string }> },
) {
  try {
    const limited = rateLimit(req, 'versions.restore', RESTORE_LIMIT);
    if (limited) {
      return NextResponse.json({ ok: false, error: limited }, { status: 429 });
    }
    const { id, versionId } = await params;
    const { token, issuedCookie } = await getOrCreateOwnerToken(req);
    const project = await withSchemaRetry(() =>
      db.project.findUnique({ where: { id }, select: { ownerToken: true } }),
    );
    if (!project || !ownsProject(project.ownerToken, token)) {
      return NextResponse.json({ ok: false, error: 'Project not found' }, { status: 404 });
    }

    // The version must belong to this project - foreign versions 404.
    const version = await withSchemaRetry(() =>
      db.designVersion.findFirst({ where: { id: versionId, projectId: id } }),
    );
    if (!version) {
      return NextResponse.json({ ok: false, error: 'Version not found' }, { status: 404 });
    }

    // 1. Snapshot the current spec BEFORE overwriting it.
    const current = await db.designSpec.findUnique({ where: { projectId: id } });
    if (current) {
      await db.designVersion.create({
        data: {
          projectId: id,
          label: 'restore',
          tokens: current.tokens,
          markdown: current.markdown,
          changes: null,
        },
      });

      // 2. Prune to the newest VERSIONS_KEEP rows for this project.
      const keep = await db.designVersion.findMany({
        where: { projectId: id },
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
        take: VERSIONS_KEEP,
        select: { id: true },
      });
      if (keep.length === VERSIONS_KEEP) {
        await db.designVersion.deleteMany({
          where: { projectId: id, id: { notIn: keep.map((v) => v.id) } },
        });
      }
    }

    // 3. Overwrite the spec from the version. A spec row may not exist yet
    //    (restoring into an early-state project) - upsert covers both cases.
    await db.designSpec.upsert({
      where: { projectId: id },
      create: {
        projectId: id,
        tokens: version.tokens,
        markdown: version.markdown,
        matchScore: 0,
        logoFeedback: JSON.stringify({ verdict: '', issues: [], suggestions: [] }),
        changes: null,
      },
      update: { tokens: version.tokens, markdown: version.markdown, changes: null },
    });

    // 4. Fresh full detail - same envelope as GET /api/projects/[id].
    const fresh = await withSchemaRetry(() =>
      db.project.findUnique({
        where: { id },
        include: { analysis: true, audience: true, research: true, design: true, themes: true },
      }),
    );
    if (!fresh) {
      return NextResponse.json({ ok: false, error: 'Project not found' }, { status: 404 });
    }
    const response = NextResponse.json({ ok: true, data: toProjectDetail(fresh) });
    if (issuedCookie) response.headers.set('set-cookie', issuedCookie);
    return response;
  } catch (err) {
    if (isInvalidLicenseError(err)) {
      return NextResponse.json({ ok: false, error: (err as Error).message }, { status: 401 });
    }
    console.error('POST /api/projects/[id]/design/versions/[versionId]/restore failed:', err);
    return NextResponse.json({ ok: false, error: 'Could not restore the version' }, { status: 500 });
  }
}
