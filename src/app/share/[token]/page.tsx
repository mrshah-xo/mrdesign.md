// ============================================================
// /share/[token] - PUBLIC read-only design share page.
// ============================================================
//
// Server component: reads the project straight from the database by
// its share token (no fetch, no owner cookie) and renders a quiet
// read-only page: brand header, the live preview, a tokens summary
// and the server-rendered WCAG contrast report. Nothing interactive,
// nothing editable, noindex for robots. When the project exists but
// has no design yet, a calm empty state is shown instead of an error.

import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { Download, Lock } from 'lucide-react';
import { db } from '@/lib/db';
import { withSchemaRetry } from '@/lib/server/ensure-schema';
import {
  buildA11yReport,
  parseAnalysisRow,
  parseShareDesign,
} from '@/lib/server/export';
import type { A11yPair } from '@/lib/types';
import { LogoThumb } from '@/components/wizard/logo-thumb';
import { SitePreview } from '@/components/preview/site-preview';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Shared design - MrDesign.md',
  description: 'A design system shared read-only from MrDesign.md.',
  robots: { index: false, follow: false },
};

const PASS_CELL = 'font-medium text-emerald-600 dark:text-emerald-400';
const FAIL_CELL = 'font-medium text-red-600 dark:text-red-400';

function ratioClass(ratio: number): string {
  if (ratio >= 4.5) return 'font-medium text-emerald-600 dark:text-emerald-400';
  if (ratio >= 3) return 'font-medium text-amber-600 dark:text-amber-400';
  return 'font-medium text-red-600 dark:text-red-400';
}

