'use client'

// ============================================================
// TemplateSuggestions - "start from a proven system" strip in the
// design step. Scores the template library against the project's
// logo analysis (deterministic, no AI call) and applies the chosen
// system straight into the editor + server, skipping blank-canvas
// work. Regenerating with AI afterwards is always one click away.
// ============================================================

import { useEffect, useState } from 'react'
import { ChevronDown, LayoutTemplate, Loader2, Sparkles } from 'lucide-react'
import { toast } from 'sonner'

import { api } from '@/lib/client/api'
import type { TemplateMeta } from '@/lib/templates'
import type { DesignData, ProjectDetail } from '@/lib/types'

interface Recommendation {
  template: TemplateMeta & { installs: number; saves: number };
  score: number;
  reasons: string[];
}

export function TemplateSuggestions({
  project,
  onApplied,
}: {
  project: ProjectDetail;
  /** Receives the applied design so the editor/preview update in place. */
  onApplied: (design: DesignData, templateName: string) => void;
}) {
  const analysis = project.analysis
  const [recos, setRecos] = useState<Recommendation[] | null>(null)
  const [loading, setLoading] = useState(false)
  const [applying, setApplying] = useState<string | null>(null)
  const [open, setOpen] = useState(false)

  useEffect(() => {
    if (!analysis || !open || recos) return
    setLoading(true)
    api
      .recommendTemplates({
        palette: (analysis.palette ?? []).map((p) => ({ hex: p.hex, weight: p.weight })),
        styleTags: analysis.styleTags ?? [],
        industry: analysis.industry || 'other',
        mood: analysis.mood,
        description: analysis.description ?? '',
      })
      .then((data) => setRecos(data.recommendations))
      .catch(() => setRecos([]))
      .finally(() => setLoading(false))
  }, [analysis, open, recos])

  if (!analysis) return null

  const handleApply = (slug: string, name: string) => {
    setApplying(slug)
    api
      .applyTemplate(project.id, slug)
      .then(({ design }) => {
        onApplied(design, name)
        toast.success(`Started from the ${name} system`, {
          description: 'Review, tune the tokens, or regenerate with AI at any time.',
        })
      })
      .catch((err) => {
        toast.error('Could not apply template', {
          description: err instanceof Error ? err.message : 'Something went wrong',
        })
      })
      .finally(() => setApplying(null))
  }

  return (
    <div className="rounded-lg border border-border bg-card shadow-sm">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        className="flex w-full items-center gap-3 px-5 py-3.5 text-left"
      >
        <span className="flex size-8 items-center justify-center rounded-lg bg-primary/10 text-primary">
          <LayoutTemplate className="size-4" />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block text-sm font-medium text-gray-900 dark:text-gray-50">
            Start from a proven system
          </span>
          <span className="block truncate text-xs text-muted-foreground">
            {recos
              ? 'Prebuilt DESIGN.md systems scored against your logo'
              : 'Skip the blank canvas - apply a curated design system in one click'}
          </span>
        </span>
        <ChevronDown
          className={'size-4 shrink-0 text-muted-foreground transition-transform duration-200 ' + (open ? 'rotate-180' : '')}
        />
      </button>

      {open && (
        <div className="border-t border-border px-5 pt-4 pb-5">
          {loading ? (
            <div className="flex items-center gap-2 py-4 text-sm text-muted-foreground">
              <Loader2 className="size-4 animate-spin" />
              Scoring the library against your logo…
            </div>
          ) : !recos || recos.length === 0 ? (
            <p className="py-4 text-sm text-muted-foreground">No recommendations available right now.</p>
          ) : (
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              {recos.slice(0, 4).map((r) => (
                <div
                  key={r.template.slug}
                  className="flex items-center gap-3 rounded-lg border border-border p-3 transition-colors duration-150 hover:bg-muted/40"
                >
                  {/* Palette mini-canvas */}
                  <span
                    className="flex h-12 w-16 shrink-0 flex-col justify-between rounded-md border border-border p-1.5"
                    style={{ backgroundColor: r.template.colors.bg }}
                  >
                    <span className="flex gap-1">
                      {r.template.colors.swatches.slice(0, 3).map((hex) => (
                        <span key={hex} className="size-2.5 rounded-full" style={{ backgroundColor: hex }} />
                      ))}
                    </span>
                    <span
                      className="h-2.5 w-8 rounded-full"
                      style={{ backgroundColor: r.template.colors.primary }}
                    />
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="flex items-center gap-1.5 text-sm font-medium text-gray-900 dark:text-gray-50">
                      {r.template.name}
                      <span className="inline-flex items-center gap-0.5 text-[11px] font-normal text-primary">
                        <Sparkles className="size-3" />
                        {Math.min(99, r.score + 40)}% fit
                      </span>
                    </p>
                    <p className="truncate text-xs text-muted-foreground">
                      {r.reasons[0] ?? r.template.tagline}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleApply(r.template.slug, r.template.name)}
                    disabled={applying !== null}
                    className="inline-flex h-8 shrink-0 items-center gap-1.5 rounded-lg bg-btn-ink px-3 text-xs font-semibold text-btn-ink-fg shadow-[inset_0_1px_0_rgb(255_255_255/0.09),0_1px_3px_rgb(0_0_0/0.28)] transition-transform duration-150 hover:bg-btn-ink-hover active:scale-[0.97] disabled:opacity-60"
                  >
                    {applying === r.template.slug && <Loader2 className="size-3.5 animate-spin" />}
                    Apply
                  </button>
                </div>
              ))}
            </div>
          )}
          <p className="mt-3 text-[11px] text-muted-foreground/80">
            Applying replaces the current design spec - regenerate with AI any time to blend the template
            with your research.
          </p>
        </div>
      )}
    </div>
  )
}
