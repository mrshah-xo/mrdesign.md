'use client'

// ============================================================
// SkillsWorkshop - the third view behind the nav switch.
//
// One wall that collects everything this project built, borrowed
// and remixed: each skill as a card with a live preview (or the
// recipe itself), a copy button and a beginner-readable "why".
// The Master Unsloper prompt sits on top as the flagship, and the
// field guide at the bottom teaches people to research and vet
// skills themselves - alive or dead, 2025 or 2021.
// ============================================================

import { useMemo, useState } from 'react'
import {
  Activity,
  Check,
  Copy,
  ExternalLink,
  Fish,
  Hammer,
  Lightbulb,
  Map,
  ShieldCheck,
  Terminal,
  Wrench,
} from 'lucide-react'
import { toast } from 'sonner'

import { GlassSurface } from '@/components/ui/glass-surface'
import { GooeyInput } from '@/components/ui/gooey-input'
import { ImagesBadge } from '@/components/ui/images-badge'
import { MagneticButton } from '@/components/ui/magnetic-button'
import { Separator } from '@/components/ui/separator'
import { EmptyFolderArt } from '@/components/templates/template-gallery'
import {
  ALIVE_CHECKS,
  REPO_POINTERS,
  SKILLS,
  SKILL_KIND_LABEL,
  VERIFY_STEPS,
  VET_PROMPT,
  type Skill,
  type SkillKind,
} from '@/components/skills/skills-data'
import {
  UNSLOP_PROMPT,
  UNSLOP_STEPS,
} from '@/components/skills/unsloper-prompt'

// ---------------- copy plumbing ----------------

/** Clipboard with a textarea fallback for non-secure contexts. */
async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text)
    return true
  } catch {
    try {
      const ta = document.createElement('textarea')
      ta.value = text
      ta.style.position = 'fixed'
      ta.style.opacity = '0'
      document.body.appendChild(ta)
      ta.select()
      const ok = document.execCommand('copy')
      document.body.removeChild(ta)
      return ok
    } catch {
      return false
    }
  }
}

function CopyButton({
  text,
  label = 'Copy',
  prominent = false,
}: {
  text: string
  label?: string
  prominent?: boolean
}) {
  const [copied, setCopied] = useState(false)
  return (
    <button
      type="button"
      aria-live="polite"
      onClick={async () => {
        const ok = await copyText(text)
        if (ok) {
          setCopied(true)
          window.setTimeout(() => setCopied(false), 1600)
        } else {
          toast.error('Clipboard blocked by the browser - select the text and copy manually.')
        }
      }}
      className={
        'inline-flex shrink-0 cursor-pointer items-center gap-1.5 rounded-lg font-medium transition-all duration-150 active:scale-[0.97] ' +
        (prominent
          ? 'h-9 bg-btn-ink px-4 text-sm text-btn-ink-fg shadow-[inset_0_1px_0_rgb(255_255_255/0.09),0_1px_3px_rgb(0_0_0/0.28)] hover:bg-btn-ink-hover'
          : 'h-8 border border-border bg-card px-3 text-xs text-muted-foreground hover:bg-muted/60 hover:text-foreground')
      }
    >
      {copied ? (
        <Check className="size-3.5 text-emerald-500" />
      ) : (
        <Copy className={prominent ? 'size-4' : 'size-3.5'} />
      )}
      {copied ? 'Copied' : label}
    </button>
  )
}

// ---------------- small pieces ----------------

const KIND_STYLES: Record<SkillKind, string> = {
  built: 'border-emerald-500/25 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300',
  borrowed:
    'border-amber-500/30 bg-amber-100/70 text-amber-800 dark:bg-amber-400/10 dark:text-amber-300',
  script: 'border-border bg-muted text-muted-foreground',
}

function KindBadge({ kind }: { kind: SkillKind }) {
  return (
    <span
      className={
        'inline-flex items-center rounded-full border px-2 py-0.5 text-[10px] font-medium ' +
        KIND_STYLES[kind]
      }
    >
      {SKILL_KIND_LABEL[kind]}
    </span>
  )
}

