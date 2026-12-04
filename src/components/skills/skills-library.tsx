'use client'

// ============================================================
// Skills Library - the third view behind the nav switch.
//
// A design-engineering resource hub in four categories: UI Libraries,
// CLI & Tools, AI Prompts, Design Patterns. Search and category
// filtering run over one resource model (skills-resources.ts);
// Astryx by Meta leads the featured row; the Master Unsloper stays
// the flagship prompt with its follow-by-hand checklist; the field
// guide at the bottom teaches visitors to vet resources themselves.
// ============================================================

import { useMemo, useState } from 'react'
import { Activity, Search, SearchX, ShieldCheck, X } from 'lucide-react'

import {
  ALIVE_CHECKS,
  ALL_RESOURCES,
  CATEGORY_LABEL,
  LIBRARIES,
  PATTERNS,
  PROMPTS,
  VERIFY_STEPS,
  countByCategory,
  searchResources,
  type ResourceCategory,
  type SkillResource,
} from '@/components/skills/skills-resources'
import { UNSLOP_STEPS } from '@/components/skills/unsloper-prompt'
import {
  CopyButton,
  FeaturedCompact,
  LabelChip,
  LibraryCard,
  PatternCard,
  PromptCard,
  ToolCard,
} from '@/components/skills/skills-cards'

// ---------------- helpers ----------------

type CategoryFilter = 'all' | ResourceCategory

