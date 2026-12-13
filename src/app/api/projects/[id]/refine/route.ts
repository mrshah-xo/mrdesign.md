// ============================================================
// POST /api/projects/[id]/refine - start an async refine pass
// GET  /api/projects/[id]/refine?jobId= - poll job status
//
// body: { mode: 'unslop' | 'pro_ui' }
//
// Refine passes run over an existing design system. The deterministic
// rules are instant; the unslop copy rewrite uses the LLM when
// credentials are available and degrades gracefully when not (the
// deterministic fixes always apply). Follows the same job + durable
// mirror pattern as the design pipeline.
//
// Both handlers are scoped to the caller's anonymous owner token: a
// project that is not yours returns the same 404 as a missing one
// (no existence leak), and the ownership check runs BEFORE any job
// is queued. Mutating POST is rate limited per owner.
// ============================================================

import { after } from 'next/server';
import { NextRequest, NextResponse } from 'next/server';
import type { RefineChange, RefineMode, RefineResult } from '@/lib/types';
import { db } from '@/lib/db';
import { normalizeTokens, userKeyFromRequest } from '@/lib/server/ai';
import { llmUnslopCopy, mergeMarkdownSection, proUiSpecSection, proUiTokens, unslopAuditSection, unslopTokens } from '@/lib/server/refine';
import { parseAnalysisRow, parseDesignRow, safeJsonParse } from '@/lib/server/export';
import {
  createJob,
  findFreshDbRunningJob,
  findRunningJob,
  finishJob,
  getDbJob,
  getJob,
  jobStartTs,
  JOB_HEARTBEAT_STALE_MS,
  persistNewJob,
  publicJob,
  setJobProgress,
  syntheticJob,
  STALE_JOB_MS,
  JOB_TS_SKEW_MS,
} from '@/lib/server/jobs';
import { isInvalidLicenseError, getOrCreateOwnerToken, ownsProject } from '@/lib/server/owner';
import { rateLimit } from '@/lib/server/rate-limit';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
// Vercel: `after()` keeps the invocation alive past the POST response.
// Only the unslop LLM copy rewrite is slow; pro_ui is deterministic.
export const maxDuration = 120;

const REFINE_LIMIT = 20; // passes per hour, per owner

/** Messages thrown by this codebase that are safe to show verbatim. */
const PIPELINE_MESSAGES = new Set([
  'Project has no design to refine - generate a design first',
  'Design spec could not be parsed',
]);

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

/** Wall-clock budget for the pipeline (mirrors the design pipeline). */
const PIPELINE_BUDGET_MS = 105 * 1000;
/** Skip the optional LLM copy rewrite when less than this remains. */
const LLM_MIN_BUDGET_MS = 40 * 1000;
/** Hard cap on the optional LLM copy rewrite - the pass must always finish. */
const LLM_COPY_TIMEOUT_MS = 45 * 1000;

const UNSLOP_HEADING = '## Unslop audit';
const PROUI_HEADING = '## Motion & interaction spec';

/** Shape persisted in the DesignSpec.changes column. */
interface StoredRefine {
  mode: RefineMode;
  changes: RefineChange[];
}

function isRefineMode(v: unknown): v is RefineMode {
  return v === 'unslop' || v === 'pro_ui';
}

function parseStoredRefine(json: string | null | undefined): StoredRefine | null {
  const parsed = safeJsonParse<StoredRefine | null>(json ?? null, null);
  if (!parsed || typeof parsed !== 'object' || !isRefineMode(parsed.mode) || !Array.isArray(parsed.changes)) {
    return null;
  }
  const changes = parsed.changes.filter(
    (c) =>
      c &&
      typeof c === 'object' &&
      typeof (c as RefineChange).area === 'string' &&
      typeof (c as RefineChange).before === 'string' &&
      typeof (c as RefineChange).after === 'string' &&
      typeof (c as RefineChange).why === 'string',
  ) as RefineChange[];
  return { mode: parsed.mode, changes };
}

// ---------- Background pipeline ----------

