'use client'

// ============================================================
// Skills Library - the third view behind the nav switch.
//
// Composition, top to bottom:
//   1. HERO      - the pitch + the app's own demo video (proof)
//   2. JOURNEYS  - "start where you are": build vs. improve, with
//                  real screenshots and resource jump chips
//   3. TILES     - direct access into the four categories
//   4. SEARCH    - one search box over all resources + filter chips
//   5. RESULTS   - grouped per category on the landing state, a flat
//                  grid when filtered/searched
//   6. FLAGSHIP  - the Master Unsloper walkthrough (prompts)
//   7. FIELD GUIDE - vetting checklists
//
// Data model lives in skills-resources.ts; cards in skills-cards.tsx.
// ============================================================

import { useMemo, useState } from 'react'
import {
  Activity,
  Boxes,
  Search,
  SearchX,
  Shapes,
  ShieldCheck,
  Sparkles,
  Terminal,
  X,
  type LucideIcon,
} from 'lucide-react'

import {
  ALIVE_CHECKS,
  ALL_RESOURCES,
  CATEGORY_LABEL,
  LIBRARIES,
  PATTERNS,
  PROMPTS,
  TOOLS,
  VERIFY_STEPS,
  countByCategory,
  searchResources,
  type ResourceCategory,
  type SkillResource,
} from '@/components/skills/skills-resources'
import { UNSLOP_STEPS } from '@/components/skills/unsloper-prompt'
import {
  CategoryTile,
  CopyButton,
  LabelChip,
  LibraryCard,
  PatternCard,
  PromptCard,
  ToolCard,
} from '@/components/skills/skills-cards'
import { SkillsHero } from '@/components/skills/skills-hero'
import { SkillsJourneys } from '@/components/skills/skills-journeys'

// ---------------- helpers ----------------

type CategoryFilter = 'all' | ResourceCategory

const FILTERS: { id: CategoryFilter; label: string }[] = [
  { id: 'all', label: 'All Resources' },
  { id: 'libraries', label: CATEGORY_LABEL.libraries },
  { id: 'tools', label: CATEGORY_LABEL.tools },
  { id: 'prompts', label: CATEGORY_LABEL.prompts },
  { id: 'patterns', label: CATEGORY_LABEL.patterns },
]

const CATEGORY_META: Record<ResourceCategory, { icon: LucideIcon; blurb: string }> = {
  libraries: {
    icon: Boxes,
    blurb: 'Foundations and effects - components you copy and own, primitives for the hard parts.',
  },
  tools: {
    icon: Terminal,
    blurb: 'Terminals and playgrounds that keep the build loop fast.',
  },
  prompts: {
    icon: Sparkles,
    blurb: 'Paste-and-run prompts: audits, passes and a component builder.',
  },
  patterns: {
    icon: Shapes,
    blurb: 'Recipes with live previews - every one ships in this repo.',
  },
}

const CATEGORY_ORDER: ResourceCategory[] = ['libraries', 'tools', 'prompts', 'patterns']

/** Dispatch a resource to the right card presentation. */
function ResourceCard({ resource }: { resource: SkillResource }) {
  switch (resource.category) {
    case 'libraries':
      return <LibraryCard resource={resource} />
    case 'tools':
      return <ToolCard resource={resource} />
    case 'prompts':
      return <PromptCard resource={resource} />
    case 'patterns':
      return <PatternCard resource={resource} />
  }
}

function resourcesFor(filter: CategoryFilter): SkillResource[] {
  return filter === 'all' ? ALL_RESOURCES : ALL_RESOURCES.filter((r) => r.category === filter)
}

// ---------------- the view ----------------