const FILTERS: { id: CategoryFilter; label: string }[] = [
  { id: 'all', label: 'All Resources' },
  { id: 'libraries', label: CATEGORY_LABEL.libraries },
  { id: 'tools', label: CATEGORY_LABEL.tools },
  { id: 'prompts', label: CATEGORY_LABEL.prompts },
  { id: 'patterns', label: CATEGORY_LABEL.patterns },
]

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

  const astryx = LIBRARIES.find((r) => r.id === 'astryx')
  const unsloper = PROMPTS.find((r) => r.id === 'master-unsloper')
  const cloudTransition = PATTERNS.find((r) => r.id === 'cloud-transition')

  const searching = query.trim().length > 0
  const showFlagship = filter === 'prompts' && !searching && unsloper !== undefined
  const results = useMemo(() => {
    const base = resourcesFor(filter)
    const searched = searching ? searchResources(base, query) : base
    // The flagship prompt owns the walkthrough section in the prompts
    // category - keep the grid free of the duplicate card (search mode
    // still lists it, so it stays discoverable).
    return showFlagship ? searched.filter((r) => r.id !== 'master-unsloper') : searched
  }, [filter, query, searching, showFlagship])

  // Featured row: only on the unfiltered, unsearched landing state.
  const showFeatured = filter === 'all' && !searching

  const jumpTo = (c: ResourceCategory) => {
    setQuery('')
    setFilter(c)
  }

  return (
    <div className="mx-auto w-full max-w-6xl px-4 pb-14 pt-4 sm:px-6">
      {/* ---------------- header ---------------- */}
      <header className="mb-8">
        <h1 className="text-[32px] font-semibold leading-tight tracking-tight text-gray-900 dark:text-gray-50 sm:text-4xl">
          Skills Library
        </h1>
        <p className="mt-2 max-w-2xl text-[15px] leading-relaxed text-muted-foreground">
          Discover the tools, systems, components, and prompts that help you build better
          interfaces with AI.
        </p>
        <p className="mt-3 text-[13px] text-muted-foreground/80">
          {counts.all} resources · {counts.libraries} UI libraries · {counts.tools} developer
          tools · {counts.prompts} AI prompts · {counts.patterns} design patterns
        </p>
      </header>

      {/* ---------------- search ---------------- */}
      <div className="relative mb-4">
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

      {/* ---------------- category navigation ---------------- */}
      <div
        role="group"
        aria-label="Filter by category"
        className="mb-8 flex flex-wrap items-center gap-2"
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

      {/* ---------------- featured ---------------- */}
      {showFeatured && astryx && (
        <section aria-label="Featured resources" className="mb-10">
          <h2 className="mb-4 text-[22px] font-semibold tracking-tight text-gray-900 dark:text-gray-50">
            Featured
          </h2>
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-[1.5fr_1fr]">
            {/* Astryx by Meta - first featured resource */}
            <article className="flex min-w-0 flex-col rounded-xl border border-border bg-card p-6 shadow-sm transition-colors duration-150 hover:border-foreground/25">
              <div className="mb-3 flex flex-wrap items-center gap-2">
                <span className="text-[13px] font-medium text-muted-foreground">
                  {astryx.origin}
                </span>
                <LabelChip label="Open source" />
                <span className="inline-flex items-center rounded-full border border-border bg-muted px-2 py-0.5 text-[11px] font-medium leading-4 text-muted-foreground">
                  Beta
                </span>
              </div>
              <h3 className="text-xl font-semibold tracking-tight text-gray-900 dark:text-gray-50">
                {astryx.name}
              </h3>
              <p className="mt-2 max-w-xl text-[15px] leading-relaxed text-muted-foreground">
                {astryx.description}
              </p>

              <ul className="mt-4 grid grid-cols-1 gap-x-6 gap-y-1.5 sm:grid-cols-2">
                {[
                  '150+ accessible components',
                  'Brand-level theming and dark mode',
                  'Ready-to-ship templates',
                  'CLI for docs, scaffolding and codemods',
                  'Docs and CLI built for people and AI agents',
                ].map((cap) => (
                  <li
                    key={cap}
                    className="flex items-baseline gap-2 text-[13px] leading-relaxed text-muted-foreground"
                  >
                    <span aria-hidden className="text-muted-foreground/60">
                      ·
                    </span>
                    {cap}
                  </li>
                ))}
              </ul>

              <p className="mt-4 text-xs text-muted-foreground/80">
                {astryx.technologies.join(' · ')} · {astryx.license} license
              </p>

              <div className="relative mt-4">
                <pre className="whitespace-pre-wrap break-words rounded-lg border border-border/70 bg-muted/40 py-3 pl-4 pr-24 font-mono text-[13px] leading-relaxed text-foreground">
                  {`npm install @astryxdesign/core @astryxdesign/theme-neutral @stylexjs/stylex
npx @astryxdesign/cli init`}
                </pre>
                <div className="absolute right-2 top-2">
                  <CopyButton
                    text={`npm install @astryxdesign/core @astryxdesign/theme-neutral @stylexjs/stylex
npx @astryxdesign/cli init`}
                    label="Copy"
                  />
                </div>
              </div>

              <p className="mt-3 text-xs leading-relaxed text-muted-foreground/70">
                Listed here as an external resource - this app documents it, it does not install
                or depend on it.
              </p>

              <div className="mt-4 flex flex-wrap gap-2 pt-1">
                <a
                  href={astryx.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-btn-ink px-4 text-[13px] font-medium text-btn-ink-fg shadow-[inset_0_1px_0_rgb(255_255_255/0.09),0_1px_3px_rgb(0_0_0/0.28)] transition-all duration-150 hover:bg-btn-ink-hover active:scale-[0.97] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
                >
                  Open repository
                </a>
                <a
                  href="https://astryx.atmeta.com"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex h-9 items-center rounded-lg border border-border bg-card px-4 text-[13px] font-medium text-foreground transition-colors duration-150 hover:bg-muted/60 active:scale-[0.97] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
                >
                  Documentation
                </a>
              </div>
            </article>

            {/* Quick jumps into the library */}
            <div className="flex flex-col gap-4">
              {unsloper && (
                <FeaturedCompact
                  title={unsloper.name}
                  description="The flagship prompt: inventories the slop, then rebuilds the interface layer by layer into one coherent system."
                  action="Browse AI Prompts"
                  onClick={() => jumpTo('prompts')}
                />
              )}
              {cloudTransition && (
                <FeaturedCompact
                  title={cloudTransition.name}
                  description="Every view swap in this app rides a full-viewport wall of the live animated sky - built here, recipe included."
                  action="Browse Design Patterns"
                  onClick={() => jumpTo('patterns')}
                />
              )}
              <p className="px-1 text-xs leading-relaxed text-muted-foreground/70">
                Search covers names, descriptions, technologies and tags across all {counts.all}{' '}
                resources.
              </p>
            </div>
          </div>
        </section>
      )}

      {/* ---------------- results ---------------- */}
      <section aria-label="Resource collection">
        <div className="mb-4 flex flex-wrap items-baseline justify-between gap-2">
          <h2 className="text-[22px] font-semibold tracking-tight text-gray-900 dark:text-gray-50">
            {searching ? 'Results' : filter === 'all' ? 'All resources' : FILTERS.find((f) => f.id === filter)?.label}
          </h2>
          <p className="text-[13px] text-muted-foreground">
            {searching
              ? `${results.length} ${results.length === 1 ? 'result' : 'results'} for \u201C${query.trim()}\u201D`
              : `${results.length} ${results.length === 1 ? 'resource' : 'resources'}`}
          </p>
        </div>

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
        ) : (
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
            {results.map((r) => (
              <ResourceCard key={r.id} resource={r} />
            ))}
          </div>
        )}
      </section>

      {/* ---------------- Master Unsloper flagship ---------------- */}
      {filter === 'prompts' && unsloper && (
        <section aria-label="Master Unsloper walkthrough" className="mt-10">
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

      {/* ---------------- field guide ---------------- */}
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
