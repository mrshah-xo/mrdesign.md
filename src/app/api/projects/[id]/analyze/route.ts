// ============================================================
// POST /api/projects/[id]/analyze - start async VLM analysis job
// GET  /api/projects/[id]/analyze?jobId= - poll job status
//
// Vision analysis (VLM + pixel palette merge) can take 15-60s+.
// POST returns a job id immediately while the pipeline runs in
// the background; the frontend polls GET until done. Deletes any
// derived DesignSpec on completion.
//
// Both handlers are scoped to the caller's anonymous owner token:
// a project that is not yours returns the same 404 as a missing
// one (no existence leak), and POST is rate limited per owner.
// ============================================================

import { after } from 'next/server';
import { NextRequest, NextResponse } from 'next/server';
import type { PaletteColor } from '@/lib/types';
import { db } from '@/lib/db';
import {
  assertAiUsable,
  isMissingUserKey,
  userKeyFromRequest,
  visionJson,
} from '@/lib/server/ai';
import { ANALYSIS_SYSTEM, buildAnalysisPrompt } from '@/lib/server/prompts';
import {
  colorNameFromHex,
  extractPixelColors,
  hexToRgb,
  normalizeLogo,
  rgbDistance,
} from '@/lib/server/logo-image';
import {
  buildBackgroundSuggestion,
  parseBackgroundSuggestion,
} from '@/lib/server/background-suggestion';
import {
  createJob,
  finishJob,
  findRunningJob,
  getJob,
  jobStartTs,
  publicJob,
  syntheticJob,
  JOB_TS_SKEW_MS,
  STALE_JOB_MS,
} from '@/lib/server/jobs';
import { isInvalidLicenseError, getOrCreateOwnerToken, ownsProject } from '@/lib/server/owner';
import { rateLimit } from '@/lib/server/rate-limit';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
// Vercel: `after()` keeps the invocation alive past the POST response.
export const maxDuration = 60;

const ANALYZE_LIMIT = 20; // runs per hour, per owner

const HEX_RE = /^#[0-9A-Fa-f]{6}$/;

/** Messages thrown by this codebase that are safe to show verbatim. */
const PIPELINE_MESSAGES = new Set(['Project not found']);

function pipelineError(err: unknown, fallback: string): string {
  const msg = err instanceof Error ? err.message : '';
  return PIPELINE_MESSAGES.has(msg) ? msg : fallback;
}

/** JSON response that also sets the owner cookie when it was minted here. */
function jsonWithCookie(
  body: Record<string, unknown>,
  issuedCookie: string | null,
  status = 200,
): NextResponse {
  const res = NextResponse.json(body, { status });
  if (issuedCookie) res.headers.set('set-cookie', issuedCookie);
  return res;
}

function str(v: unknown): string | null {
  return typeof v === 'string' && v.trim() ? v.trim() : null;
}

function normalizeVlmPalette(raw: unknown): PaletteColor[] {
  if (!Array.isArray(raw)) return [];
  const out: PaletteColor[] = [];
  for (const entry of raw) {
    if (!entry || typeof entry !== 'object') continue;
    const e = entry as Record<string, unknown>;
    if (typeof e.hex !== 'string' || !HEX_RE.test(e.hex.trim())) continue;
    const hex = e.hex.trim();
    const weightNum = Number(e.weight);
    out.push({
      hex,
      name: str(e.name) ?? colorNameFromHex(hex),
      weight: Number.isFinite(weightNum) ? Math.max(0, Math.min(100, Math.round(weightNum))) : 20,
    });
  }
  return out.slice(0, 10);
}

// ---------- Background pipeline ----------