/** Live previews - the real components, running on the wall itself. */
function LivePreview({ kind }: { kind: NonNullable<Skill['preview']> }) {
  switch (kind) {
    case 'ink':
      return (
        <div className="flex flex-wrap items-center gap-2 rounded-md border border-border/70 bg-muted/30 p-3">
          <span className="inline-flex h-8 items-center rounded-lg bg-btn-ink px-3.5 text-xs font-medium text-btn-ink-fg shadow-[inset_0_1px_0_rgb(255_255_255/0.09),0_1px_3px_rgb(0_0_0/0.28)]">
            Primary
          </span>
          <span className="inline-flex h-8 items-center rounded-lg border border-border bg-card px-3.5 text-xs text-muted-foreground">
            Secondary
          </span>
          <span className="text-[10px] text-muted-foreground">one ink - both themes</span>
        </div>
      )
    case 'glass':
      return (
        <div className="flex justify-center rounded-md border border-border/70 bg-muted/30 p-4">
          <GlassSurface
            slot="panel"
            radius={10}
            className="px-4 py-2 text-xs text-gray-900 dark:text-gray-50"
            glassClassName="border border-white/40"
            fallbackClassName="rounded-md border border-border bg-card px-4 py-2 text-xs"
          >
            Real refraction glass
          </GlassSurface>
        </div>
      )
    case 'magnetic':
      return (
        <div className="flex justify-center rounded-md border border-border/70 bg-muted/30 py-4">
          <MagneticButton strength={0.5} maxDistance={40}>
            <span className="inline-flex h-8 cursor-default items-center rounded-lg bg-btn-ink px-4 text-xs font-medium text-btn-ink-fg shadow-[inset_0_1px_0_rgb(255_255_255/0.09),0_1px_3px_rgb(0_0_0/0.28)]">
              Pull me
            </span>
          </MagneticButton>
        </div>
      )
    case 'gooey':
      return <GooeyDemo />
    case 'badge':
      return (
        <div className="flex justify-center rounded-md border border-border/70 bg-muted/30 py-3">
          <ImagesBadge
            text="Announcement badge"
            images={['/badge/tokens.png', '/badge/type.png', '/badge/ui.png']}
          />
        </div>
      )
    case 'folder':
      return (
        <div className="flex justify-center rounded-md border border-border/70 bg-muted/30 py-5">
          <EmptyFolderArt />
        </div>
      )
  }
}

/** Self-contained stateful demo so each card stays independent. */
function GooeyDemo() {
  const [value, setValue] = useState('')
  return (
    <div className="rounded-md border border-border/70 bg-muted/30 p-3">
      <GooeyInput
        value={value}
        onValueChange={setValue}
        placeholder="Try it…"
        ariaLabel="Gooey input live demo"
        collapsedWidth={110}
        expandedWidth={200}
      />
    </div>
  )
}

function CodeBlock({ code }: { code: string }) {
  return (
    <pre className="df-scroll max-h-44 overflow-y-auto rounded-md border border-border/70 bg-muted/40 p-3 font-mono text-[11px] leading-relaxed text-muted-foreground">
      {code}
    </pre>
  )
}

function SkillCard({ skill }: { skill: Skill }) {
  return (
    <article className="flex min-w-0 flex-col rounded-lg border border-border bg-card shadow-sm">
      <div className="p-4 pb-2">
        <div className="mb-1.5 flex flex-wrap items-center gap-1.5">
          <KindBadge kind={skill.kind} />
          {skill.from && (
            <span className="truncate text-[10px] text-muted-foreground">{skill.from}</span>
          )}
        </div>
        <h3 className="text-sm font-semibold tracking-tight text-gray-900 dark:text-gray-50">
          {skill.name}
        </h3>
        <p className="mt-1 text-xs leading-relaxed text-muted-foreground">{skill.what}</p>
      </div>

      <div className="px-4">
        {skill.preview ? <LivePreview kind={skill.preview} /> : <CodeBlock code={skill.code} />}
        {skill.preview && (
          <details className="group mt-2">
            <summary className="cursor-pointer select-none text-[11px] font-medium text-muted-foreground transition-colors hover:text-foreground">
              Show the recipe
            </summary>
            <div className="mt-2">
              <CodeBlock code={skill.code} />
            </div>
          </details>
        )}
      </div>

      <div className="mt-auto flex items-start gap-1.5 px-4 pt-3">
        <Lightbulb className="mt-px size-3 shrink-0 text-amber-500" />
        <p className="text-[11px] leading-snug text-muted-foreground">{skill.why}</p>
      </div>

      <div className="mt-3 flex items-center justify-between border-t border-border/60 px-4 py-2.5">
        <CopyButton text={skill.code} label="Copy the recipe" />
        <span className="text-[10px] text-muted-foreground/70">
          {skill.kind === 'borrowed' ? 'port it, don\'t install it' : 'paste anywhere it fits'}
        </span>
      </div>
    </article>
  )
}

