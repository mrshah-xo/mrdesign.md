'use client'

// ============================================================
// TemplatesSection - the browsable template library.
//
// Categories from the upstream collection, search, "best for" rows
// and a logo-upload strip: dropping a logo extracts its palette
// locally (no AI call) and scores every template against it, so
// "which design.md works best for my product" answers instantly.
// ============================================================

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { Loader2, Search, ScanSearch, Sparkles, Star, Upload, X } from 'lucide-react'

import { api } from '@/lib/client/api'
import { extractPalette } from '@/lib/palette-extract'
import { getTemplateLibrary, type TemplateMeta } from '@/lib/templates'

import { TemplateCard, type TemplateCardData } from '@/components/templates/template-card'
import { TemplateDetail } from '@/components/templates/template-detail'

interface Recommendation {
  template: TemplateCardData;
  score: number;
  reasons: string[];
}

export function TemplatesSection({
  /** Full-page mode behind the nav bar (vs. embedded in the old landing flow). */
  fullPage = false,
  /** Where "Get the full website starter kit" leads; defaults to scrolling home. */
  onUseInProject,
}: {
  fullPage?: boolean;
  onUseInProject?: () => void;
} = {}) {
  const library = useMemo(() => getTemplateLibrary(), [])
  const [templates, setTemplates] = useState<TemplateCardData[]>([])
  const [loading, setLoading] = useState(true)
  const [category, setCategory] = useState<string>('all')
  const [query, setQuery] = useState('')
  const [openSlug, setOpenSlug] = useState<string | null>(null)
  // Curated "best for" picks (SaaS, e-commerce, user-focused, ...) - a
  // shortlist filter that wins over the category chips when active.
  const [bestForPick, setBestForPick] = useState<string | null>(null)

  // Logo recommendations (local palette extraction + deterministic scoring)
  const [recos, setRecos] = useState<Recommendation[] | null>(null)
  const [scanning, setScanning] = useState(false)
  const fileInput = useRef<HTMLInputElement | null>(null)

  // Live counters come from /api/templates; the static library renders
  // immediately, the stats merge in when the answer lands.
  useEffect(() => {
    let alive = true
    api
      .listTemplates()
      .then((data) => {
        if (!alive) return
        setTemplates(data.templates)
      })
      .catch(() => {
        // Gallery still works with zeroed counters.
        if (alive) {
          setTemplates(library.templates.map((t) => ({ ...t, installs: 0, saves: 0 })))
        }
      })
      .finally(() => {
        if (alive) setLoading(false)
      })
    return () => {
      alive = false
    }
  }, [library.templates])

  const bestForRows = useMemo(
    () =>
      Object.entries(library.bestFor).map(([key, meta]) => ({
        key,
        slugs: meta.slugs,
      })),
    [library.bestFor]
  )

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase()
    const pick = bestForPick ? (library.bestFor[bestForPick]?.slugs ?? null) : null
    return templates.filter((t) => {
      if (pick && !pick.includes(t.slug)) return false
      if (!pick && category !== 'all' && t.category !== category) return false
      if (!q) return true
      return (
        t.name.toLowerCase().includes(q) ||
        t.tagline.toLowerCase().includes(q) ||
        t.categoryLabel.toLowerCase().includes(q)
      )
    })
  }, [templates, category, query, bestForPick, library.bestFor])

  const handleLogo = useCallback(async (file: File) => {
    setScanning(true)
    setRecos(null)
    try {
      const palette = await extractPalette(file)
      // Industry hint: unknown at this point - 'other' keeps scoring neutral.
      const data = await api.recommendTemplates({ palette, styleTags: [], industry: 'other' })
      setRecos(data.recommendations)
    } catch {
      setRecos(null)
    } finally {
      setScanning(false)
    }
  }, [])

  const openTemplate = (slug: string) => setOpenSlug(slug)
  const openMeta: TemplateMeta | undefined = openSlug
    ? (templates.find((t) => t.slug === openSlug) ?? library.templates.find((t) => t.slug === openSlug))
    : undefined

  return (
    <section
      id="templates"
      className={
        fullPage
          ? 'mx-auto w-full max-w-7xl px-4 pb-16 pt-2'
          : 'mx-auto w-full max-w-6xl px-4 pb-14'
      }
      aria-label="Template library"
    >
      {/* Section header */}
      <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="text-xl font-semibold tracking-tight text-gray-900 dark:text-gray-50 sm:text-2xl">
            Start from a proven system
          </h2>
          <p className="mt-1 text-sm text-muted-foreground">
            {templates.length} prebuilt DESIGN.md systems from real brands - organized by what they do best.
          </p>
        </div>
        <div className="relative w-full max-w-xs">
          <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search templates…"
            aria-label="Search templates"
            className="h-9 w-full rounded-lg border border-border bg-card pr-3 pl-9 text-sm shadow-sm placeholder:text-muted-foreground focus-visible:ring-2 focus-visible:ring-primary focus-visible:outline-none"
          />
        </div>
      </div>

      {/* Logo upload strip */}
      <div className="mb-6 rounded-lg border border-dashed border-border bg-card p-4 shadow-sm">
        {recos ? (
          <div>
            <div className="mb-3 flex items-center justify-between gap-2">
              <p className="flex items-center gap-2 text-sm font-medium text-gray-900 dark:text-gray-50">
                <Sparkles className="size-4 text-primary" />
                Best matches for your logo
              </p>
              <button
                type="button"
                onClick={() => setRecos(null)}
                className="inline-flex items-center gap-1 text-xs font-medium text-muted-foreground hover:text-foreground"
              >
                <X className="size-3.5" />
                Clear
              </button>
            </div>
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
              {recos.slice(0, 4).map((r) => (
                <TemplateCard
                  key={r.template.slug}
                  template={r.template}
                  reason={r.reasons[0]}
                  onOpen={() => openTemplate(r.template.slug)}
                />
              ))}
            </div>
          </div>
        ) : (
          <div className="flex flex-col items-center gap-3 text-center sm:flex-row sm:justify-between sm:text-left">
            <div className="flex items-center gap-3">
              <span className="flex size-10 items-center justify-center rounded-lg bg-primary/10 text-primary">
                <ScanSearch className="size-5" />
              </span>
              <div>
                <p className="text-sm font-medium text-gray-900 dark:text-gray-50">
                  Upload your logo for the best recommendations
                </p>
                <p className="text-xs text-muted-foreground">
                  We sample its palette right in your browser and score every template against it.
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => fileInput.current?.click()}
              disabled={scanning}
              className="inline-flex h-9 items-center gap-2 rounded-lg bg-primary px-4 text-sm font-medium text-primary-foreground shadow-sm transition-transform duration-150 hover:bg-primary/90 active:scale-[0.97] disabled:opacity-60"
            >
              {scanning ? <Loader2 className="size-4 animate-spin" /> : <Upload className="size-4" />}
              {scanning ? 'Reading logo…' : 'Upload logo'}
            </button>
            <input
              ref={fileInput}
              type="file"
              accept="image/png,image/jpeg,image/webp,image/svg+xml"
              className="sr-only"
              aria-label="Upload a logo for template recommendations"
              onChange={(e) => {
                const f = e.target.files?.[0]
                if (f) void handleLogo(f)
                e.target.value = ''
              }}
            />
          </div>
        )}
      </div>

      {/* Best-for quick picks - which design.md works best per need */}
      <div className="mb-4 flex flex-wrap items-center gap-1.5" aria-label="Best for picks">
        <span className="mr-1 inline-flex items-center gap-1 text-xs font-medium text-muted-foreground">
          <Star className="size-3.5 text-primary" />
          Best for:
        </span>
        {bestForRows.map((row) => {
          const active = bestForPick === row.key
          return (
            <button
              key={row.key}
              type="button"
              aria-pressed={active}
              onClick={() => {
                setBestForPick(active ? null : row.key)
                setCategory('all')
              }}
              className={
                'inline-flex h-8 items-center rounded-full border px-3 text-xs font-medium transition-colors duration-150 ' +
                (active
                  ? 'border-primary bg-primary text-primary-foreground'
                  : 'border-border bg-card text-muted-foreground hover:text-foreground')
              }
            >
              {row.key}
            </button>
          )
        })}
      </div>

      {/* Category chips */}
      <div className="mb-4 flex flex-wrap items-center gap-1.5" role="tablist" aria-label="Template categories">
        {[
          { id: 'all', label: 'All', count: templates.length },
          ...library.categories,
        ].map((cat) => {
          const active = category === cat.id
          return (
            <button
              key={cat.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => {
                setCategory(cat.id)
                setBestForPick(null)
              }}
              className={
                'inline-flex h-8 items-center gap-1.5 rounded-full border px-3 text-xs font-medium transition-colors duration-150 ' +
                (active
                  ? 'border-primary bg-primary text-primary-foreground'
                  : 'border-border bg-card text-muted-foreground hover:text-foreground')
              }
            >
              {cat.label}
              <span className={active ? 'opacity-80' : 'text-muted-foreground/70'}>{cat.count}</span>
            </button>
          )
        })}
      </div>

      {/* Grid */}
      {loading ? (
        <div className="flex items-center justify-center gap-2 rounded-lg border border-border bg-card p-12 text-sm text-muted-foreground shadow-sm">
          <Loader2 className="size-4 animate-spin" />
          Loading template library…
        </div>
      ) : filtered.length === 0 ? (
        <div className="rounded-lg border border-border bg-card p-12 text-center text-sm text-muted-foreground shadow-sm">
          No templates match “{query}”. Try another search or category.
        </div>
      ) : (
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4">
          {filtered.map((t) => (
            <TemplateCard key={t.slug} template={t} onOpen={() => openTemplate(t.slug)} />
          ))}
        </div>
      )}

      {/* Detail overlay */}
      <AnimatePresence>
        {openMeta && (
          <motion.div
            key={openMeta.slug}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.18 }}
            className="fixed inset-0 z-50 overflow-y-auto bg-background/80 backdrop-blur-sm df-scroll"
            role="dialog"
            aria-modal="true"
            aria-label={`${openMeta.name} template details`}
          >
            <TemplateDetail
              template={openMeta}
              onClose={() => setOpenSlug(null)}
              onNavigateToUpload={() => {
                setOpenSlug(null)
                if (fullPage && onUseInProject) {
                  onUseInProject()
                  return
                }
                window.scrollTo({ top: 0, behavior: 'smooth' })
              }}
            />
          </motion.div>
        )}
      </AnimatePresence>
    </section>
  )
}
