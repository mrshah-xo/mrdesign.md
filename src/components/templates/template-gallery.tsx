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
import { Loader2, ScanSearch, Sparkles, Star, Upload, X } from 'lucide-react'

import { api } from '@/lib/client/api'
import { extractPalette } from '@/lib/palette-extract'
import { getTemplateLibrary, type TemplateMeta } from '@/lib/templates'

import { TemplateCard, type TemplateCardData } from '@/components/templates/template-card'
import { TemplateDetail } from '@/components/templates/template-detail'
import { GooeyInput } from '@/components/ui/gooey-input'
import { ImagesBadge } from '@/components/ui/images-badge'

interface Recommendation {
  template: TemplateCardData;
  score: number;
  reasons: string[];
}

/**
 * Empty-state folder animation - the same amber folder the section's
 * announcement badge carries, now breathing on its own: the front flap
 * opens, a fan of design-card sheets peeks out, everything settles and
 * the cycle repeats. Pure transform springs on a single shared timeline
 * so the parts stay in sync across repeats. Exported so the Skills wall
 * can run it as a live preview of the pattern.
 */
const FOLDER_CYCLE = { duration: 3.2, times: [0, 0.32, 0.58, 0.88, 1] as number[] }

export function EmptyFolderArt() {
  const papers = [
    { rot: -9, lift: -15 },
    { rot: 0, lift: -20 },
    { rot: 9, lift: -13 },
  ]
  return (
    <div className="relative" style={{ width: 92, height: 66, transformStyle: 'preserve-3d' }}>
      {/* Ground shadow, breathing with the folder */}
      <motion.div
        aria-hidden
        className="absolute -bottom-3 left-1/2 h-2.5 w-16 -translate-x-1/2 rounded-full bg-black/15 blur-[3px] dark:bg-black/40"
        animate={{ scaleX: [1, 0.86, 0.86, 1, 1], opacity: [0.7, 0.45, 0.45, 0.7, 0.7] }}
        transition={{ ...FOLDER_CYCLE, ease: 'easeInOut', repeat: Infinity }}
      />

      {/* Folder back + tab */}
      <div className="absolute inset-0 rounded-[8px] bg-gradient-to-b from-amber-400 to-amber-500 shadow-sm dark:from-amber-500 dark:to-amber-600">
        <div
          className="absolute left-1 rounded-t-[3px] bg-gradient-to-b from-amber-300 to-amber-400 dark:from-amber-400 dark:to-amber-500"
          style={{ top: -6, width: 34, height: 8 }}
        />
      </div>

      {/* Design-card sheets peeking out while the flap is open */}
      {papers.map((p, i) => (
        <motion.div
          key={i}
          className="absolute top-1 left-1/2 h-9 w-11 origin-bottom overflow-hidden rounded-[4px] bg-white shadow-sm ring-1 shadow-black/10 ring-black/10 dark:bg-neutral-800 dark:shadow-white/10 dark:ring-white/10"
          style={{ zIndex: 10 + i, marginLeft: -22 }}
          animate={{ y: [0, p.lift, p.lift, 0, 0], rotate: [0, p.rot, p.rot, 0, 0] }}
          transition={{ ...FOLDER_CYCLE, ease: 'easeInOut', repeat: Infinity }}
        >
          {/* Tiny design-system stripes on each sheet */}
          <div className="h-1.5 w-full bg-[repeating-linear-gradient(90deg,#f59e0b_0_6px,#fbbf24_6px_12px,#fcd34d_12px_18px)]" />
          <div className="space-y-1 p-1.5">
            <div className="h-1 w-4/5 rounded-full bg-neutral-200 dark:bg-neutral-600" />
            <div className="h-1 w-3/5 rounded-full bg-neutral-200 dark:bg-neutral-600" />
          </div>
        </motion.div>
      ))}

      {/* Folder front flap - opens as the sheets rise, closes as they sink */}
      <motion.div
        className="absolute inset-x-0 bottom-0 h-[85%] origin-bottom rounded-[8px] bg-gradient-to-b from-amber-300 to-amber-400 shadow-sm dark:from-amber-400 dark:to-amber-500"
        style={{ transformStyle: 'preserve-3d', zIndex: 20 }}
        animate={{ rotateX: [-24, -58, -58, -24, -24] }}
        transition={{ ...FOLDER_CYCLE, ease: 'easeInOut', repeat: Infinity }}
      >
        <div className="absolute top-1 right-1 left-1 h-px bg-amber-200/50 dark:bg-amber-300/50" />
      </motion.div>
    </div>
  )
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
      {/* Section header - the announcement badge (folder + "Introducing
          MrDesign.md") lives HERE, as the eyebrow above the section
          title: it sits in the natural eye-entry position, left-aligned
          with the heading it announces, before the user scans the grid. */}
      <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
        <div>
          <ImagesBadge
            text="Introducing MrDesign.md"
            images={['/badge/tokens.png', '/badge/type.png', '/badge/ui.png']}
            className="mb-2"
          />
          <h2 className="text-xl font-semibold tracking-tight text-gray-900 dark:text-gray-50 sm:text-2xl">
            Start from a proven system
          </h2>
          <p className="mt-1 text-sm text-muted-foreground">
            {templates.length} prebuilt DESIGN.md systems.
          </p>
        </div>
        {/* Gooey search - Aceternity GooeyInput: the collapsed pill and
            the expanded field morph through an SVG gooey filter; typing
            filters the gallery through the same `query` state as before. */}
        <GooeyInput
          value={query}
          onValueChange={setQuery}
          placeholder="Search…"
          ariaLabel="Search templates"
          collapsedWidth={120}
          expandedWidth={230}
        />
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
                <p className="text-sm font-normal text-gray-900 dark:text-gray-50">
                  Upload your logo for matched templates
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => fileInput.current?.click()}
              disabled={scanning}
              className="inline-flex h-9 items-center gap-2 rounded-lg bg-btn-ink px-4 text-sm font-medium text-btn-ink-fg shadow-[inset_0_1px_0_rgb(255_255_255/0.09),0_1px_3px_rgb(0_0_0/0.28)] transition-transform duration-150 hover:bg-btn-ink-hover active:scale-[0.97] disabled:opacity-60"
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
                  ? 'border-btn-ink bg-btn-ink text-btn-ink-fg'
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
                  ? 'border-btn-ink bg-btn-ink text-btn-ink-fg'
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
        <div className="flex flex-col items-center gap-6 rounded-lg border border-border bg-card px-6 py-14 text-center shadow-sm">
          <EmptyFolderArt />
          <div>
            <p className="text-sm font-medium text-foreground">
              No templates match “{query}”
            </p>
            <p className="mt-1 text-sm text-muted-foreground">
              Try another search or category - the folder stays ready for your next idea.
            </p>
          </div>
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
