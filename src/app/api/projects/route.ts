// ============================================================
// POST /api/projects - create project from multipart logo upload
// GET  /api/projects - list ONLY the caller's projects (createdAt desc)
// ============================================================
//
// Security model (code review fixes):
//  - Every visitor carries an anonymous owner token in an httpOnly
//    cookie; the listing filters by it. Strangers never see each
//    other's projects, names, descriptions or logos.
//  - The list ships 96px thumbnails instead of full 5MB base64 logos.
//  - Uploads are validated server-side (magic bytes) and SVGs are
//    sanitized + rasterized (src/lib/server/upload-validate.ts).
//  - Creation is rate limited per caller.

import { NextRequest, NextResponse } from 'next/server';
import type { ProjectSummary } from '@/lib/types';
import { db } from '@/lib/db';
import { toProjectSummary } from '@/lib/server/export';
import { isInvalidLicenseError, getOrCreateOwnerToken } from '@/lib/server/owner';
import { rateLimit } from '@/lib/server/rate-limit';
import { checkProjectQuota, consumeProject } from '@/lib/server/plans';
import { LogoValidationError, thumbnailFromStored, validateLogoUpload } from '@/lib/server/upload-validate';
import { withSchemaRetry } from '@/lib/server/ensure-schema';

export const runtime = 'nodejs';
export const maxDuration = 300;

/** Project creations allowed per caller per hour. */
const CREATE_LIMIT = 12;
/** Thumbnails cached in-process keyed by updatedAt so list refreshes stay cheap. */
const THUMB_CACHE = new Map<string, string>();

export async function GET(req: NextRequest) {
  try {
    const { token, issuedCookie } = await getOrCreateOwnerToken(req);
    const projects = await withSchemaRetry(() =>
      db.project.findMany({ where: { ownerToken: token }, orderBy: { createdAt: 'desc' } }),
    );

    const summaries: ProjectSummary[] = [];
    for (const project of projects) {
      let thumb = THUMB_CACHE.get(`${project.id}:${project.updatedAt.toISOString()}`);
      if (!thumb) {
        thumb = (await thumbnailFromStored(project.logoData)) ?? project.logoData;
        THUMB_CACHE.set(`${project.id}:${project.updatedAt.toISOString()}`, thumb);
        if (THUMB_CACHE.size > 200) {
          const oldest = THUMB_CACHE.keys().next().value;
          if (oldest) THUMB_CACHE.delete(oldest);
        }
      }
      summaries.push(toProjectSummary(project, { thumbnailUrl: thumb }));
    }

    const response = NextResponse.json({ ok: true, data: { projects: summaries } });
    if (issuedCookie) response.headers.set('set-cookie', issuedCookie);
    return response;
  } catch (err) {
    if (isInvalidLicenseError(err)) {
      return NextResponse.json({ ok: false, error: (err as Error).message }, { status: 401 });
    }
    console.error('GET /api/projects failed:', err);
    return NextResponse.json({ ok: false, error: 'Failed to list projects' }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const limited = rateLimit(req, 'projects.create', CREATE_LIMIT);
    if (limited) {
      return NextResponse.json({ ok: false, error: limited }, { status: 429 });
    }

    const form = await req.formData().catch(() => null);
    if (!form) {
      return NextResponse.json(
        { ok: false, error: 'Expected multipart/form-data with fields "file", "name"' },
        { status: 400 },
      );
    }

    // --- name ---
    const nameRaw = form.get('name');
    if (typeof nameRaw !== 'string' || !nameRaw.trim()) {
      return NextResponse.json({ ok: false, error: 'Project name is required' }, { status: 400 });
    }
    const name = nameRaw.trim();
    if (name.length > 80) {
      return NextResponse.json(
        { ok: false, error: 'Project name must be 1-80 characters' },
        { status: 400 },
      );
    }

    // --- description (optional) ---
    const descriptionRaw = form.get('description');
    const description =
      typeof descriptionRaw === 'string' ? descriptionRaw.trim().slice(0, 1000) : '';

    // --- file ---
    const file = form.get('file');
    if (!(file instanceof File)) {
      return NextResponse.json(
        { ok: false, error: 'Logo file is required (field "file")' },
        { status: 400 },
      );
    }
    if (file.size > 5 * 1024 * 1024) {
      return NextResponse.json({ ok: false, error: 'Logo file exceeds the 5MB limit' }, { status: 400 });
    }
    const bytes = Buffer.from(await file.arrayBuffer());

    // Server-side validation: magic bytes vs declared type, SVG
    // sanitize + rasterize, thumbnail render. Throws LogoValidationError
    // with a user-safe message on any rejection.
    const logo = await validateLogoUpload(file.type, bytes);

    // Ownership: mint (or reuse) the caller's anonymous token and stamp
    // it on the row so only this browser can ever read or delete it.
    const { token, issuedCookie } = await getOrCreateOwnerToken(req);

    // Plan quota (monetization): free accounts can start a bounded
    // number of projects per calendar month. Checked after the token
    // resolves and before the expensive create, with the minted cookie
    // attached so a first visit that hits the wall still gets its
    // identity (the caller then sees exactly which projects exist).
    const quota = await checkProjectQuota(token);
    if (!quota.allowed) {
      const res = NextResponse.json(
        { ok: false, error: quota.reason, upgrade: true },
        { status: 402 },
      );
      if (issuedCookie) res.headers.set('set-cookie', issuedCookie);
      return res;
    }

    // withSchemaRetry: the row carries ownerToken, one of the columns the
    // self-healing baseline adds on databases created before ownership
    // shipped. Without the wrapper, a stale database would 500 right here
    // (P2022) instead of healing first - the exact "Could not create
    // project" report. Same contract as every other route.
    const project = await withSchemaRetry(() =>
      db.project.create({
        data: { name, description, logoData: logo.logoDataUrl, logoMime: logo.mime, ownerToken: token, status: 'uploaded' },
      }),
    );
    // Count the project against the caller's monthly quota - after the
    // row exists, never on a failed attempt.
    await consumeProject(token);

    const response = NextResponse.json(
      { ok: true, data: toProjectSummary(project, { thumbnailUrl: logo.thumbnailDataUrl }) },
      { status: 201 },
    );
    if (issuedCookie) response.headers.set('set-cookie', issuedCookie);
    return response;
  } catch (err) {
    if (isInvalidLicenseError(err)) {
      return NextResponse.json({ ok: false, error: (err as Error).message }, { status: 401 });
    }
    if (err instanceof LogoValidationError) {
      return NextResponse.json({ ok: false, error: err.message }, { status: 400 });
    }
    console.error('POST /api/projects failed:', err);
    return NextResponse.json({ ok: false, error: 'Failed to create project' }, { status: 500 });
  }
}
