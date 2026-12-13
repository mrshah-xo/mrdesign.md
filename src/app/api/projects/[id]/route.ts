// ============================================================
// GET    /api/projects/[id] - full project detail incl. relations
// DELETE /api/projects/[id] - remove the caller's own project
// ============================================================
//
// Both are scoped to the caller's anonymous owner token: a project
// that is not yours returns the same 404 as a missing one (no
// existence leak). DELETE cascades through every child table and
// clears the job registry rows that are keyed by projectId.

import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { withSchemaRetry } from '@/lib/server/ensure-schema';
import { isInvalidLicenseError, getOrCreateOwnerToken, ownsProject } from '@/lib/server/owner';
import { rateLimit } from '@/lib/server/rate-limit';
import { toProjectDetail } from '@/lib/server/export';

export const runtime = 'nodejs';
export const maxDuration = 300;

const DELETE_LIMIT = 30; // per hour

export async function GET(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params;
    const { token, issuedCookie } = await getOrCreateOwnerToken(req);
    // Self-heals (applies the schema baseline + retries) when this server's
    // database predates a table - e.g. a production Postgres missing DesignTheme.
    const project = await withSchemaRetry(() =>
      db.project.findUnique({
        where: { id },
        include: { analysis: true, audience: true, research: true, design: true, themes: true },
      }),
    );
    if (!project || !ownsProject(project.ownerToken, token)) {
      return NextResponse.json({ ok: false, error: 'Project not found' }, { status: 404 });
    }
    const response = NextResponse.json({ ok: true, data: toProjectDetail(project) });
    if (issuedCookie) response.headers.set('set-cookie', issuedCookie);
    return response;
  } catch (err) {
    if (isInvalidLicenseError(err)) {
      return NextResponse.json({ ok: false, error: (err as Error).message }, { status: 401 });
    }
    console.error(`GET /api/projects/[id] failed:`, err);
    return NextResponse.json({ ok: false, error: 'Failed to load project' }, { status: 500 });
  }
}

export async function DELETE(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const limited = rateLimit(req, 'projects.delete', DELETE_LIMIT);
    if (limited) {
      return NextResponse.json({ ok: false, error: limited }, { status: 429 });
    }
    const { id } = await params;
    const { token, issuedCookie } = await getOrCreateOwnerToken(req);
    const project = await db.project.findUnique({ where: { id }, select: { ownerToken: true } });
    if (!project || !ownsProject(project.ownerToken, token)) {
      return NextResponse.json({ ok: false, error: 'Project not found' }, { status: 404 });
    }
    await db.project.delete({ where: { id } }); // relations cascade per schema
    await db.generationJob.deleteMany({ where: { projectId: id } });
    const response = NextResponse.json({ ok: true, data: { deleted: id } });
    if (issuedCookie) response.headers.set('set-cookie', issuedCookie);
    return response;
  } catch (err) {
    if (isInvalidLicenseError(err)) {
      return NextResponse.json({ ok: false, error: (err as Error).message }, { status: 401 });
    }
    console.error(`DELETE /api/projects/[id] failed:`, err);
    return NextResponse.json({ ok: false, error: 'Failed to delete project' }, { status: 500 });
  }
}