export function SkillsLibrary() {
  const [filter, setFilter] = useState<CategoryFilter>('all')
  const [query, setQuery] = useState('')
  const counts = useMemo(() => countByCategory(), [])

  const unsloper = PROMPTS.find((r) => r.id === 'master-unsloper')

  const searching = query.trim().length > 0
  const showIntro = filter === 'all' && !searching
  // The flagship prompt owns the walkthrough section wherever prompts
  // are visible - keep the grid free of the duplicate card (search
  // mode still lists it, so it stays discoverable).
  const showFlagship = (filter === 'prompts' || filter === 'all') && !searching

  const results = useMemo(() => {
    const base = resourcesFor(filter)
    const searched = searching ? searchResources(base, query) : base
    return showFlagship ? searched.filter((r) => r.id !== 'master-unsloper') : searched
  }, [filter, query, searching, showFlagship])

  const scrollToResults = () => {
    window.requestAnimationFrame(() => {
      document.getElementById('skills-results')?.scrollIntoView({ behavior: 'smooth', block: 'start' })
    })
  }

  /** One jump primitive for tiles, journey chips and CTAs. */
  const jump = (category: ResourceCategory, resQuery?: string) => {
    setFilter(category)
    setQuery(resQuery ?? '')
    scrollToResults()
  }

  // Grouped sections for the browse-everything landing state.
  const sections: { category: ResourceCategory; items: SkillResource[] }[] = CATEGORY_ORDER.map(
    (category) => ({ category, items: results.filter((r) => r.category === category) }),
  )

  return (
    <div className="mx-auto w-full max-w-6xl px-4 pb-14 pt-4 sm:px-6">
      {/* ---------------- 1. hero ---------------- */}
      {showIntro && <SkillsHero counts={counts} />}

      {/* compact heading for filtered / search states */}
      {!showIntro && (
        <header className="mb-6">
          <h1 className="text-[30px] font-semibold leading-tight tracking-tight text-gray-900 dark:text-gray-50">
            Skills Library
          </h1>
          <p className="mt-1.5 text-[13px] text-muted-foreground">
            {counts.all} resources · {counts.libraries} UI libraries · {counts.tools} developer
            tools · {counts.prompts} AI prompts · {counts.patterns} design patterns
          </p>
        </header>
      )}

      {/* ---------------- 2. journeys ---------------- */}
      {showIntro && <SkillsJourneys onJump={jump} />}

      {/* ---------------- 3. category tiles ---------------- */}
      {showIntro && (
        <section aria-label="Browse by category" className="mt-14">
          <div className="mb-5 flex flex-wrap items-baseline justify-between gap-2">
            <h2 className="text-[24px] font-semibold tracking-tight text-gray-900 dark:text-gray-50">
              Go straight to a category
            </h2>
            <p className="text-[13px] text-muted-foreground">
              One click, and the shelf narrows to what you need.
            </p>
          </div>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {CATEGORY_ORDER.map((category) => (
              <CategoryTile
                key={category}
                category={category}
                count={counts[category]}
                blurb={CATEGORY_META[category].blurb}
                onPick={() => jump(category)}
              />
            ))}
          </div>
        </section>
      )}

      {/* ---------------- 4. search ---------------- */}
      <div className={showIntro ? 'relative mt-14' : 'relative mt-6'}>
        <Search
          className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"
          aria-hidden
        />
        <label htmlFor="skills-search" className="sr-only">
          Search resources
        </label>
        <input
          id="skills-search"
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search resources, technologies, tags…"
          autoComplete="off"
          className="h-11 w-full rounded-lg border border-border bg-card pl-10 pr-10 text-sm text-foreground shadow-sm transition-colors duration-150 placeholder:text-muted-foreground/70 focus-visible:border-foreground/40 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
        />
        {searching && (
          <button
            type="button"
            onClick={() => setQuery('')}
            aria-label="Clear search"
            className="absolute right-2 top-1/2 flex size-7 -translate-y-1/2 cursor-pointer items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-muted/60 hover:text-foreground focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-ring"
          >
            <X className="size-4" aria-hidden />
          </button>
        )}
      </div>

      {/* category chips */}
      <div
        role="group"
        aria-label="Filter by category"
        className="mb-8 mt-4 flex flex-wrap items-center gap-2"
      >
        {FILTERS.map((f) => {
          const active = filter === f.id
          return (
            <button
              key={f.id}
              type="button"
              aria-pressed={active}
              onClick={() => setFilter(f.id)}
              className={
                'inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-full border px-3.5 text-[13px] font-medium transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring ' +
                (active
                  ? 'border-btn-ink bg-btn-ink text-btn-ink-fg'
                  : 'border-border bg-card text-muted-foreground hover:text-foreground')
              }
            >
              {f.label}
              <span className={active ? 'text-[11px] opacity-75' : 'text-[11px] opacity-70'}>
                {counts[f.id]}
              </span>
            </button>
          )
        })}
      </div>

      {/* ---------------- 5. results ---------------- */}
      <section id="skills-results" aria-label="Resource collection" className="scroll-mt-24">
        {searching && (
          <div className="mb-4 flex flex-wrap items-baseline justify-between gap-2">
            <h2 className="text-[22px] font-semibold tracking-tight text-gray-900 dark:text-gray-50">
              Results
            </h2>
            <p className="text-[13px] text-muted-foreground">
              {results.length} {results.length === 1 ? 'result' : 'results'} for &ldquo;{query.trim()}&rdquo;
            </p>
          </div>
        )}

        {results.length === 0 ? (
          <div className="flex flex-col items-center gap-3 rounded-xl border border-dashed border-border bg-card/50 px-6 py-14 text-center">
            <SearchX className="size-6 text-muted-foreground/60" aria-hidden />
            <p className="text-sm text-muted-foreground">
              No resources match{' '}
              <span className="font-medium text-foreground">&ldquo;{query.trim()}&rdquo;</span>.
            </p>
            <button
              type="button"
              onClick={() => setQuery('')}
              className="inline-flex h-9 cursor-pointer items-center rounded-lg bg-btn-ink px-4 text-[13px] font-medium text-btn-ink-fg shadow-[inset_0_1px_0_rgb(255_255_255/0.09),0_1px_3px_rgb(0_0_0/0.28)] transition-all duration-150 hover:bg-btn-ink-hover active:scale-[0.97] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
            >
              Clear search
            </button>
          </div>
        ) : showIntro ? (
          // browse-everything: one visual section per category
          <div className="flex flex-col gap-12">
            {sections.map(({ category, items }) => {
              const meta = CATEGORY_META[category]
              const Icon = meta.icon
              return (
                <div key={category}>
                  <div className="mb-4 flex flex-wrap items-baseline justify-between gap-2">
                    <h3 className="flex items-center gap-2 text-[20px] font-semibold tracking-tight text-gray-900 dark:text-gray-50">
                      <span className="inline-flex size-8 items-center justify-center rounded-lg border border-border bg-muted/60 text-muted-foreground">
                        <Icon className="size-4" aria-hidden />
                      </span>
                      {CATEGORY_LABEL[category]}
                      <span className="text-[13px] font-normal text-muted-foreground">
                        {items.length}
                      </span>
                    </h3>
                    <p className="max-w-md text-[13px] leading-relaxed text-muted-foreground">
                      {meta.blurb}
                    </p>
                  </div>
                  <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
                    {items.map((r) => (
                      <ResourceCard key={r.id} resource={r} />
                    ))}
                  </div>
                </div>
              )
            })}
          </div>
        ) : (
          // filtered (not searching): the single chosen category
          <div>
            <div className="mb-4 flex flex-wrap items-baseline justify-between gap-2">
              <h2 className="text-[22px] font-semibold tracking-tight text-gray-900 dark:text-gray-50">
                {CATEGORY_LABEL[filter as ResourceCategory]}
              </h2>
              <p className="text-[13px] text-muted-foreground">
                {results.length} {results.length === 1 ? 'resource' : 'resources'}
              </p>
            </div>
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
              {results.map((r) => (
                <ResourceCard key={r.id} resource={r} />
              ))}
            </div>
          </div>
        )}
      </section>

      {/* ---------------- 6. Master Unsloper flagship ---------------- */}
      {showFlagship && unsloper && (
        <section aria-label="Master Unsloper walkthrough" className="mt-12">
          <article className="flex min-w-0 flex-col rounded-xl border border-border bg-card shadow-sm transition-colors duration-150 hover:border-foreground/25">
            <div className="flex min-w-0 flex-1 flex-col gap-4 p-5 sm:p-6">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0">
                  <div className="mb-1.5 flex flex-wrap items-center gap-2">
                    <p className="text-[13px] text-muted-foreground">
                      {unsloper.useCases.join(' · ')}
                    </p>
                    <LabelChip label="AI prompt" />
                  </div>
                  <h3 className="text-lg font-semibold tracking-tight text-gray-900 dark:text-gray-50">
                    {unsloper.name}
                  </h3>
                  <p className="mt-1 max-w-xl text-sm leading-relaxed text-muted-foreground">
                    {unsloper.description}
                  </p>
                </div>
                <CopyButton text={unsloper.prompt} label="Copy the whole prompt" prominent />
              </div>

              <details className="group">
                <summary className="flex cursor-pointer select-none items-center justify-between rounded-lg border border-border/70 bg-muted/40 px-4 py-3 text-[13px] font-medium text-foreground transition-colors hover:bg-muted/60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring [&::-webkit-details-marker]:hidden">
                  Read the full prompt
                  <span className="text-muted-foreground group-open:hidden">+</span>
                  <span className="hidden text-muted-foreground group-open:block">&minus;</span>
                </summary>
                <pre className="mt-2 whitespace-pre-wrap break-words rounded-lg border border-border/70 bg-muted/40 p-4 font-sans text-sm leading-relaxed text-muted-foreground">
                  {unsloper.prompt}
                </pre>
              </details>

              <div>
                <h4 className="text-sm font-semibold tracking-tight text-gray-900 dark:text-gray-50">
                  Read it as a checklist
                </h4>
                <p className="mt-0.5 text-[13px] text-muted-foreground">
                  Not deep into prompting? Follow these by hand - each step says why it matters,
                  so you never apply magic blindly.
                </p>
                <ol className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2 xl:grid-cols-3">
                  {UNSLOP_STEPS.map((step) => (
                    <li key={step.n} className="rounded-lg border border-border/70 bg-muted/30 p-3">
                      <p className="flex items-baseline gap-1.5 text-[13px] font-semibold text-gray-900 dark:text-gray-50">
                        <span className="inline-flex size-5 shrink-0 items-center justify-center rounded-full bg-btn-ink text-[10px] font-medium text-btn-ink-fg">
                          {step.n}
                        </span>
                        {step.title}
                      </p>
                      <p className="mt-1.5 text-xs leading-relaxed text-muted-foreground">
                        {step.action}
                      </p>
                      <p className="mt-1 text-xs leading-relaxed text-amber-700 dark:text-amber-300/90">
                        Why: {step.why}
                      </p>
                    </li>
                  ))}
                </ol>
              </div>
            </div>
          </article>
        </section>
      )}

      {/* ---------------- 7. field guide ---------------- */}
      <section aria-label="Field guide" className="mt-12">
        <h2 className="text-[22px] font-semibold tracking-tight text-gray-900 dark:text-gray-50">
          Field guide
        </h2>
        <p className="mt-1 max-w-2xl text-[15px] leading-relaxed text-muted-foreground">
          This space moves fast and half of it goes stale in a month. Two checklists keep your
          picks alive: is the library breathing, and does the pattern still work this year - not
          three years ago.
        </p>

        <div className="mt-4 grid grid-cols-1 gap-4 lg:grid-cols-2">
          <div className="rounded-xl border border-border bg-card p-5 shadow-sm">
            <div className="mb-3 flex items-center gap-2">
              <Activity className="size-4 text-muted-foreground" aria-hidden />
              <h3 className="text-base font-semibold tracking-tight text-gray-900 dark:text-gray-50">
                Alive or dead? Six checks
              </h3>
            </div>
            <ol className="space-y-2.5">
              {ALIVE_CHECKS.map((check, i) => (
                <li key={check.q} className="flex gap-2.5">
                  <span className="mt-px inline-flex size-5 shrink-0 items-center justify-center rounded-full bg-btn-ink text-[10px] font-medium text-btn-ink-fg">
                    {i + 1}
                  </span>
                  <p className="text-[13px] leading-relaxed text-muted-foreground">
                    <span className="font-medium text-gray-900 dark:text-gray-50">
                      {check.q}.
                    </span>{' '}
                    {check.how}
                  </p>
                </li>
              ))}
            </ol>
          </div>

          <div className="rounded-xl border border-border bg-card p-5 shadow-sm">
            <div className="mb-3 flex items-center gap-2">
              <ShieldCheck className="size-4 text-muted-foreground" aria-hidden />
              <h3 className="text-base font-semibold tracking-tight text-gray-900 dark:text-gray-50">
                Still true this year, not 2021?
              </h3>
            </div>
            <ol className="space-y-2.5">
              {VERIFY_STEPS.map((step, i) => (
                <li key={i} className="flex gap-2.5">
                  <span className="mt-px inline-flex size-5 shrink-0 items-center justify-center rounded-full bg-btn-ink text-[10px] font-medium text-btn-ink-fg">
                    {i + 1}
                  </span>
                  <p className="text-[13px] leading-relaxed text-muted-foreground">{step}</p>
                </li>
              ))}
            </ol>
          </div>
        </div>
      </section>
    </div>
  )
}