function A11yTable({ pairs, theme }: { pairs: A11yPair[]; theme: 'light' | 'dark' }) {
  const rows = pairs.filter((p) => p.theme === theme);
  if (!rows.length) return null;
  return (
    <div className="overflow-hidden rounded-lg border border-border">
      <p className="border-b border-border bg-muted/60 px-4 py-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
        {theme === 'light' ? 'Light theme' : 'Dark theme'}
      </p>
      <div className="overflow-x-auto">
        <table className="w-full min-w-[560px] text-left text-sm">
          <thead>
            <tr className="border-b border-border text-xs uppercase tracking-wide text-muted-foreground">
              <th scope="col" className="px-4 py-2 font-medium">Pair</th>
              <th scope="col" className="px-4 py-2 font-medium">FG</th>
              <th scope="col" className="px-4 py-2 font-medium">BG</th>
              <th scope="col" className="px-4 py-2 text-right font-medium">Ratio</th>
              <th scope="col" className="px-4 py-2 text-center font-medium" title="WCAG AA, normal text (>= 4.5:1)">AA</th>
              <th scope="col" className="px-4 py-2 text-center font-medium" title="WCAG AAA (>= 7:1)">AAA</th>
              <th scope="col" className="px-4 py-2 text-center font-medium" title="WCAG AA, large text and UI (>= 3:1)">AA lg</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((p) => (
              <tr key={`${p.theme}-${p.name}`} className="border-b border-border/60 last:border-0">
                <td className="px-4 py-2 text-foreground">{p.name}</td>
                <td className="px-4 py-2 font-mono text-xs text-muted-foreground">{p.fg}</td>
                <td className="px-4 py-2 font-mono text-xs text-muted-foreground">{p.bg}</td>
                <td className={`px-4 py-2 text-right ${ratioClass(p.ratio)}`}>{p.ratio.toFixed(2)}</td>
                <td className={`px-4 py-2 text-center ${p.aa ? PASS_CELL : FAIL_CELL}`}>
                  {p.aa ? 'Pass' : 'Fail'}
                </td>
                <td className={`px-4 py-2 text-center ${p.aaa ? PASS_CELL : FAIL_CELL}`}>
                  {p.aaa ? 'Pass' : 'Fail'}
                </td>
                <td className={`px-4 py-2 text-center ${p.largeTextAa ? PASS_CELL : FAIL_CELL}`}>
                  {p.largeTextAa ? 'Pass' : 'Fail'}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

export default async function SharePage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const project = await withSchemaRetry(() =>
    db.project.findUnique({
      where: { shareToken: token },
      include: { analysis: true, design: true, themes: true },
    }),
  );
  if (!project) notFound();

  // Parsed through the shared helpers, so a corrupt stored payload can
  // never crash the public page (parseShareDesign returns null instead).
  const analysis = parseAnalysisRow(project.analysis);
  const design = parseShareDesign(project.design);
  const report = design ? buildA11yReport(design.tokens) : null;

  return (
    <div className="flex min-h-screen flex-col bg-background text-foreground">
      {/* ---------- Header ---------- */}
      <header className="border-b border-border bg-card">
        <div className="mx-auto flex w-full max-w-5xl items-center gap-3 px-4 py-4 sm:px-6">
          <LogoThumb src={project.logoData} name={project.name} size={36} />
          <div className="min-w-0 flex-1">
            <p className="font-identity text-xl leading-none text-muted-foreground">MrDesign.md</p>
            <h1 className="mt-1 truncate text-lg font-semibold">{project.name}</h1>
          </div>
          <span className="inline-flex shrink-0 items-center gap-1.5 rounded-full border border-border bg-muted px-3 py-1 text-[11px] font-medium text-muted-foreground">
            <Lock className="size-3" aria-hidden />
            Read-only
          </span>
        </div>
      </header>

      {/* ---------- Body ---------- */}
      <main className="mx-auto w-full max-w-5xl flex-1 space-y-6 px-4 py-6 sm:px-6">
        {!design ? (
          <section
            aria-live="polite"
            className="rounded-lg border border-border bg-card p-8 text-center shadow-sm"
          >
            <p className="font-identity text-3xl text-muted-foreground">MrDesign.md</p>
            <h2 className="mt-3 text-lg font-semibold">This design is not ready yet</h2>
            <p className="mx-auto mt-2 max-w-md text-sm text-muted-foreground">
              The share link is valid, but no design system has been generated for this project
              yet. Check back once the owner finishes the pipeline.
            </p>
          </section>
        ) : (
          <>
            {/* Live preview (client component; light tone by default with an in-preview toggle) */}
            <section aria-labelledby="share-preview-heading">
              <h2 id="share-preview-heading" className="sr-only">Live preview</h2>
              <SitePreview
                tokens={design.tokens}
                markdown={design.markdown}
                title={project.name}
                initialTone="light"
              />
            </section>

            {/* Tokens summary */}
            <section
              aria-labelledby="share-tokens-heading"
              className="rounded-lg border border-border bg-card p-6 shadow-sm"
            >
              <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
                <h2 id="share-tokens-heading" className="text-sm font-semibold">
                  Tokens summary
                </h2>
                <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                  <span className="rounded-full border border-border bg-muted px-2.5 py-0.5">
                    {design.tokens.typography.heading.family} headings
                  </span>
                  <span className="rounded-full border border-border bg-muted px-2.5 py-0.5">
                    {design.tokens.typography.body.family} body
                  </span>
                  <span className="rounded-full border border-border bg-muted px-2.5 py-0.5">
                    radius {design.tokens.radius.md}
                  </span>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4">
                {Object.entries(design.tokens.colors).map(([role, token]) => (
                  <div key={role} className="flex items-center gap-2.5">
                    <span
                      aria-hidden
                      className="size-8 shrink-0 rounded-md border border-border"
                      style={{ backgroundColor: token.hex }}
                    />
                    <div className="min-w-0">
                      <p className="truncate text-xs font-medium">{role}</p>
                      <p className="truncate font-mono text-[10px] text-muted-foreground">
                        {token.hex}
                      </p>
                    </div>
                  </div>
                ))}
              </div>
              {analysis && analysis.palette.length > 0 && (
                <div className="mt-5">
                  <p className="mb-1.5 text-xs font-medium uppercase tracking-wide text-muted-foreground">
                    Logo palette
                  </p>
                  <div className="flex overflow-hidden rounded-lg border border-border">
                    {analysis.palette.slice(0, 6).map((c) => (
                      <div
                        key={`${c.hex}-${c.name}`}
                        title={`${c.name} ${c.hex}`}
                        className="h-8 flex-1"
                        style={{ backgroundColor: c.hex }}
                      />
                    ))}
                  </div>
                </div>
              )}
            </section>

            {/* Contrast report */}
            {report && (
              <section
                aria-labelledby="share-a11y-heading"
                className="space-y-3 rounded-lg border border-border bg-card p-6 shadow-sm"
              >
                <h2 id="share-a11y-heading" className="text-sm font-semibold">
                  Accessibility - WCAG 2.1 contrast
                </h2>
                <A11yTable pairs={report.pairs} theme="light" />
                <A11yTable pairs={report.pairs} theme="dark" />
              </section>
            )}

            {/* Download */}
            <section className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-border bg-card p-6 shadow-sm">
              <p className="text-sm text-muted-foreground">
                Take the full spec with you - DESIGN.md plus every export artifact.
              </p>
              <a
                href={`/api/share/${encodeURIComponent(token)}/export?format=md`}
                download
                className="inline-flex items-center gap-2 rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
              >
                <Download className="size-4" aria-hidden />
                Download DESIGN.md
              </a>
            </section>
          </>
        )}
      </main>

      {/* ---------- Footer ---------- */}
      <footer className="mt-auto border-t border-border bg-muted/60 pb-[env(safe-area-inset-bottom)]">
        <div className="mx-auto w-full max-w-5xl px-4 py-4 text-center sm:px-6">
          <span className="text-xs text-muted-foreground">
            Read-only share - generated with{' '}
            <span className="font-identity text-base">MrDesign.md</span>
          </span>
        </div>
      </footer>
    </div>
  );
}
