'use client'

// ============================================================
// Skills Library hero - the visual pitch.
//
// Two audiences, one shelf: developers starting a site (build) and
// developers with a site already shipped (polish, upgrade, take it
// further). The looping video is the app's OWN welcome demo - the
// honest proof that these resources power a real product instead of
// being a link farm.
// ============================================================

import { Sparkles } from 'lucide-react'

import { BrowserFrame } from '@/components/skills/skills-cards'
import type { ResourceCategory } from '@/components/skills/skills-resources'

const INK_BUTTON =
  'inline-flex h-10 items-center rounded-lg bg-btn-ink px-4 text-[13px] font-medium text-btn-ink-fg shadow-[inset_0_1px_0_rgb(255_255_255/0.09),0_1px_3px_rgb(0_0_0/0.28)] transition-all duration-150 hover:bg-btn-ink-hover active:scale-[0.97] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring'

const OUTLINE_BUTTON =
  'inline-flex h-10 items-center rounded-lg border border-border bg-card px-4 text-[13px] font-medium text-foreground transition-colors duration-150 hover:bg-muted/60 active:scale-[0.97] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring'

export function SkillsHero({
  counts,
}: {
  counts: Record<ResourceCategory | 'all', number>
}) {
  return (
    <header className="pt-2">
      <div className="grid items-center gap-8 lg:grid-cols-[1.05fr_0.95fr] lg:gap-10">
        <div>
          <p className="inline-flex items-center gap-1.5 rounded-full border border-border bg-card px-3 py-1 text-[11px] font-medium uppercase tracking-[0.14em] text-muted-foreground">
            <Sparkles className="size-3.5 text-amber-500/80" aria-hidden />
            the shelf this app runs on
          </p>
          <h1 className="mt-4 text-[34px] font-semibold leading-[1.08] tracking-tight text-gray-900 dark:text-gray-50 sm:text-[44px]">
            Build a website. Or make the one you&nbsp;have, better.
          </h1>
          <p className="mt-4 max-w-xl text-[15px] leading-relaxed text-muted-foreground">
            {counts.all} field-tested resources - the UI libraries, tools, prompts and design
            patterns this app is actually built from. Start a new project on a foundation you
            own, or hand your existing site an audit, a polish pass and one showpiece it will
            not forget.
          </p>
          <div className="mt-6 flex flex-wrap gap-3">
            <a href="#skills-journeys" className={INK_BUTTON}>
              Start from scratch
            </a>
            <a href="#skills-journeys" className={OUTLINE_BUTTON}>
              Improve an existing site
            </a>
          </div>
          <p className="mt-5 text-[13px] leading-relaxed text-muted-foreground/80">
            {counts.libraries} UI libraries · {counts.tools} developer tools · {counts.prompts}{' '}
            AI prompts · {counts.patterns} design patterns · every snippet verified against code
            that ships
          </p>
        </div>

        <BrowserFrame caption="The 7-step pipeline this shelf powers - logo in, DESIGN.md out.">
          <video
            autoPlay
            muted
            loop
            playsInline
            preload="metadata"
            poster="/onboarding/welcome-demo-poster.jpg"
            className="absolute inset-0 size-full object-cover"
            aria-label="MrDesign.md demo video: upload a logo, answer three questions, get a design system"
          >
            <source src="/onboarding/welcome-demo.mp4" type="video/mp4" />
          </video>
        </BrowserFrame>
      </div>
    </header>
  )
}
