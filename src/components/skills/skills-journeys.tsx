'use client'

// ============================================================
// Skills Library journeys - "start where you are".
//
// Two honest paths through the same shelf, mapped to real resources
// by id/name (never invented): builders get foundation -> screens ->
// motion -> ship; improvers get audit -> fundamentals -> showpiece ->
// the sky. Every chip jumps straight into the matching category (and,
// when a specific resource is the target, pre-runs the search so the
// exact card is waiting).
// ============================================================

import Image from 'next/image'
import type { StaticImageData } from 'next/image'
import { ArrowUpRight, Hammer, Wrench } from 'lucide-react'

import { BrowserFrame } from '@/components/skills/skills-cards'
import type { ResourceCategory } from '@/components/skills/skills-resources'
import buildPreview from '../../../public/skills/build-preview.png'
import upgradeAudit from '../../../public/skills/upgrade-audit.png'

export type JumpFn = (category: ResourceCategory, query?: string) => void

interface JourneyChip {
  label: string
  category: ResourceCategory
  /** When set, the jump also pre-runs the search for this exact resource. */
  query?: string
}

interface JourneyStep {
  title: string
  detail: string
  chips: JourneyChip[]
}

const BUILD_STEPS: JourneyStep[] = [
  {
    title: 'Lay a foundation you own',
    detail: 'Copy-paste components with no dependency lock-in; headless primitives where behavior is hard.',
    chips: [
      { label: 'shadcn/ui', category: 'libraries' },
      { label: 'Radix Primitives', category: 'libraries' },
    ],
  },
  {
    title: 'Generate the real screens',
    detail: 'Describe the component once; the prompt returns production code, not a toy demo.',
    chips: [{ label: 'Production component builder', category: 'prompts', query: 'Production component builder' }],
  },
  {
    title: 'Make it move on purpose',
    detail: 'One spring library for every gesture, then a dedicated pass that audits each transition.',
    chips: [
      { label: 'Motion (Framer)', category: 'libraries' },
      { label: 'Motion pass', category: 'prompts', query: 'Motion pass' },
    ],
  },
  {
    title: 'Ship the whole system',
    detail: 'The pipeline turns a logo into DESIGN.md, tokens and a ten-file export package.',
    chips: [{ label: 'mrdesign CLI', category: 'tools', query: 'mrdesign CLI' }],
  },
]

const UPGRADE_STEPS: JourneyStep[] = [
  {
    title: 'Score what you already shipped',
    detail: 'Run the audit prompt against your live markup; fix what it flags, in order.',
    chips: [{ label: 'Responsive audit', category: 'prompts', query: 'Responsive audit' }],
  },
  {
    title: 'Fix the fundamentals first',
    detail: 'Typography and accessibility passes before any effects - real polish is bottom-up.',
    chips: [
      { label: 'Typography pass', category: 'prompts', query: 'Typography pass' },
      { label: 'Accessibility sweep', category: 'prompts', query: 'Accessibility sweep' },
    ],
  },
  {
    title: 'Add one showpiece',
    detail: 'A single memorable interaction beats ten subtle ones. Port the recipe, own the code.',
    chips: [
      { label: 'Refraction glass', category: 'patterns', query: 'Refraction glass' },
      { label: 'Magnetic CTA', category: 'patterns', query: 'Magnetic CTA' },
    ],
  },
  {
    title: 'Take it past polish',
    detail: 'When the basics are solid, the sky is the literal next step: full-viewport scene swaps.',
    chips: [
      { label: 'Cloud shader sky', category: 'patterns', query: 'Cloud shader sky' },
      { label: 'Cloud view transition', category: 'patterns', query: 'Cloud view transition' },
    ],
  },
]