// ---------------- the view ----------------

const FILTERS: { id: 'all' | SkillKind; label: string }[] = [
  { id: 'all', label: 'All' },
  { id: 'built', label: 'Built here' },
  { id: 'borrowed', label: 'Borrowed' },
  { id: 'script', label: 'Scripts & patterns' },
]

export function SkillsWorkshop() {
  const [filter, setFilter] = useState<'all' | SkillKind>('all')

  const shown = useMemo(
    () => (filter === 'all' ? SKILLS : SKILLS.filter((s) => s.kind === filter)),
    [filter]
  )
  const counts = useMemo(
    () => ({
      all: SKILLS.length,
      built: SKILLS.filter((s) => s.kind === 'built').length,
      borrowed: SKILLS.filter((s) => s.kind === 'borrowed').length,
      script: SKILLS.filter((s) => s.kind === 'script').length,
    }),
    []
  )

  return (
    <div className="mx-auto w-full max-w-6xl pb-10 pt-2">
      {/* Page header */}
      <header className="mb-6">
        <div className="mb-2 inline-flex items-center gap-1.5 rounded-full border border-amber-500/30 bg-amber-100/70 px-3 py-1 text-xs font-medium text-amber-800 dark:bg-amber-400/10 dark:text-amber-300">
          <Wrench className="size-3.5" />
          Built, borrowed & remixed
        </div>
        <h1 className="text-xl font-semibold tracking-tight text-gray-900 dark:text-gray-50 sm:text-2xl">
          The Skills Wall
        </h1>
        <p className="mt-1 max-w-2xl text-sm text-muted-foreground">
          Every pattern this project built, borrowed or remixed - in one place, each with a live
          preview, a copy button and the reason it exists. Grab one, read it, paste it.
        </p>
      </header>

      {/* ---------------- Master Unsloper ---------------- */}
      <GlassSurface
        slot="panel"
        radius={14}
        className="p-5 sm:p-6"
        glassClassName="border border-white/30 shadow-[0_10px_36px_rgb(0_0_0/0.14),inset_0_1px_0_rgb(255_255_255/0.4)]"
        fallbackClassName="rounded-lg border border-border bg-card shadow-sm"
      >
        <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <h2 className="flex items-center gap-2 text-lg font-semibold tracking-tight text-gray-900 dark:text-gray-50">
              <Hammer className="size-4.5 shrink-0 text-amber-500" />
              The Master Unsloper
            </h2>
            <p className="mt-1 max-w-xl text-sm text-muted-foreground">
              One prompt that turns any agent into a design engineer: it hunts the slop - cramped
              spacing, twelve font weights, buttons that all differ, fighting gradients, cards that
              will not line up - and rebuilds the set into one coherent system.
            </p>
          </div>
          <CopyButton text={UNSLOP_PROMPT} label="Copy the whole prompt" prominent />
        </div>

        <div className="grid grid-cols-1 gap-3 lg:grid-cols-[1.15fr_1fr]">
          <pre className="df-scroll min-w-0 max-h-96 overflow-y-auto rounded-lg border border-border/70 bg-muted/40 p-4 font-mono text-[11px] leading-relaxed text-muted-foreground">
            {UNSLOP_PROMPT}
          </pre>
          <div className="rounded-lg border border-border/70 bg-muted/40 p-4">
            <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
              How to use it
            </p>
            <ol className="mt-2.5 space-y-2 text-xs leading-relaxed text-muted-foreground">
              <li className="flex gap-2">
                <span className="font-semibold text-gray-900 dark:text-gray-50">1.</span>
                Open any coding agent with the project in front of it - Cursor, Claude Code,
                Copilot, Windsurf, v0, whatever you use.
              </li>
              <li className="flex gap-2">
                <span className="font-semibold text-gray-900 dark:text-gray-50">2.</span>
                Paste the whole prompt. It is self-contained - no setup, no dependencies, no build
                step.
              </li>
              <li className="flex gap-2">
                <span className="font-semibold text-gray-900 dark:text-gray-50">3.</span>
                Read its per-step report and revert anything you cannot justify in one sentence.
              </li>
            </ol>
            <p className="mt-3 border-t border-border/60 pt-2.5 text-[11px] leading-snug text-muted-foreground">
              Works on any UI it can see: React, plain HTML, Vue, or a design file described in
              text. The steps are ordered so regressions stay traceable - spacing first, paint
              last.
            </p>
          </div>
        </div>

        <Separator className="my-5" />

        <h3 className="text-sm font-semibold tracking-tight text-gray-900 dark:text-gray-50">
          Read it as a checklist
        </h3>
        <p className="mt-0.5 text-xs text-muted-foreground">
          Not deep into prompting? Follow these by hand - each step says why it matters, so you
          never apply magic blindly.
        </p>
        <ol className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2 xl:grid-cols-3">
          {UNSLOP_STEPS.map((step) => (
            <li
              key={step.n}
              className="rounded-lg border border-border/70 bg-muted/30 p-3"
            >
              <p className="flex items-baseline gap-1.5 text-xs font-semibold text-gray-900 dark:text-gray-50">
                <span className="inline-flex size-4.5 shrink-0 items-center justify-center rounded-full bg-btn-ink text-[9px] font-medium text-btn-ink-fg">
                  {step.n}
                </span>
                {step.title}
              </p>
              <p className="mt-1 text-[11px] leading-snug text-muted-foreground">{step.action}</p>
              <p className="mt-1 text-[11px] leading-snug text-amber-700 dark:text-amber-300/90">
                Why: {step.why}
              </p>
            </li>
          ))}
        </ol>
      </GlassSurface>

      {/* ---------------- Skills catalog ---------------- */}
      <section aria-label="Skills catalog" className="mt-10">
        <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
          <div>
            <h2 className="flex items-center gap-2 text-xl font-semibold tracking-tight text-gray-900 dark:text-gray-50 sm:text-2xl">
              <Wrench className="size-4.5 text-amber-500" />
              The wall
            </h2>
            <p className="mt-1 text-sm text-muted-foreground">
              {SKILLS.length} skills - {counts.built} built here, {counts.borrowed} borrowed and
              remixed, {counts.script} scripts and patterns.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-1.5" aria-label="Filter by source">
            {FILTERS.map((f) => {
              const active = filter === f.id
              return (
                <button
                  key={f.id}
                  type="button"
                  aria-pressed={active}
                  onClick={() => setFilter(f.id)}
                  className={
                    'inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-full border px-3 text-xs font-medium transition-colors duration-150 ' +
                    (active
                      ? 'border-btn-ink bg-btn-ink text-btn-ink-fg'
                      : 'border-border bg-card text-muted-foreground hover:text-foreground')
                  }
                >
                  {f.label}
                  <span className="text-[10px] opacity-70">{counts[f.id]}</span>
                </button>
              )
            })}
          </div>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {shown.map((skill) => (
            <SkillCard key={skill.id} skill={skill} />
          ))}
        </div>
      </section>

      {/* ---------------- Field guide ---------------- */}
      <section aria-label="Field guide" className="mt-12">
        <div className="mb-4">
          <h2 className="flex items-center gap-2 text-xl font-semibold tracking-tight text-gray-900 dark:text-gray-50 sm:text-2xl">
            <Fish className="size-4.5 text-amber-500" />
            Learn to fish
          </h2>
          <p className="mt-1 max-w-2xl text-sm text-muted-foreground">
            This stuff moves fast and half of it goes stale in a month. Where the good repos live,
            how to tell a living library from a dead one, and how to check a pattern still works
            this year - not three years ago.
          </p>
        </div>

        <div className="grid grid-cols-1 gap-3 lg:grid-cols-3">
          {/* Where the good repos live */}
          <div className="rounded-lg border border-border bg-card shadow-sm">
            <div className="flex items-center gap-2 border-b border-border/60 p-4">
              <Map className="size-4 text-muted-foreground" />
              <h3 className="text-sm font-semibold tracking-tight text-gray-900 dark:text-gray-50">
                Where the good repos live
              </h3>
            </div>
            <div className="df-scroll max-h-96 space-y-1 overflow-y-auto p-2">
              {REPO_POINTERS.map((repo) => (
                <a
                  key={repo.name}
                  href={repo.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="group block rounded-md p-2 transition-colors hover:bg-muted/60"
                >
                  <p className="flex items-center gap-1.5 text-xs font-semibold text-gray-900 dark:text-gray-50">
                    {repo.name}
                    <ExternalLink className="size-3 text-muted-foreground/60 transition-colors group-hover:text-foreground" />
                    <span className="rounded-full border border-border bg-muted px-1.5 py-px text-[9px] font-medium text-muted-foreground">
                      {repo.kind}
                    </span>
                  </p>
                  <p className="mt-0.5 text-[11px] leading-snug text-muted-foreground">
                    {repo.note}
                  </p>
                </a>
              ))}
            </div>
          </div>

          {/* Alive or dead */}
          <div className="rounded-lg border border-border bg-card shadow-sm">
            <div className="flex items-center gap-2 border-b border-border/60 p-4">
              <Activity className="size-4 text-muted-foreground" />
              <h3 className="text-sm font-semibold tracking-tight text-gray-900 dark:text-gray-50">
                Alive or dead? Six checks
              </h3>
            </div>
            <ol className="space-y-2.5 p-4">
              {ALIVE_CHECKS.map((check, i) => (
                <li key={check.q} className="flex gap-2.5">
                  <span className="mt-px inline-flex size-4.5 shrink-0 items-center justify-center rounded-full bg-btn-ink text-[9px] font-medium text-btn-ink-fg">
                    {i + 1}
                  </span>
                  <p className="text-[11px] leading-snug text-muted-foreground">
                    <span className="font-semibold text-gray-900 dark:text-gray-50">
                      {check.q}.
                    </span>{' '}
                    {check.how}
                  </p>
                </li>
              ))}
            </ol>
          </div>

          {/* Verify a pattern */}
          <div className="rounded-lg border border-border bg-card shadow-sm">
            <div className="flex items-center gap-2 border-b border-border/60 p-4">
              <ShieldCheck className="size-4 text-muted-foreground" />
              <h3 className="text-sm font-semibold tracking-tight text-gray-900 dark:text-gray-50">
                Still true in 2025, not 2021?
              </h3>
            </div>
            <ol className="space-y-2.5 p-4">
              {VERIFY_STEPS.map((step, i) => (
                <li key={i} className="flex gap-2.5">
                  <span className="mt-px inline-flex size-4.5 shrink-0 items-center justify-center rounded-full bg-btn-ink text-[9px] font-medium text-btn-ink-fg">
                    {i + 1}
                  </span>
                  <p className="text-[11px] leading-snug text-muted-foreground">{step}</p>
                </li>
              ))}
            </ol>
            <div className="border-t border-border/60 p-4">
              <p className="mb-2 flex items-center gap-1.5 text-xs font-semibold text-gray-900 dark:text-gray-50">
                <Terminal className="size-3.5 text-muted-foreground" />
                The vetting prompt
              </p>
              <pre className="df-scroll max-h-32 overflow-y-auto rounded-md border border-border/70 bg-muted/40 p-3 font-mono text-[10.5px] leading-relaxed text-muted-foreground">
                {VET_PROMPT}
              </pre>
              <div className="mt-2">
                <CopyButton text={VET_PROMPT} label="Copy vetting prompt" />
              </div>
            </div>
          </div>
        </div>
      </section>
    </div>
  )
}
