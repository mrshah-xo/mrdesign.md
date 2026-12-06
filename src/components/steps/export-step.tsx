'use client'

import { useEffect, useMemo, useState } from 'react'
import { toast } from 'sonner'
import { motion } from 'framer-motion'
import {
  ChevronDown,
  Contrast,
  Copy,
  Download,
  FileCode2,
  FileJson,
  FileText,
  Image as ImageIcon,
  Loader2,
  Package,
  PackageCheck,
  Plus,
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { api, copyToClipboard, downloadText } from '@/lib/client/api'
import { cn } from '@/lib/utils'
import { TRUST_LEVELS } from '@/lib/types'
import type { ProjectDetail } from '@/lib/types'

interface ExportStepProps {
  project: ProjectDetail
  onStartNew: () => void
}

type BusyKind = null | 'zip' | 'md' | 'tokens' | 'metadata' | 'copy'
type FileKind = 'md' | 'tokens' | 'metadata'

/** Everything the export ZIP carries (and the format=json payload mirrors). */
const PACKAGE_CONTENTS = [
  {
    icon: FileText,
    name: 'DESIGN.md',
    detail: 'The agent-ready spec',
  },
  {
    icon: FileJson,
    name: 'tokens.json',
    detail: 'Raw tokens',
  },
  {
    icon: FileJson,
    name: 'metadata.json',
    detail: 'Audience, research, score',
  },
  {
    icon: ImageIcon,
    name: 'logo.png',
    detail: 'Your original logo',
  },
  {
    icon: ImageIcon,
    name: 'brand-sheet.svg',
    detail: 'Palette + type samples',
  },
  {
    icon: FileCode2,
    name: 'tailwind.config.ts',
    detail: 'Drop-in Tailwind theme.extend',
  },
  {
    icon: FileCode2,
    name: 'shadcn-theme.css',
    detail: 'shadcn/ui CSS-variable theme for :root and .dark',
  },
  {
    icon: FileCode2,
    name: 'tokens.css',
    detail: 'Plain CSS variables',
  },
  {
    icon: FileJson,
    name: 'figma-tokens.json',
    detail: 'Tokens Studio format for Figma',
  },
  {
    icon: FileText,
    name: 'a11y-report.md',
    detail: 'WCAG contrast pass/fail for every token pair, light and dark',
  },
]

const AGENT_TIP = 'Paste DESIGN.md into Cursor, v0 or Claude Code - tokens.json imports into Tailwind.'

function trustLabel(value: string): string {
  return TRUST_LEVELS.find((t) => t.value === value)?.label ?? value
}

/**
 * One WCAG contrast pair from the export JSON's optional `a11y` payload.
 * The payload ships alongside the new artifacts; until the backend lands
 * the field is simply absent and the section stays hidden, so every read
 * is guarded and typed locally (src/lib is not widened here).
 */
interface A11yPair {
  name: string
  fg: string
  bg: string
  ratio: number
  aa: boolean
  aaa: boolean
  theme: 'light' | 'dark'
}

/** Quiet pass/fail chip styling, matching the score badge tones. AA
    failure reads red; AAA-only failure reads amber; passes read green. */
function chipTone(state: 'pass' | 'warn' | 'fail'): string {
  switch (state) {
    case 'pass':
      return 'border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-500/30 dark:bg-emerald-500/10 dark:text-emerald-400'
    case 'warn':
      return 'border-amber-200 bg-amber-50 text-amber-700 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-400'
    default:
      return 'border-red-200 bg-red-50 text-red-700 dark:border-red-500/30 dark:bg-red-500/10 dark:text-red-400'
  }
}

/** One contrast pair row: bg/fg swatches, name, ratio, AA + AAA chips. */
function PairRow({ pair }: { pair: A11yPair }) {
  return (
    <li className="flex items-center gap-2 py-1.5">
      <span className="flex shrink-0 items-center gap-0.5" aria-hidden>
        <span
          className="size-3.5 rounded-sm border border-border"
          style={{ backgroundColor: pair.bg }}
          title={`bg ${pair.bg}`}
        />
        <span
          className="size-3.5 rounded-sm border border-border"
          style={{ backgroundColor: pair.fg }}
          title={`fg ${pair.fg}`}
        />
      </span>
      <span className="min-w-0 flex-1 truncate text-xs text-gray-700 dark:text-gray-300">
        {pair.name}
      </span>
      <span className="shrink-0 font-mono text-xs tabular-nums text-muted-foreground">
        {pair.ratio.toFixed(2)}:1
      </span>
      <span className="flex shrink-0 gap-1">
        <Badge
          variant="outline"
          className={cn('px-1.5 py-0 text-[10px] font-medium', chipTone(pair.aa ? 'pass' : 'fail'))}
        >
          AA
        </Badge>
        <Badge
          variant="outline"
          className={cn(
            'px-1.5 py-0 text-[10px] font-medium',
            chipTone(pair.aaa ? 'pass' : pair.aa ? 'warn' : 'fail')
          )}
        >
          AAA
        </Badge>
      </span>
    </li>
  )
}

export function ExportStep({ project, onStartNew }: ExportStepProps) {
  const [busy, setBusy] = useState<BusyKind>(null)

  // ---------------- Contrast report (export JSON a11y payload) ----------------
  // Fetched once on mount from the same endpoint the JSON download uses.
  // A missing a11y field (backend may land after this UI) or a failed
  // fetch simply keeps the section hidden - never blocks the downloads.
  const [a11yPairs, setA11yPairs] = useState<A11yPair[] | null>(null)
  const [contrastOpen, setContrastOpen] = useState(false)

  useEffect(() => {
    let cancelled = false
    api
      .fetchExportJson(project.id)
      .then((data) => {
        if (cancelled) return
        // Cast through unknown: src/lib's ExportJson may or may not
        // declare the a11y field yet, and its shape could drift.
        const pairs = (data as unknown as { a11y?: { pairs?: A11yPair[] } }).a11y?.pairs
        setA11yPairs(Array.isArray(pairs) && pairs.length > 0 ? pairs : null)
      })
      .catch(() => {
        // Non-fatal: the package downloads work without the report.
      })
    return () => {
      cancelled = true
    }
  }, [project.id])

  const contrast = useMemo(() => {
    if (!a11yPairs) return null
    return {
      total: a11yPairs.length,
      aaPass: a11yPairs.filter((p) => p.aa).length,
      aaaPass: a11yPairs.filter((p) => p.aaa).length,
      light: a11yPairs.filter((p) => p.theme === 'light'),
      dark: a11yPairs.filter((p) => p.theme === 'dark'),
    }
  }, [a11yPairs])

  const design = project.design
  const audience = project.audience
  const palette = project.analysis?.palette ?? []
  const score = design ? Math.round(design.matchScore) : null
  const scoreTone =
    score !== null && score >= 75
      ? 'border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-500/30 dark:bg-emerald-500/10 dark:text-emerald-400'
      : score !== null && score >= 50
        ? 'border-amber-200 bg-amber-50 text-amber-700 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-400'
        : 'border-red-200 bg-red-50 text-red-700 dark:border-red-500/30 dark:bg-red-500/10 dark:text-red-400'

  const run = async (kind: Exclude<BusyKind, null>, fn: () => Promise<void>) => {
    setBusy(kind)
    try {
      await fn()
    } catch (err) {
      toast.error('Export failed', {
        description: err instanceof Error ? err.message : 'Unknown error',
      })
    } finally {
      setBusy(null)
    }
  }

  const downloadPart = (kind: FileKind) =>
    run(kind, async () => {
      const data = await api.fetchExportJson(project.id)
      if (kind === 'md') {
        downloadText('DESIGN.md', data.design_md, 'text/markdown')
      } else if (kind === 'tokens') {
        downloadText('tokens.json', JSON.stringify(data.tokens, null, 2), 'application/json')
      } else {
        downloadText('metadata.json', JSON.stringify(data.metadata, null, 2), 'application/json')
      }
    })

  return (
    <div className="space-y-6">
      {/* Summary */}
      <motion.section
        initial={{ opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.2 }}
        className="rounded-lg border border-border bg-card p-6 shadow-sm"
      >
        <div className="flex items-center gap-2">
          <span className="flex size-9 items-center justify-center rounded-lg bg-ink-50 text-ink-600 dark:bg-ink-500/10 dark:text-ink-300">
            <PackageCheck className="size-4.5" />
          </span>
          <h2 className="text-lg font-semibold text-gray-900 dark:text-gray-50">
            Your brand package is ready
          </h2>
        </div>

        <div className="mt-4 flex flex-wrap items-center gap-2">
          {score !== null && (
            <Badge variant="outline" className={scoreTone}>
              Logo fit {score}/100
            </Badge>
          )}
          {audience && (
            <>
              <Badge variant="outline" className="border-border bg-muted text-muted-foreground">
                {audience.categoryLabel}
              </Badge>
              <Badge variant="outline" className="border-border bg-muted text-muted-foreground">
                Trust need: {trustLabel(audience.trustNeed).split(' - ')[0]}
              </Badge>
            </>
          )}
        </div>

        {palette.length > 0 && (
          <div className="mt-4">
            <p className="mb-1.5 text-xs font-medium uppercase tracking-wide text-gray-400">Palette</p>
            <div className="flex overflow-hidden rounded-lg border border-border">
              {palette.slice(0, 5).map((c) => (
                <div
                  key={`${c.hex}-${c.name}`}
                  title={`${c.name} ${c.hex}`}
                  className="h-9 flex-1"
                  style={{ backgroundColor: c.hex }}
                />
              ))}
            </div>
          </div>
        )}
      </motion.section>

      {/* Package contents */}
      <section
        aria-labelledby="contents-heading"
        className="rounded-lg border border-border bg-card p-6 shadow-sm"
      >
        <h2 id="contents-heading" className="mb-4 flex items-center gap-2 text-sm font-semibold text-gray-900 dark:text-gray-50">
          <Package className="size-4 text-gray-400" />
          Package contents
        </h2>
        <ul className="space-y-3">
          {PACKAGE_CONTENTS.map(({ icon: Icon, name, detail }) => (
            <li key={name} className="flex items-start gap-3">
              <span className="mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-lg border border-border bg-muted text-gray-500">
                <Icon className="size-4" />
              </span>
              <div>
                <p className="text-sm font-medium text-gray-800 dark:text-gray-200">{name}</p>
                <p className="text-xs text-muted-foreground">{detail}</p>
              </div>
            </li>
          ))}
        </ul>
      </section>

      {/* Contrast report - collapsed by default; rendered only when the
          export JSON carries the a11y payload (the backend ships it with
          the new artifacts; until then the section stays hidden). */}
      {contrast && (
        <motion.section
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.2 }}
          aria-labelledby="contrast-heading"
          className="rounded-lg border border-border bg-card p-6 shadow-sm"
        >
          <button
            type="button"
            onClick={() => setContrastOpen((o) => !o)}
            aria-expanded={contrastOpen}
            aria-controls="contrast-report"
            className="flex w-full items-center gap-3 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background"
          >
            <span className="flex size-8 shrink-0 items-center justify-center rounded-lg border border-border bg-muted text-gray-500">
              <Contrast className="size-4" />
            </span>
            <span className="min-w-0 flex-1">
              <span
                id="contrast-heading"
                className="flex items-center gap-1.5 text-sm font-semibold text-gray-900 dark:text-gray-50"
              >
                Contrast report
                <ChevronDown
                  aria-hidden
                  className={cn(
                    'size-4 text-gray-400 transition-transform duration-200',
                    contrastOpen && 'rotate-180'
                  )}
                />
              </span>
              <span className="block text-xs text-muted-foreground">
                {contrast.aaPass} of {contrast.total} pairs pass AA
                {' · '}
                {contrast.aaaPass} of {contrast.total} pass AAA
              </span>
            </span>
          </button>

          {contrastOpen && (
            <div id="contrast-report" className="mt-4 space-y-4">
              {(
                [
                  ['Light', contrast.light],
                  ['Dark', contrast.dark],
                ] as const
              ).map(([label, pairs]) =>
                pairs.length > 0 ? (
                  <div key={label}>
                    <p className="mb-1 text-[11px] font-medium uppercase tracking-wide text-gray-400">
                      {label}
                    </p>
                    <ul className="divide-y divide-border rounded-lg border border-border px-3">
                      {pairs.map((pair) => (
                        <PairRow key={`${pair.theme}-${pair.name}`} pair={pair} />
                      ))}
                    </ul>
                  </div>
                ) : null
              )}
            </div>
          )}
        </motion.section>
      )}

      {/* Actions */}
      <section className="rounded-lg border border-border bg-card p-6 shadow-sm">
        <Button
          onClick={() => void run('zip', () => api.downloadZip(project.id, project.name))}
          disabled={busy !== null}
          className="h-10 w-full sm:w-auto"
        >
          {busy === 'zip' ? <Loader2 className="size-4 animate-spin" /> : <Download className="size-4" />}
          Download full package (.zip)
        </Button>

        <div className="mt-4 flex flex-wrap gap-2">
          {(
            [
              ['md', 'DESIGN.md'],
              ['tokens', 'tokens.json'],
              ['metadata', 'metadata.json'],
            ] as const
          ).map(([kind, label]) => (
            <Button key={kind} variant="outline" size="sm" disabled={busy !== null} onClick={() => void downloadPart(kind)}>
              {busy === kind ? <Loader2 className="size-3.5 animate-spin" /> : <Download className="size-3.5" />}
              {label}
            </Button>
          ))}
          <Button
            variant="outline"
            size="sm"
            disabled={busy !== null}
            onClick={() =>
              void run('copy', async () => {
                const data = await api.fetchExportJson(project.id)
                await copyToClipboard(data.design_md)
                toast.success('DESIGN.md copied to clipboard')
              })
            }
          >
            {busy === 'copy' ? <Loader2 className="size-3.5 animate-spin" /> : <Copy className="size-3.5" />}
            Copy DESIGN.md
          </Button>
        </div>

        <p className="mt-3 text-xs text-muted-foreground">{AGENT_TIP}</p>
      </section>

      <div className="flex justify-center pb-2">
        <Button
          onClick={onStartNew}
          variant="outline"
          className="border-ink-600 text-ink-700 hover:bg-ink-50 hover:text-ink-800 dark:border-ink-500 dark:text-ink-300 dark:hover:bg-ink-500/10"
        >
          <Plus className="size-4" />
          Start a new project
        </Button>
      </div>
    </div>
  )
}