/** Analysis pipeline: VLM + deterministic pixel palette merge, persisted to DB. */
async function runAnalysisPipeline(id: string, jobId: string, userKey: string | null): Promise<void> {
  try {
    const project = await db.project.findUnique({ where: { id } });
    if (!project) {
      throw new Error('Project not found');
    }

    // 1. Normalize the logo into a clean PNG for the VLM.
    const { base64 } = await normalizeLogo(project.logoData);

    // 2. VLM analysis (non-fatal: pixel palette + fallbacks keep the pipeline alive).
    let vlm: Record<string, unknown> = {};
    try {
      vlm = await visionJson<Record<string, unknown>>(
        `${ANALYSIS_SYSTEM}\n\n${buildAnalysisPrompt(project.name, project.description)}`,
        base64,
        3,
        userKey,
      );
    } catch (err) {
      console.error(`VLM analysis failed for project ${id}:`, err instanceof Error ? err.message : err);
    }

    // 3. Deterministic pixel palette.
    const pixelPalette = await extractPixelColors(project.logoData);
    const vlmPalette = normalizeVlmPalette(vlm.palette);

    // 4. Merge: pixel entries adopt near VLM names; extra VLM colors appended.
    const merged: PaletteColor[] = pixelPalette.map((p) => {
      const near = vlmPalette.find(
        (v) => rgbDistance(hexToRgb(p.hex), hexToRgb(v.hex)) < 60 && v.name.length > 0,
      );
      return near ? { ...p, name: near.name } : p;
    });
    for (const v of vlmPalette) {
      const isClose = merged.some((m) => rgbDistance(hexToRgb(m.hex), hexToRgb(v.hex)) < 60);
      if (!isClose) merged.push({ hex: v.hex, name: v.name, weight: 20 });
    }
    const palette = merged.slice(0, 8).sort((a, b) => b.weight - a.weight);

    // 5. Build AnalysisData with safe fallbacks.
    const styleTags = (Array.isArray(vlm.styleTags) ? vlm.styleTags : [])
      .filter((t): t is string => typeof t === 'string' && t.trim().length > 0)
      .map((t) => t.trim())
      .filter((t, i, arr) => arr.indexOf(t) === i)
      .slice(0, 8);
    const trustSignals = (Array.isArray(vlm.trustSignals) ? vlm.trustSignals : [])
      .filter((t): t is string => typeof t === 'string' && t.trim().length > 0)
      .map((t) => t.trim())
      .slice(0, 6);
    const rawTemperature = str(vlm.temperature)?.toLowerCase();
    const temperature = ['warm', 'cool', 'neutral'].includes(rawTemperature ?? '')
      ? rawTemperature!
      : 'neutral';

    // Recommended page backdrop: deterministic palette derivation, with the
    // VLM's tone/reason merged in when it returned a usable one.
    const rawVlmBackground =
      vlm.background && typeof vlm.background === 'object' && !Array.isArray(vlm.background)
        ? (vlm.background as Record<string, unknown>)
        : {};
    const background = buildBackgroundSuggestion(
      analysisPaletteForBackground(palette),
      typeof rawVlmBackground.tone === 'string' ? rawVlmBackground.tone : null,
      typeof rawVlmBackground.reason === 'string' ? rawVlmBackground.reason : null,
    );

    const analysis = {
      palette: palette.length
        ? palette
        : [{ hex: '#71717A', name: 'Neutral Gray', weight: 100 }],
      styleTags,
      mood: str(vlm.mood) ?? 'Neutral and modern',
      temperature,
      industry: str(vlm.industry) ?? 'General',
      audienceGuess: str(vlm.audienceGuess) ?? 'General audience',
      trustSignals,
      description: str(vlm.description) ?? '',
      background,
    };

    // 6. Upsert analysis + invalidate derived design + advance status.
    const record = {
      palette: JSON.stringify(analysis.palette),
      styleTags: JSON.stringify(analysis.styleTags),
      mood: analysis.mood,
      temperature: analysis.temperature,
      industry: analysis.industry,
      audienceGuess: analysis.audienceGuess,
      trustSignals: JSON.stringify(analysis.trustSignals),
      description: analysis.description,
      backgroundSuggestion: JSON.stringify(analysis.background),
    };
    await db.$transaction([
      db.logoAnalysis.upsert({
        where: { projectId: id },
        update: record,
        create: { projectId: id, ...record },
      }),
      db.designSpec.deleteMany({ where: { projectId: id } }),
      db.project.update({ where: { id }, data: { status: 'analyzed' } }),
    ]);

    finishJob(jobId, 'done');
  } catch (err) {
    console.error(`POST /api/projects/[id]/analyze pipeline failed for ${id}:`, err);
    finishJob(jobId, 'error', pipelineError(err, 'Logo analysis failed'));
  }
}

// ---------- POST: start analysis (returns immediately) ----------

export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const limited = rateLimit(req, 'analyze', ANALYZE_LIMIT);
    if (limited) {
      return NextResponse.json({ ok: false, error: limited }, { status: 429 });
    }
    const { id } = await params;
    const { token, issuedCookie } = await getOrCreateOwnerToken(req);
    // Ownership gate BEFORE any job is queued: strangers see a plain 404.
    const project = await db.project.findUnique({ where: { id }, select: { ownerToken: true } });
    if (!project || !ownsProject(project.ownerToken, token)) {
      return NextResponse.json({ ok: false, error: 'Project not found' }, { status: 404 });
    }

    // Visitor's own key (BYOK) - captured here at request time and passed
    // explicitly into the background pipeline (after() detaches context).
    const userKey = userKeyFromRequest(req);

    // Reuse an in-flight run instead of stacking duplicates.
    const running = findRunningJob(id, 'analyze');
    if (running) {
      return jsonWithCookie({ ok: true, data: { job: publicJob(running) } }, issuedCookie);
    }

    // BYOK gate: reject before starting when no usable credentials exist.
    await assertAiUsable(userKey);

    const job = createJob('analyze', id);
    // `after()` keeps the serverless invocation alive past the POST response
    // (no-op overhead on long-lived servers).
    after(() => runAnalysisPipeline(id, job.id, userKey));
    return jsonWithCookie({ ok: true, data: { job: publicJob(job) } }, issuedCookie);
  } catch (err) {
    if (isInvalidLicenseError(err)) {
      return NextResponse.json({ ok: false, error: (err as Error).message }, { status: 401 });
    }
    console.error('POST /api/projects/[id]/analyze failed:', err);
    const missing = isMissingUserKey(err);
    return NextResponse.json(
      {
        ok: false,
        // BYOK rejections are controlled messages; anything else is generic.
        error: missing && err instanceof Error ? err.message : 'Could not start logo analysis',
        ...(missing ? { requiresUserKey: true } : {}),
      },
      { status: missing ? 401 : 500 },
    );
  }
}