function JourneyCard({
  badge,
  icon: Icon,
  title,
  tagline,
  image,
  imageAlt,
  url,
  caption,
  steps,
  cta,
  onJump,
}: {
  badge: string
  icon: typeof Hammer
  title: string
  tagline: string
  image: StaticImageData
  imageAlt: string
  url: string
  caption: string
  steps: JourneyStep[]
  cta: { label: string; category: ResourceCategory }
  onJump: JumpFn
}) {
  return (
    <article className="flex min-w-0 flex-col overflow-hidden rounded-xl border border-border bg-card shadow-sm transition-colors duration-150 hover:border-foreground/25">
      <div className="px-5 pt-5">
        <BrowserFrame url={url}>
          <Image
            src={image}
            alt={imageAlt}
            fill
            sizes="(min-width: 1024px) 480px, 92vw"
            placeholder="blur"
            className="object-cover"
          />
        </BrowserFrame>
      </div>

      <div className="flex min-w-0 flex-1 flex-col gap-4 p-5">
        <div>
          <p className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.12em] text-muted-foreground">
            <Icon className="size-3.5" aria-hidden />
            {badge}
          </p>
          <h3 className="mt-1 text-xl font-semibold tracking-tight text-gray-900 dark:text-gray-50">
            {title}
          </h3>
          <p className="mt-1 text-sm leading-relaxed text-muted-foreground">{tagline}</p>
        </div>

        <ol className="flex flex-col gap-3">
          {steps.map((step, i) => (
            <li key={step.title} className="rounded-lg border border-border/70 bg-muted/30 p-3.5">
              <p className="flex items-baseline gap-2 text-[13px] font-semibold text-gray-900 dark:text-gray-50">
                <span className="inline-flex size-5 shrink-0 translate-y-0.5 items-center justify-center rounded-full bg-btn-ink text-[10px] font-medium text-btn-ink-fg">
                  {i + 1}
                </span>
                {step.title}
              </p>
              <p className="mt-1.5 text-xs leading-relaxed text-muted-foreground">{step.detail}</p>
              <div className="mt-2 flex flex-wrap gap-1.5">
                {step.chips.map((chip) => (
                  <button
                    key={chip.label}
                    type="button"
                    onClick={() => onJump(chip.category, chip.query)}
                    className="inline-flex h-7 cursor-pointer items-center gap-1 rounded-full border border-border bg-card px-2.5 text-[11px] font-medium text-muted-foreground transition-colors duration-150 hover:border-foreground/30 hover:text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring active:scale-[0.97]"
                  >
                    {chip.label}
                    <ArrowUpRight className="size-3" aria-hidden />
                  </button>
                ))}
              </div>
            </li>
          ))}
        </ol>

        <p className="mt-auto pt-1">
          <button
            type="button"
            onClick={() => onJump(cta.category)}
            className="inline-flex cursor-pointer items-center gap-1.5 text-[13px] font-medium text-foreground underline decoration-border decoration-2 underline-offset-4 transition-colors hover:decoration-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
          >
            {cta.label}
            <ArrowUpRight className="size-3.5" aria-hidden />
          </button>
          <span className="mt-2 block text-xs leading-relaxed text-muted-foreground/70">
            {caption}
          </span>
        </p>
      </div>
    </article>
  )
}

export function SkillsJourneys({ onJump }: { onJump: JumpFn }) {
  return (
    <section id="skills-journeys" aria-label="Pick your path" className="mt-14 scroll-mt-24">
      <div className="mb-5 flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="text-[24px] font-semibold tracking-tight text-gray-900 dark:text-gray-50">
          Start where you are
        </h2>
        <p className="text-[13px] text-muted-foreground">
          Two paths through the same shelf - each chip drops you on the resource it names.
        </p>
      </div>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        <JourneyCard
          badge="New build"
          icon={Hammer}
          title="Starting from scratch"
          tagline="Foundation, screens, motion, ship - four moves, each backed by a resource below."
          image={buildPreview}
          imageAlt="MrDesign.md live design preview: a generated hero page for the sample product LedgerMate, with theme directions and style toggles beside it"
          url="mrdesign.md / studio - live preview"
          caption="The screenshot is this app, mid-pipeline: the preview these prompts and libraries produce."
          steps={BUILD_STEPS}
          cta={{ label: 'Browse UI Libraries', category: 'libraries' }}
          onJump={onJump}
        />
        <JourneyCard
          badge="Upgrade pass"
          icon={Wrench}
          title="Already have a site? Polish it"
          tagline="Audit, fundamentals, one showpiece, then the sky - the order that actually works."
          image={upgradeAudit}
          imageAlt="MrDesign.md export screen: brand package ready, logo fit score 74/100, palette bar and the ten downloadable package artifacts"
          url="mrdesign.md / studio - export"
          caption="End state of an upgrade pass: the whole system scored, packaged and exportable."
          steps={UPGRADE_STEPS}
          cta={{ label: 'Browse AI Prompts', category: 'prompts' }}
          onJump={onJump}
        />
      </div>
    </section>
  )
}
