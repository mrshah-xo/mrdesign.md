// ============================================================
// GET /api/projects/[id]/design/versions - refine-pass history.
// ============================================================
//
// Owner-gated listing of the project's DesignVersion snapshots,
// newest first, capped at 10 (the retention window). Payload-free:
// each row carries only its id, label, changelog summary and
// creation time - never the full tokens/markdown bodies.

import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { withSchemaRetry } from '@/lib/server/ensure-schema';
import { isInvalidLicenseError, getOrCreateOwnerToken, ownsProject } from '@/lib/server/owner';
import { safeJsonParse } from '@/lib/server/export';

export const runtime = 'nodejs';
export const maxDuration = 60;

const VERSIONS_TAKE = 10;

export async function GET(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params;
    const { token, issuedCookie } = await getOrCreateOwnerToken(req);
    const project = await withSchemaRetry(() =>
      db.project.findUnique({ where: { id }, select: { ownerToken: true } }),
    );
    if (!project || !ownsProject(project.ownerToken, token)) {
      return NextResponse.json({ ok: false, error: 'Project not found' }, { status: 404 });
    }

    const rows = await withSchemaRetry(() =>
      db.designVersion.findMany({
        where: { projectId: id },
        orderBy: { createdAt: 'desc' },
        take: VERSIONS_TAKE,
      }),
    );

    const versions = rows.map((row) => {
      const changes = safeJsonParse<unknown>(row.changes, null);
      return {
        id: row.id,
        label: row.label,
        changes: Array.isArray(changes) ? changes : null,
        createdAt: row.createdAt.toISOString(),
      };
    });

    const response = NextResponse.json({ ok: true, data: { versions } });
    if (issuedCookie) response.headers.set('set-cookie', issuedCookie);
    return response;
  } catch (err) {
    if (isInvalidLicenseError(err)) {
      return NextResponse.json({ ok: false, error: (err as Error).message }, { status: 401 });
    }
    console.error('GET /api/projects/[id]/design/versions failed:', err);
    return NextResponse.json({ ok: false, error: 'Could not load the version history' }, { status: 500 });
  }
}
