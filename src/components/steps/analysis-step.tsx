'use client'

import type { ReactNode } from 'react'
import { ArrowRight, Copy, Layers2, ScanSearch, ShieldCheck, Smile, Sun, Wallpaper } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { DesignGenerating } from '@/components/wizard/design-generating'
import { ANALYSIS_MESSAGES } from '@/components/wizard/progress-messages'
import { copyToClipboard } from '@/lib/client/api'
import { mixHex, readableOn } from '@/lib/template-tokens'
import type { AnalysisData, BackgroundSuggestion, ProjectDetail } from '@/lib/types'

interface AnalysisStepProps {
  project: ProjectDetail
  analyzing: boolean
  onRunAnalysis: () => Promise<void>
  onContinue: () => void
}

/** Rough relative luminance (0 = black, 1 = white) for teaser contrast work. */
function hexLum(hex: string): number {
  const m = /^#([0-9A-Fa-f]{6})$/.exec(hex)
  if (!m) return 1
  const n = parseInt(m[1], 16)
  const r = (n >> 16) & 255
  const g = (n >> 8) & 255
  const b = n & 255
  return (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255
}

function InfoCard({
  icon,
  label,
  value,
}: {
  icon: ReactNode
  label: string
  value: string
}) {
  return (
    <div className="rounded-lg border border-border bg-card p-4 shadow-sm">
      <div className="flex items-center gap-1.5 text-xs font-medium uppercase tracking-wide text-gray-400">
        {icon}
        {label}
      </div>
      <p className="mt-1.5 text-sm font-medium text-gray-800 dark:text-gray-200">{value || '-'}</p>
    </div>
  )
}

/** Showcases the recommended page backdrop derived from the logo. */
function BackgroundCard({ background }: { background: BackgroundSuggestion }) {
  const isGradient = background.mode === 'gradient' && background.to !== background.from
  const css = isGradient
    ? { backgroundImage: `linear-gradient(165deg, ${background.from} 0%, ${background.to} 100%)` }
    : { backgroundColor: background.from }
  const copyHex = (hex: string) => {
    void copyToClipboard(hex)
      .then(() => toast.success(`Copied ${hex}`))
      .catch(() => toast.error('Could not copy to clipboard'))
  }
  return (
    <section aria-labelledby="bg-heading">
      <div className="mb-3 flex items-baseline justify-between">
        <h2 id="bg-heading" className="text-lg font-semibold text-gray-900 dark:text-gray-50">
          Suggested page background
        </h2>
      </div>
      <div className="overflow-hidden rounded-lg border border-border bg-card shadow-sm">
        <div
          className="flex h-28 items-end justify-between p-4"
          style={css}
          role="img"
          aria-label={`${background.tone} ${background.mode} page background preview: ${background.from}${isGradient ? ` to ${background.to}` : ''}`}
        >
          <span
            className={`rounded-full px-2.5 py-1 text-[11px] font-semibold capitalize ${
              background.tone === 'light' ? 'bg-black/10 text-black/70' : 'bg-white/10 text-white/80'
            }`}
          >
            {background.tone} canvas · {background.mode}
          </span>
          <span className="flex gap-1.5">
            {([background.from, isGradient ? background.to : null] as const)
              .filter((hex): hex is string => Boolean(hex))
              .map((hex, i) => (
                <button
                  key={`${hex}-${i}`}
                  type="button"
                  onClick={() => copyHex(hex)}
                  className="rounded-md bg-black/10 px-2 py-1 font-mono text-[10px] text-black/70 backdrop-blur-sm transition-colors hover:bg-black/20 dark:bg-white/10 dark:text-white/80 dark:hover:bg-white/20"
                  aria-label={`Copy ${hex}`}
                >
                  <Copy className="mr-1 inline size-3" aria-hidden />
                  {hex}
                </button>
              ))}
          </span>
        </div>
        <div className="flex items-start gap-2.5 p-4">
          {isGradient ? (
            <Layers2 className="mt-0.5 size-4 shrink-0 text-ink-600 dark:text-ink-300" aria-hidden />
          ) : (
            <Wallpaper className="mt-0.5 size-4 shrink-0 text-ink-600 dark:text-ink-300" aria-hidden />
          )}
          <p className="text-sm leading-relaxed text-gray-700 dark:text-gray-300">{background.reason}</p>
        </div>
      </div>
    </section>
  )
}

export function AnalysisStep({ project, analyzing, onRunAnalysis, onContinue }: AnalysisStepProps) {
  // ---------------- No analysis yet ----------------
  if (!project.analysis) {
    if (analyzing) {
      return (
        <div className="rounded-lg border border-border bg-card shadow-sm">
          <DesignGenerating messages={ANALYSIS_MESSAGES} subtext="Up to 40 seconds." />
        </div>
      )
    }
    return (
      <section className="rounded-lg border border-border bg-card p-8 text-center shadow-sm">
        <div className="mx-auto flex size-12 items-center justify-center rounded-lg bg-ink-50 text-ink-600 dark:bg-ink-500/10 dark:text-ink-300">
          <ScanSearch className="size-5" />
        </div>
        <h2 className="mt-4 text-lg font-semibold text-gray-900 dark:text-gray-50">Run AI analysis</h2>
        <Button
          onClick={() => void onRunAnalysis()}
          className="mt-6"
        >
          <ScanSearch className="size-4" />
          Run AI analysis
        </Button>
      </section>
    )
  }

  // ---------------- Analysis ready ----------------
  const analysis: AnalysisData = project.analysis

  // Payoff palette: the dominant color drives the quick-look teaser surfaces.
  const sortedPalette = [...analysis.palette].sort((a, b) => b.weight - a.weight)
  const primaryHex =
    sortedPalette.find((c) => /^#[0-9A-Fa-f]{6}$/.test(c.hex))?.hex ?? '#18181b'
  const canvasHex =
    analysis.background?.from && /^#[0-9A-Fa-f]{6}$/.test(analysis.background.from)
      ? analysis.background.from
      : mixHex(primaryHex, '#ffffff', 0.88)
  const teaserFg = readableOn(canvasHex)
  const teaserMuted = mixHex(canvasHex, teaserFg, 0.52)
  const teaserBorder = mixHex(canvasHex, teaserFg, 0.16)
  const teaserCard = mixHex(canvasHex, teaserFg, 0.04)
  const teaserPrimary = hexLum(primaryHex) > 0.82 ? mixHex(primaryHex, '#000000', 0.3) : primaryHex

  const copyHex = (hex: string) => {
    void copyToClipboard(hex)
      .then(() => toast.success(`Copied ${hex}`))
      .catch(() => toast.error('Could not copy to clipboard'))
  }

  return (
    <div className="space-y-6">
      {/* Payoff: extracted palette + quick-look teaser, front and center */}
      <section
        aria-labelledby="payoff-heading"
        className="overflow-hidden rounded-lg border border-border bg-card shadow-sm"
      >
        <div className="grid lg:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)]">
          {/* Palette strip - weighted by dominance, click to copy */}
          <div className="min-w-0 p-5 sm:p-6">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="min-w-0">
                <h2 id="payoff-heading" className="text-lg font-semibold text-gray-900 dark:text-gray-50">
                  Color signature
                </h2>
                <p className="mt-0.5 text-xs text-muted-foreground">
                  Extracted straight from your logo - click a swatch to copy its hex.
                </p>
              </div>
              <Badge
                variant="outline"
                className="border-ink-200 bg-ink-50 text-ink-700 dark:border-ink-500/30 dark:bg-ink-500/10 dark:text-ink-300"
              >
                {analysis.palette.length} {analysis.palette.length === 1 ? 'color' : 'colors'}
              </Badge>
            </div>

            <div
              className="mt-4 flex h-16 overflow-hidden rounded-lg border border-border shadow-sm"
              role="list"
              aria-label="Extracted palette, widest swatch is the dominant color"
            >
              {analysis.palette.map((color) => (
                <button
                  key={`${color.hex}-${color.name}`}
                  type="button"
                  role="listitem"
                  onClick={() => copyHex(color.hex)}
                  className="group relative min-w-0 cursor-pointer transition-[flex-grow,filter] hover:brightness-105 focus-visible:z-10 focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-ink-500"
                  style={{
                    backgroundColor: color.hex,
                    flexGrow: Math.max(color.weight, 2),
                    flexBasis: 0,
                  }}
                  title={`${color.name} · ${color.hex}`}
                  aria-label={`Copy ${color.hex} (${color.name})`}
                >
                  <span className="pointer-events-none absolute inset-x-0 bottom-0 hidden bg-black/35 py-0.5 text-center font-mono text-[9px] text-white group-hover:block group-focus-visible:block">
                    {color.hex}
                  </span>
                </button>
              ))}
            </div>

            <ul className="mt-3 flex flex-wrap gap-x-4 gap-y-1.5">
              {analysis.palette.map((color) => (
                <li key={`${color.hex}-${color.name}-legend`} className="flex items-center gap-1.5 text-xs">
                  <span
                    aria-hidden="true"
                    className="size-3 shrink-0 rounded-full border border-border"
                    style={{ backgroundColor: color.hex }}
                  />
                  <span className="font-medium text-gray-800 dark:text-gray-200">{color.name}</span>
                  <code className="font-mono text-[10px] text-muted-foreground">{color.hex}</code>
                  <span className="text-[10px] text-muted-foreground">{Math.round(color.weight)}%</span>
                </li>
              ))}
            </ul>
          </div>

          {/* Quick look: a compact taste of the system this palette becomes */}
          <div
            className="border-t border-border lg:border-l lg:border-t-0"
            style={{ background: canvasHex }}
          >
            <div className="flex h-full flex-col p-5 sm:p-6">
              <p
                className="text-[11px] font-semibold uppercase tracking-[0.14em]"
                style={{ color: teaserMuted }}
              >
                Quick look
              </p>
              <div
                className="mt-3 rounded-xl border p-4"
                style={{ background: teaserCard, borderColor: teaserBorder }}
              >
                <p className="truncate text-base font-bold tracking-tight" style={{ color: teaserFg }}>
                  {project.name}
                </p>
                <p className="mt-1 truncate text-xs" style={{ color: teaserMuted }}>
                  {[analysis.mood, analysis.industry].filter(Boolean).join(' · ') || 'Your design system'}
                </p>
                <div className="mt-3.5 flex flex-wrap items-center gap-2">
                  <span
                    className="inline-flex items-center rounded-full px-3.5 py-1.5 text-xs font-semibold"
                    style={{ background: teaserPrimary, color: readableOn(teaserPrimary) }}
                  >
                    Get started
                  </span>
                  <span
                    className="inline-flex items-center rounded-full border px-3.5 py-1.5 text-xs font-medium"
                    style={{ borderColor: teaserBorder, color: teaserMuted }}
                  >
                    Learn more
                  </span>
                </div>
                <div className="mt-4 grid grid-cols-2 gap-2">
                  {[
                    { value: '98%', label: 'Satisfaction' },
                    { value: '12k+', label: 'Teams' },
                  ].map((stat) => (
                    <div
                      key={stat.label}
                      className="rounded-lg px-3 py-2"
                      style={{ background: mixHex(canvasHex, teaserFg, 0.07) }}
                    >
                      <p className="text-sm font-bold tracking-tight" style={{ color: teaserFg }}>
                        {stat.value}
                      </p>
                      <p className="text-[10px]" style={{ color: teaserMuted }}>
                        {stat.label}
                      </p>
                    </div>
                  ))}
                </div>
              </div>
              <p className="mt-3 text-xs" style={{ color: teaserMuted }}>
                A taste of the design system this palette becomes.
              </p>
            </div>
          </div>
        </div>

        {/* Clear next step, right under the payoff */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border bg-muted/40 px-5 py-3.5 sm:px-6">
          <p className="text-xs text-muted-foreground">
            Next: tell us who it is for, then generate the full system.
          </p>
          <Button onClick={onContinue}>
            Continue to audience
            <ArrowRight className="size-4" />
          </Button>
        </div>
      </section>

      {/* Suggested page background (derived from the logo) */}
      {analysis.background && <BackgroundCard background={analysis.background} />}

      {/* Style tags */}
      {analysis.styleTags.length > 0 && (
        <section aria-labelledby="style-heading">
          <h2 id="style-heading" className="mb-3 text-lg font-semibold text-gray-900 dark:text-gray-50">
            Style tags
          </h2>
          <div className="flex flex-wrap gap-2">
            {analysis.styleTags.map((tag) => (
              <Badge
                key={tag}
                variant="outline"
                className="border-ink-200 bg-ink-50 text-ink-700 dark:border-ink-500/30 dark:bg-ink-500/10 dark:text-ink-300"
              >
                {tag}
              </Badge>
            ))}
          </div>
        </section>
      )}

      {/* Mood / temperature / industry / audience guess */}
      <section className="grid gap-4 sm:grid-cols-2">
        <InfoCard
          icon={<Smile className="size-3.5 text-ink-600 dark:text-ink-300" />}
          label="Mood"
          value={analysis.mood}
        />
        <InfoCard
          icon={<Sun className="size-3.5 text-ink-600 dark:text-ink-300" />}
          label="Temperature"
          value={analysis.temperature}
        />
        <InfoCard
          icon={<ScanSearch className="size-3.5 text-ink-600 dark:text-ink-300" />}
          label="Industry guess"
          value={analysis.industry}
        />
        <InfoCard
          icon={<ShieldCheck className="size-3.5 text-ink-600 dark:text-ink-300" />}
          label="Audience guess"
          value={analysis.audienceGuess}
        />
      </section>

      {/* Trust signals */}
      {analysis.trustSignals.length > 0 && (
        <section aria-labelledby="trust-heading">
          <h2 id="trust-heading" className="mb-3 text-lg font-semibold text-gray-900 dark:text-gray-50">
            Trust signals
          </h2>
          <ul className="space-y-2">
            {analysis.trustSignals.map((signal) => (
              <li
                key={signal}
                className="flex items-start gap-2.5 rounded-lg border border-border bg-card p-3 text-sm text-gray-700 shadow-sm dark:text-gray-300"
              >
                <ShieldCheck className="mt-0.5 size-4 shrink-0 text-ink-600 dark:text-ink-300" />
                {signal}
              </li>
            ))}
          </ul>
        </section>
      )}

      {/* Description */}
      <section aria-labelledby="desc-heading">
        <h2 id="desc-heading" className="mb-3 text-lg font-semibold text-gray-900 dark:text-gray-50">
          What we see
        </h2>
        <p className="rounded-lg border border-border bg-card p-5 text-sm leading-relaxed text-gray-700 shadow-sm dark:text-gray-300">
          {analysis.description}
        </p>
      </section>
    </div>
  )
}