async function runRefinePipeline(
  id: string,
  jobId: string,
  mode: RefineMode,
  userKey: string | null,
): Promise<void> {
  const t0 = Date.now();
  try {
    const project = await db.project.findUnique({
      where: { id },
      include: { analysis: true, design: true },
    });
    if (!project || !project.design) {
      throw new Error('Project has no design to refine - generate a design first');
    }
    const design = parseDesignRow(project.design);
    if (!design) throw new Error('Design spec could not be parsed');

    setJobProgress(jobId, mode === 'unslop' ? 'Auditing the design for slop tells…' : 'Applying the professional interaction spec…');

    // 1. Deterministic pass (instant, always runs).
    let tokens = design.tokens;
    let changes: RefineChange[] = [];
    if (mode === 'unslop') {
      const analysis = parseAnalysisRow(project.analysis);
      const run = unslopTokens(tokens, analysis?.palette[0]?.hex, project.name);
      tokens = run.tokens;
      changes = run.changes;

      // 2. Optional LLM copy rewrite (budget-checked AND hard-capped: the
      //    deterministic fixes already applied, so any LLM trouble just
      //    means the voice pass is skipped - never a stuck pipeline).
      const remaining = PIPELINE_BUDGET_MS - (Date.now() - t0);
      if (remaining >= LLM_MIN_BUDGET_MS) {
        const rewriteTask = llmUnslopCopy(
          tokens.previewCopy,
          tokens.brand.voice,
          analysis?.industry ?? '',
          userKey,
          (message) => setJobProgress(jobId, message),
        );
        const timeoutTask = new Promise<null>((resolve) =>
          setTimeout(() => resolve(null), Math.min(LLM_COPY_TIMEOUT_MS, remaining)),
        );
        const rewritten = await Promise.race([rewriteTask, timeoutTask]);
        if (rewritten) {
          tokens = { ...tokens, previewCopy: rewritten };
          changes.push({
            area: 'Copy',
            before: 'Preview copy read like generated marketing text',
            after: 'Preview copy rewritten in the brand voice - plain and specific',
            why: 'A voice pass keeps the meaning and drops the generated rhythm; deterministic rules alone cannot do this.',
          });
        }
      }
    } else {
      const run = proUiTokens(tokens);
      tokens = run.tokens;
      changes = run.changes;
    }

    setJobProgress(jobId, 'Re-checking contrast and normalization…');
    const analysis = parseAnalysisRow(project.analysis);
    const normalized = normalizeTokens(tokens, analysis?.palette[0]?.hex, analysis?.palette[1]?.hex);

    // 3. Merge the pass section into DESIGN.md.
    setJobProgress(jobId, 'Saving the audit into DESIGN.md…');
    const markdown =
      mode === 'unslop'
        ? mergeMarkdownSection(design.markdown, UNSLOP_HEADING, unslopAuditSection(changes))
        : mergeMarkdownSection(design.markdown, PROUI_HEADING, proUiSpecSection());

    // 4. Persist (mode + changelog stored so polls and reloads get the real result).
    const stored: StoredRefine = { mode, changes };
    await db.$transaction([
      db.designSpec.update({
        where: { projectId: id },
        data: { tokens: JSON.stringify(normalized), markdown, changes: JSON.stringify(stored) },
      }),
      db.project.update({ where: { id }, data: { status: 'design_ready' } }),
    ]);

    finishJob(jobId, 'done');
  } catch (err) {
    console.error(`POST /api/projects/[id]/refine pipeline failed for ${id} (${mode}):`, err);
    // Trim to a user-safe message: controlled codebase throws pass through,
    // provider/stack/system messages never reach the job record.
    finishJob(jobId, 'error', pipelineError(err, 'Refine pass failed'));
  }
}

// ---------- POST: start the pass (returns immediately) ----------