// ---------- GET: poll job status ----------

export async function GET(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params;
    const { token, issuedCookie } = await getOrCreateOwnerToken(req);
    // Status polling is scoped to the owner too - job ids are not capabilities.
    const project = await db.project.findUnique({ where: { id }, select: { ownerToken: true } });
    if (!project || !ownsProject(project.ownerToken, token)) {
      return NextResponse.json({ ok: false, error: 'Project not found' }, { status: 404 });
    }
    const jobId = req.nextUrl.searchParams.get('jobId');
    if (!jobId) {
      return NextResponse.json({ ok: false, error: 'jobId query parameter is required' }, { status: 400 });
    }
    const job = getJob(jobId);
    if (job && job.projectId === id) {
      if (job.status !== 'done') {
        return jsonWithCookie({ ok: true, data: { job: publicJob(job) } }, issuedCookie);
      }
      return jsonWithCookie({ ok: true, data: await donePayload(id, job.id) }, issuedCookie);
    }

    // Serverless fallback: this instance never saw the in-memory job.
    // Derive the state from DB timestamps instead of failing with 404.
    return jsonWithCookie({ ok: true, data: await fallbackJobPayload(id, jobId) }, issuedCookie);
  } catch (err) {
    if (isInvalidLicenseError(err)) {
      return NextResponse.json({ ok: false, error: (err as Error).message }, { status: 401 });
    }
    console.error('GET /api/projects/[id]/analyze failed:', err);
    return NextResponse.json(
      { ok: false, error: 'Could not check analysis status' },
      { status: 500 },
    );
  }
}

/** Done payload shared by the in-memory fast path and the DB fallback. */
async function donePayload(
  id: string,
  jobId: string,
): Promise<{ job: ReturnType<typeof publicJob>; analysis: Record<string, unknown> }> {
  const project = await db.project.findUnique({ where: { id }, include: { analysis: true } });
  if (!project || !project.analysis) {
    throw new Error('Generation finished but no analysis was saved');
  }
  return {
    job: syntheticJob(jobId, 'analyze', id, 'done'),
    analysis: {
      palette: JSON.parse(project.analysis.palette) as PaletteColor[],
      styleTags: JSON.parse(project.analysis.styleTags) as string[],
      mood: project.analysis.mood,
      temperature: project.analysis.temperature,
      industry: project.analysis.industry,
      audienceGuess: project.analysis.audienceGuess,
      trustSignals: JSON.parse(project.analysis.trustSignals) as string[],
      description: project.analysis.description,
      ...(parseBackgroundSuggestion(project.analysis.backgroundSuggestion)
        ? { background: parseBackgroundSuggestion(project.analysis.backgroundSuggestion) }
        : {}),
    },
  };
}

/** Palette rows are already weight-sorted; plain copy for the builder. */
function analysisPaletteForBackground(palette: PaletteColor[]): PaletteColor[] {
  return palette.map((c) => ({ hex: c.hex, name: c.name, weight: c.weight }));
}

/**
 * Reconstruct job state from DB timestamps when the in-memory job is
 * unavailable (poll landed on a different serverless instance).
 */
async function fallbackJobPayload(
  id: string,
  jobId: string,
): Promise<{ job: ReturnType<typeof publicJob>; analysis?: Record<string, unknown> }> {
  const startTs = jobStartTs(jobId);
  if (startTs === null) {
    return {
      job: syntheticJob(jobId, 'analyze', id, 'error', 'Analysis status could not be tracked. Please run analysis again.'),
    };
  }
  const project = await db.project.findUnique({ where: { id }, include: { analysis: true } });
  const analysis = project?.analysis ?? null;
  if (analysis && project) {
    const savedDuringJob =
      analysis.createdAt.getTime() >= startTs - JOB_TS_SKEW_MS ||
      project.updatedAt.getTime() >= startTs - JOB_TS_SKEW_MS;
    if (savedDuringJob) {
      // The pipeline completed on another instance and saved the analysis.
      return await donePayload(id, jobId);
    }
  }
  if (Date.now() - startTs > STALE_JOB_MS) {
    return {
      job: syntheticJob(
        jobId,
        'analyze',
        id,
        'error',
        'Logo analysis was interrupted before it finished (often a deployment time limit). Please run it again.',
      ),
    };
  }
  return { job: syntheticJob(jobId, 'analyze', id, 'running') };
}
