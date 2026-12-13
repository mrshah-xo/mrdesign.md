// ============================================================
// POST /api/projects/[id]/share - create (or reuse) the public
// read-only share link for the caller's own project.
// ============================================================
//
// Owner-gated: a project that is not yours returns the same 404 as
// a missing one. The token is 12 random bytes (base64url, 16 chars,
// URL-safe); the UNIQUE constraint on Project.shareToken protects
// against the astronomically unlikely collision and the route
// retries exactly once on P2002. Sharing is idempotent - if the
// project already carries a shareToken it is reused, so every
// previous share link stays valid.

import { randomBytes } from 'crypto';
import { NextRequest, NextResponse } from 'next/server';
import { Prisma } from '@prisma/client';
import { db } from '@/lib/db';
import { withSchemaRetry } from '@/lib/server/ensure-schema';
import { isInvalidLicenseError, getOrCreateOwnerToken, ownsProject } from '@/lib/server/owner';
import { rateLimit } from '@/lib/server/rate-limit';

export const runtime = 'nodejs';
export const maxDuration = 60;

const SHARE_LIMIT = 30; // per hour

/** 12 random bytes -> 16-char URL-safe token (base64url). */
function newShareToken(): string {
  return randomBytes(12).toString('base64url');
}

export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const limited = rateLimit(req, 'share', SHARE_LIMIT);
    if (limited) {
      return NextResponse.json({ ok: false, error: limited }, { status: 429 });
    }
    const { id } = await params;
    const { token, issuedCookie } = await getOrCreateOwnerToken(req);
    const project = await withSchemaRetry(() =>
      db.project.findUnique({ where: { id }, select: { ownerToken: true, shareToken: true } }),
    );
    if (!project || !ownsProject(project.ownerToken, token)) {
      const notFound = NextResponse.json({ ok: false, error: 'Project not found' }, { status: 404 });
      if (issuedCookie) notFound.headers.set('set-cookie', issuedCookie);
      return notFound;
    }

    let shareToken = project.shareToken;
    if (!shareToken) {
      try {
        const updated = await withSchemaRetry(() =>
          db.project.update({
            where: { id },
            data: { shareToken: newShareToken() },
            select: { shareToken: true },
          }),
        );
        shareToken = updated.shareToken;
      } catch (err) {
    if (isInvalidLicenseError(err)) {
      return NextResponse.json({ ok: false, error: (err as Error).message }, { status: 401 });
    }
        // P2002 = unique-constraint violation (shareToken collision).
        // Retry once with a fresh token; a second hit would be a 1-in-2^96
        // event and surfaces as the generic 500 below.
        if (
          err instanceof Prisma.PrismaClientKnownRequestError &&
          err.code === 'P2002' &&
          (err.meta?.target as string[] | undefined)?.includes('shareToken')
        ) {
          const updated = await withSchemaRetry(() =>
            db.project.update({
              where: { id },
              data: { shareToken: newShareToken() },
              select: { shareToken: true },
            }),
          );
          shareToken = updated.shareToken;
        } else {
          throw err;
        }
      }
    }

    const url = `${req.nextUrl.origin}/share/${shareToken}`;
    const response = NextResponse.json({ ok: true, data: { shareToken, url } });
    if (issuedCookie) response.headers.set('set-cookie', issuedCookie);
    return response;
  } catch (err) {
    if (isInvalidLicenseError(err)) {
      return NextResponse.json({ ok: false, error: (err as Error).message }, { status: 401 });
    }
    console.error('POST /api/projects/[id]/share failed:', err);
    return NextResponse.json({ ok: false, error: 'Could not create the share link' }, { status: 500 });
  }
}