export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const limited = rateLimit(req, 'refine', REFINE_LIMIT);
    if (limited) {
      return NextResponse.json({ ok: false, error: limited }, { status: 429 });
    }
    const { id } = await params;
    const { token, issuedCookie } = await getOrCreateOwnerToken(req);
    let body: Record<string, unknown>;
    try {
      body = (await req.json()) as Record<string, unknown>;
    } catch {
      return NextResponse.json({ ok: false, error: 'Invalid JSON body' }, { status: 400 });
    }
    if (!isRefineMode(body.mode)) {
      return NextResponse.json({ ok: false, error: "mode must be 'unslop' or 'pro_ui'" }, { status: 400 });
    }
    const mode = body.mode;

    // Ownership gate BEFORE any job is queued: strangers see a plain 404.
    const project = await db.project.findUnique({
      where: { id },
      include: { design: true },
    });
    if (!project || !ownsProject(project.ownerToken, token)) {
      return NextResponse.json({ ok: false, error: 'Project not found' }, { status: 404 });
    }
    if (!project.design) {
      return NextResponse.json(
        { ok: false, error: 'Design spec not found - generate a design first' },
        { status: 404 },
      );
    }

    // Reuse an in-flight refine instead of stacking duplicates.
    const running = findRunningJob(id, 'refine');
    if (running) {
      return jsonWithCookie({ ok: true, data: { job: publicJob(running) } }, issuedCookie);
    }
    const dbRunning = await findFreshDbRunningJob(id, 'refine');
    if (dbRunning) {
      return jsonWithCookie(
        { ok: true, data: { job: syntheticJob(dbRunning.id, 'refine', id, 'running', null, dbRunning.progress) } },
        issuedCookie,
      );
    }

    // Visitor's own key (BYOK) - captured here at request time and passed
    // explicitly into the background pipeline (after() detaches context).
    const userKey = userKeyFromRequest(req);
    const job = createJob('refine', id);
    await persistNewJob(job);
    after(() => runRefinePipeline(id, job.id, mode, userKey));
    return jsonWithCookie({ ok: true, data: { job: publicJob(job) } }, issuedCookie);
  } catch (err) {
    if (isInvalidLicenseError(err)) {
      return NextResponse.json({ ok: false, error: (err as Error).message }, { status: 401 });
    }
    console.error('POST /api/projects/[id]/refine failed:', err);
    return NextResponse.json(
      { ok: false, error: 'Could not start the refine pass' },
      { status: 500 },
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
      if (job.status === 'running' || job.status === 'error') {
        return jsonWithCookie({ ok: true, data: { job: publicJob(job) } }, issuedCookie);
      }
      return jsonWithCookie({ ok: true, data: await donePayload(id, jobId) }, issuedCookie);
    }

    // Serverless fallback: derive state from the durable mirror.
    const dbJob = await getDbJob(jobId);
    if (dbJob && dbJob.projectId === id) {
      if (dbJob.status === 'done') {
        return jsonWithCookie({ ok: true, data: await donePayload(id, jobId) }, issuedCookie);
      }
      if (dbJob.status === 'error') {
        return jsonWithCookie(
          { ok: true, data: { job: syntheticJob(jobId, 'refine', id, 'error', dbJob.error ?? 'Refine pass failed. Please run it again.') } },
          issuedCookie,
        );
      }
      if (Date.now() - dbJob.updatedAt.getTime() < JOB_HEARTBEAT_STALE_MS) {
        return jsonWithCookie(
          { ok: true, data: { job: syntheticJob(jobId, 'refine', id, 'running', null, dbJob.progress) } },
          issuedCookie,
        );
      }
      return jsonWithCookie(
        { ok: true, data: { job: syntheticJob(jobId, 'refine', id, 'error', 'Refine pass was interrupted before it finished. Please run it again.') } },
        issuedCookie,
      );
    }

    // No mirror row: fall back to timestamps.
    const startTs = jobStartTs(jobId);
    if (startTs === null) {
      return jsonWithCookie(
        { ok: true, data: { job: syntheticJob(jobId, 'refine', id, 'error', 'Refine status could not be tracked. Please run it again.') } },
        issuedCookie,
      );
    }
    const fullProject = await db.project.findUnique({ where: { id }, include: { design: true } });
    const design = fullProject?.design ?? null;
    if (design && design.updatedAt.getTime() >= startTs - JOB_TS_SKEW_MS) {
      return jsonWithCookie({ ok: true, data: await donePayload(id, jobId) }, issuedCookie);
    }
    if (Date.now() - startTs > STALE_JOB_MS) {
      return jsonWithCookie(
        { ok: true, data: { job: syntheticJob(jobId, 'refine', id, 'error', 'Refine pass was interrupted before it finished. Please run it again.') } },
        issuedCookie,
      );
    }
    return jsonWithCookie(
      { ok: true, data: { job: syntheticJob(jobId, 'refine', id, 'running') } },
      issuedCookie,
    );
  } catch (err) {
    if (isInvalidLicenseError(err)) {
      return NextResponse.json({ ok: false, error: (err as Error).message }, { status: 401 });
    }
    console.error('GET /api/projects/[id]/refine failed:', err);
    return NextResponse.json(
      { ok: false, error: 'Could not check refine status' },
      { status: 500 },
    );
  }
}

/** Done payload: refreshed design + persisted changelog from the last pass. */
async function donePayload(id: string, jobId: string): Promise<{ job: ReturnType<typeof publicJob>; design: RefineResult['design']; changes: RefineChange[]; mode: RefineMode }> {
  const project = await db.project.findUnique({ where: { id }, include: { design: true } });
  const design = parseDesignRow(project?.design ?? null);
  if (!design) throw new Error('Refine finished but no design was saved');
  const stored = parseStoredRefine(project?.design?.changes ?? null);
  return {
    job: syntheticJob(jobId, 'refine', id, 'done'),
    design,
    changes: stored?.changes ?? [],
    mode: stored?.mode ?? 'unslop',
  };
}
