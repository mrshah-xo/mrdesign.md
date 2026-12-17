'use client'

// ============================================================
// Skills Library - presentation components.
//
// One consistent card system for the four resource categories:
// LibraryCard, ToolCard, PromptCard, PatternCard. Shared plumbing:
// copy-to-clipboard, a Reveal panel that expands in place (never a
// nested scrollbar), and the live previews that ride the real
// components this project actually ships.
// ============================================================

import { useState } from 'react'
import {
  ArrowUpRight,
  Boxes,
  Check,
  ChevronDown,
  Copy,
  ExternalLink,
  Globe,
  Shapes,
  Sparkles,
  Terminal,
} from 'lucide-react'
import { toast } from 'sonner'

import { GlassSurface } from '@/components/ui/glass-surface'
import { GooeyInput } from '@/components/ui/gooey-input'
import { ImagesBadge } from '@/components/ui/images-badge'
import { MagneticButton } from '@/components/ui/magnetic-button'
import { EmptyFolderArt } from '@/components/templates/template-gallery'
import type {
  LibraryResource,
  PatternResource,
  PromptResource,
  ResourceCategory,
  ResourceLabel,
  ToolResource,
} from '@/components/skills/skills-resources'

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

export function CopyButton({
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
        'inline-flex shrink-0 cursor-pointer items-center gap-1.5 rounded-lg font-medium transition-all duration-150 active:scale-[0.97] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring ' +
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

// ---------------- chips + links ----------------

const LABEL_STYLES: Record<ResourceLabel, string> = {
  'Open source': 'border-border bg-muted text-muted-foreground',
  'Built here':
    'border-emerald-500/25 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300',
  'Borrowed / Remixed':
    'border-amber-500/30 bg-amber-100/70 text-amber-800 dark:bg-amber-400/10 dark:text-amber-300',
  'CLI tool': 'border-border bg-muted text-muted-foreground',
  'AI prompt': 'border-border bg-muted text-muted-foreground',
  'Design pattern': 'border-border bg-muted text-muted-foreground',
}

export function LabelChip({ label }: { label: ResourceLabel }) {
  return (
    <span
      className={
        'inline-flex shrink-0 items-center rounded-full border px-2 py-0.5 text-[11px] font-medium leading-4 ' +
        LABEL_STYLES[label]
      }
    >
      {label}
    </span>
  )
}

function EnvChip({ environment }: { environment: 'Terminal' | 'Browser' }) {
  const Icon = environment === 'Terminal' ? Terminal : Globe
  return (
    <span className="inline-flex shrink-0 items-center gap-1 rounded-full border border-border bg-muted px-2 py-0.5 text-[11px] font-medium leading-4 text-muted-foreground">
      <Icon className="size-3" />
      {environment}
    </span>
  )
}

function OutboundLink({
  href,
  label,
}: {
  href: string
  label: string
}) {
  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      className="inline-flex h-8 shrink-0 items-center gap-1.5 rounded-lg border border-border bg-card px-3 text-xs font-medium text-foreground transition-colors duration-150 hover:bg-muted/60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring active:scale-[0.97]"
    >
      {label}
      <ExternalLink className="size-3 text-muted-foreground" aria-hidden />
    </a>
  )
}

/** Consistent bottom rail for every card: primary action left, toggle right. */
function CardFooter({ children }: { children: React.ReactNode }) {
  return (
    <div className="mt-auto flex items-center justify-between gap-3 border-t border-border/60 px-5 py-3">
      {children}
    </div>
  )
}

/** Right-side expand/collapse toggle with a stable, honest label. */
function RevealToggle({
  expanded,
  onToggle,
  showLabel,
  hideLabel,
}: {
  expanded: boolean
  onToggle: () => void
  showLabel: string
  hideLabel: string
}) {
  return (
    <button
      type="button"
      onClick={onToggle}
      aria-expanded={expanded}
      className="inline-flex shrink-0 cursor-pointer items-center gap-1 text-xs font-medium text-muted-foreground transition-colors duration-150 hover:text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
    >
      {expanded ? hideLabel : showLabel}
      <ChevronDown
        className={
          'size-3.5 transition-transform duration-200' + (expanded ? ' rotate-180' : '')
        }
        aria-hidden
      />
    </button>
  )
}

// ---------------- Reveal panel ----------------

/**
 * Long text that expands in place. Collapsed shows a clamped preview with
 * a soft fade; expanded shows the whole document - no nested scrollbar,
 * no horizontal scrolling (lines wrap).
 */
function RevealPanel({
  text,
  expanded,
  collapsedLines = 6,
  variant = 'code',
}: {
  text: string
  expanded: boolean
  collapsedLines?: number
  variant?: 'code' | 'doc'
}) {
  const base =
    variant === 'code'
      ? 'whitespace-pre-wrap break-words rounded-lg border border-border/70 bg-muted/40 p-4 font-mono text-[13px] leading-relaxed text-muted-foreground'
      : 'whitespace-pre-wrap break-words rounded-lg border border-border/70 bg-muted/40 p-4 font-sans text-sm leading-relaxed text-muted-foreground'
  return (
    <div className="relative">
      <pre
        className={
          base + (expanded ? '' : ' overflow-hidden')
        }
        style={
          expanded
            ? undefined
            : {
                display: '-webkit-box',
                WebkitLineClamp: collapsedLines,
                WebkitBoxOrient: 'vertical',
              }
        }
      >
        {text}
      </pre>
      {!expanded && (
        <div
          aria-hidden
          className="pointer-events-none absolute inset-x-0 bottom-0 h-8 rounded-b-lg bg-gradient-to-t from-muted/60 to-transparent"
        />
      )}
    </div>
  )
}

/** Single-line command with its copy button in the predictable top-right spot. */
function CommandBlock({ command }: { command: string }) {
  return (
    <div className="relative">
      <pre className="whitespace-pre-wrap break-words rounded-lg border border-border/70 bg-muted/40 py-3 pl-4 pr-24 font-mono text-[13px] leading-relaxed text-foreground">
        {command}
      </pre>
      <div className="absolute right-2 top-1/2 -translate-y-1/2">
        <CopyButton text={command} label="Copy" />
      </div>
    </div>
  )
}

// ---------------- live previews (the real components) ----------------

/** Self-contained stateful demo so each card stays independent. */
function GooeyDemo() {
  const [value, setValue] = useState('')
  return (
    <div className="flex h-full items-center justify-center p-3">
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

function LivePreview({ kind }: { kind: NonNullable<PatternResource['preview']> }) {
  return (
    <div className="flex h-36 items-center justify-center overflow-hidden rounded-lg border border-border/70 bg-muted/30">
      {kind === 'ink' && (
        <div className="flex flex-wrap items-center justify-center gap-2 p-3">
          <span className="inline-flex h-8 items-center rounded-lg bg-btn-ink px-3.5 text-xs font-medium text-btn-ink-fg shadow-[inset_0_1px_0_rgb(255_255_255/0.09),0_1px_3px_rgb(0_0_0/0.28)]">
            Primary
          </span>
          <span className="inline-flex h-8 items-center rounded-lg border border-border bg-card px-3.5 text-xs text-muted-foreground">
            Secondary
          </span>
          <span className="w-full text-center text-[11px] text-muted-foreground">
            one ink - both themes
          </span>
        </div>
      )}
      {kind === 'glass' && (
        <GlassSurface
          slot="panel"
          radius={10}
          className="px-4 py-2 text-xs text-gray-900 dark:text-gray-50"
          glassClassName="border border-white/40"
          fallbackClassName="rounded-md border border-border bg-card px-4 py-2 text-xs"
        >
          Real refraction glass
        </GlassSurface>
      )}
      {kind === 'magnetic' && (
        <MagneticButton strength={0.5} maxDistance={40}>
          <span className="inline-flex h-8 cursor-default items-center rounded-lg bg-btn-ink px-4 text-xs font-medium text-btn-ink-fg shadow-[inset_0_1px_0_rgb(255_255_255/0.09),0_1px_3px_rgb(0_0_0/0.28)]">
            Pull me
          </span>
        </MagneticButton>
      )}
      {kind === 'gooey' && <GooeyDemo />}
      {kind === 'badge' && (
        <ImagesBadge
          text="Announcement badge"
          images={['/badge/tokens.png', '/badge/type.png', '/badge/ui.png']}
        />
      )}
      {kind === 'folder' && (
        <div className="flex h-full items-center justify-center py-4">
          <EmptyFolderArt />
        </div>
      )}
    </div>
  )
}

// ---------------- card visuals ----------------

/**
 * Decorative card header art. Deliberately typographic / schematic -
 * never a fake screenshot of someone else's UI. Each category gets its
 * own motif so a scan of the grid reads by shape, not by text.
 */
function LibraryVisual({ resource }: { resource: LibraryResource }) {
  const initial = (resource.name.replace(/[^A-Za-z0-9]/g, '').charAt(0) || '\u00b7').toUpperCase()
  return (
    <div className="relative flex h-24 items-center overflow-hidden rounded-lg border border-border/70 bg-gradient-to-br from-sky-500/10 via-transparent to-indigo-500/10">
      <span
        aria-hidden
        className="pointer-events-none absolute -right-3 -top-7 select-none text-[72px] font-bold leading-none text-foreground/[0.06]"
      >
        {initial}
      </span>
      <span className="ml-4 inline-flex size-12 shrink-0 items-center justify-center rounded-xl border border-border bg-card text-lg font-semibold text-gray-900 shadow-sm dark:text-gray-50">
        {initial}
      </span>
      <span className="ml-3 flex min-w-0 flex-col">
        <span className="truncate text-[13px] font-medium text-gray-900 dark:text-gray-50">
          {resource.name}
        </span>
        <span className="truncate text-[11px] text-muted-foreground">
          {resource.technologies.slice(0, 3).join(' \u00b7 ')}
        </span>
      </span>
    </div>
  )
}

function ToolVisual({ command }: { command?: string }) {
  const first = (command ?? 'npx @mrdesign/cli init').split('\n')[0]
  return (
    <div className="h-24 overflow-hidden rounded-lg border border-border/70 bg-zinc-900 px-3 py-2.5 font-mono text-[12px] leading-relaxed text-zinc-100 shadow-inner dark:bg-black/70">
      <div className="mb-1.5 flex items-center gap-1.5">
        <span className="size-2 rounded-full bg-red-400/80" aria-hidden />
        <span className="size-2 rounded-full bg-amber-400/80" aria-hidden />
        <span className="size-2 rounded-full bg-emerald-400/80" aria-hidden />
        <span className="ml-1 text-[10px] text-zinc-500">terminal</span>
      </div>
      <p className="truncate">
        <span className="text-emerald-400">$</span> {first}
      </p>
      <p className="text-[11px] text-zinc-500">…runs where you already work</p>
    </div>
  )
}

function PromptVisual({ resource }: { resource: PromptResource }) {
  return (
    <div className="relative flex h-24 items-center overflow-hidden rounded-lg border border-border/70 bg-gradient-to-br from-amber-400/10 via-transparent to-fuchsia-500/10">
      <span
        aria-hidden
        className="pointer-events-none absolute -right-1 -top-7 select-none font-serif text-[80px] leading-none text-foreground/[0.06]"
      >
        &ldquo;
      </span>
      <Sparkles className="ml-4 size-5 shrink-0 text-amber-500/80" aria-hidden />
      <span className="ml-3 flex min-w-0 flex-col">
        <span className="truncate text-[13px] font-medium text-gray-900 dark:text-gray-50">
          {resource.name}
        </span>
        <span className="truncate text-[11px] text-muted-foreground">
          paste-ready prompt · copy in one click
        </span>
      </span>
    </div>
  )
}

/** Full-width mini demo riding the real components - the pattern card header. */
function PatternVisual({ resource }: { resource: PatternResource }) {
  if (resource.preview) {
    return (
      <div className="flex h-32 items-center justify-center overflow-hidden rounded-lg border border-border/70 bg-muted/30">
        <LivePreview kind={resource.preview} />
      </div>
    )
  }
  return (
    <div className="flex h-24 items-center gap-3 overflow-hidden rounded-lg border border-border/70 bg-gradient-to-br from-emerald-500/10 via-transparent to-sky-500/10 px-4">
      <Shapes className="size-5 shrink-0 text-emerald-600/70 dark:text-emerald-300/70" aria-hidden />
      <p className="line-clamp-2 text-[12px] leading-relaxed text-muted-foreground">
        {resource.what}
      </p>
    </div>
  )
}

// ---------------- shared frames ----------------

/**
 * Mini browser chrome around real media (the app's own demo video or
 * screenshots). Purely presentational - the frame makes a plain <video>
 * or <Image> read as "this is the product running".
 */
export function BrowserFrame({
  caption,
  url = 'mrdesign.md',
  children,
}: {
  caption?: string
  url?: string
  children: React.ReactNode
}) {
  return (
    <figure className="w-full">
      <div className="overflow-hidden rounded-xl border border-border bg-card shadow-[0_18px_50px_rgb(0_0_0/0.10)]">
        <div className="flex items-center gap-2 border-b border-border/70 bg-muted/50 px-3 py-2">
          <span className="size-2.5 rounded-full bg-red-400/80" aria-hidden />
          <span className="size-2.5 rounded-full bg-amber-400/80" aria-hidden />
          <span className="size-2.5 rounded-full bg-emerald-400/80" aria-hidden />
          <span className="ml-2 min-w-0 flex-1 truncate rounded-md border border-border/70 bg-card px-2.5 py-1 text-center text-[11px] text-muted-foreground">
            {url}
          </span>
        </div>
        <div className="relative aspect-[16/10] bg-muted">{children}</div>
      </div>
      {caption && (
        <figcaption className="mt-2.5 text-center text-xs leading-relaxed text-muted-foreground">
          {caption}
        </figcaption>
      )}
    </figure>
  )
}

// ---------------- category tiles ----------------

const CATEGORY_ICONS: Record<ResourceCategory, typeof Boxes> = {
  libraries: Boxes,
  tools: Terminal,
  prompts: Sparkles,
  patterns: Shapes,
}

/** Tiny schematic strip per category - shape, not text. */
function TileMotif({ category }: { category: ResourceCategory }) {
  if (category === 'libraries') {
    return (
      <span className="flex items-center gap-1.5" aria-hidden>
        {['S', 'R', 'M', 'A'].map((letter) => (
          <span
            key={letter}
            className="inline-flex size-7 items-center justify-center rounded-lg border border-border bg-card text-[11px] font-semibold text-gray-900 shadow-sm dark:text-gray-50"
          >
            {letter}
          </span>
        ))}
        <span className="text-[11px] font-medium text-muted-foreground">+4</span>
      </span>
    )
  }
  if (category === 'tools') {
    return (
      <span
        aria-hidden
        className="inline-flex items-center gap-2 rounded-lg bg-zinc-900 px-3 py-1.5 font-mono text-[11px] text-zinc-100 dark:bg-black/70"
      >
        <span className="text-emerald-400">&gt;_</span>
        <span className="text-zinc-400">npx mrdesign</span>
      </span>
    )
  }
  if (category === 'prompts') {
    return (
      <span aria-hidden className="inline-flex items-center gap-1.5">
        <Sparkles className="size-4 text-amber-500/80" />
        <span className="inline-flex items-center rounded-lg border border-border bg-card px-3 py-1.5 text-[11px] text-muted-foreground shadow-sm">
          paste &amp; run
        </span>
      </span>
    )
  }
  return (
    <span aria-hidden className="inline-flex items-center gap-1.5">
      <span className="size-7 rounded-lg border border-border bg-gradient-to-br from-emerald-400/40 to-sky-400/40 shadow-sm" />
      <span className="inline-flex h-7 items-center rounded-full bg-btn-ink px-3 text-[10px] font-medium text-btn-ink-fg">
        ink
      </span>
      <span className="size-7 rounded-full border border-white/40 bg-white/30 shadow-sm backdrop-blur-[2px]" />
    </span>
  )
}

/** Direct-access tile: one click lands the visitor inside a category. */
export function CategoryTile({
  category,
  count,
  blurb,
  onPick,
}: {
  category: ResourceCategory
  count: number
  blurb: string
  onPick: () => void
}) {
  const Icon = CATEGORY_ICONS[category]
  return (
    <button
      type="button"
      onClick={onPick}
      className="group flex cursor-pointer flex-col gap-3 rounded-xl border border-border bg-card p-5 text-left shadow-sm transition-all duration-150 hover:border-foreground/25 hover:shadow-md focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring active:scale-[0.99]"
    >
      <span className="flex items-center justify-between gap-2">
        <span className="inline-flex size-9 items-center justify-center rounded-lg border border-border bg-muted/60 text-muted-foreground transition-colors group-hover:text-foreground">
          <Icon className="size-4.5" aria-hidden />
        </span>
        <span className="inline-flex items-center gap-1 text-[11px] font-medium text-muted-foreground">
          {count} {count === 1 ? 'resource' : 'resources'}
          <ArrowUpRight className="size-3.5 transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5" aria-hidden />
        </span>
      </span>
      <span className="flex min-h-[34px] items-center">
        <TileMotif category={category} />
      </span>
      <span className="flex flex-col">
        <span className="text-[15px] font-semibold tracking-tight text-gray-900 dark:text-gray-50">
          {category === 'libraries'
            ? 'UI Libraries'
            : category === 'tools'
              ? 'CLI & Tools'
              : category === 'prompts'
                ? 'AI Prompts'
                : 'Design Patterns'}
        </span>
        <span className="mt-0.5 text-[13px] leading-relaxed text-muted-foreground">{blurb}</span>
      </span>
    </button>
  )
}

// ---------------- shared card frame ----------------

function Card({ children, className = '' }: { children: React.ReactNode; className?: string }) {
  return (
    <article
      className={
        'flex min-w-0 flex-col rounded-xl border border-border bg-card shadow-sm transition-colors duration-150 hover:border-foreground/25 ' +
        className
      }
    >
      {children}
    </article>
  )
}

function CardBody({ children }: { children: React.ReactNode }) {
  return <div className="flex min-w-0 flex-1 flex-col gap-3 p-5">{children}</div>
}

// ---------------- A. UI Libraries ----------------

export function LibraryCard({ resource }: { resource: LibraryResource }) {
  return (
    <Card>
      <div className="px-5 pt-5">
        <LibraryVisual resource={resource} />
      </div>
      <CardBody>
        <div className="flex items-center justify-between gap-2">
          <p className="truncate text-[13px] text-muted-foreground">
            {resource.origin ?? 'Repository'}
          </p>
          {resource.label && <LabelChip label={resource.label} />}
        </div>
        <div>
          <h3 className="text-base font-semibold tracking-tight text-gray-900 dark:text-gray-50">
            {resource.name}
          </h3>
          <p className="mt-0.5 text-xs text-muted-foreground">
            {resource.technologies.join(' · ')}
          </p>
        </div>
        <p className="text-sm leading-relaxed text-muted-foreground">{resource.description}</p>
        {resource.note && (
          <p className="text-[13px] leading-relaxed text-muted-foreground/90">{resource.note}</p>
        )}
      </CardBody>
      <CardFooter>
        <OutboundLink href={resource.url ?? '#'} label={resource.urlLabel ?? 'Open resource'} />
        {resource.license && (
          <span className="text-xs text-muted-foreground">{resource.license} license</span>
        )}
      </CardFooter>
    </Card>
  )
}

// ---------------- B. CLI & Developer Tools ----------------

export function ToolCard({ resource }: { resource: ToolResource }) {
  return (
    <Card>
      <div className="px-5 pt-5">
        <ToolVisual command={resource.command} />
      </div>
      <CardBody>
        <div className="flex items-center justify-between gap-2">
          <EnvChip environment={resource.environment} />
          {resource.label && <LabelChip label={resource.label} />}
        </div>
        <h3 className="text-base font-semibold tracking-tight text-gray-900 dark:text-gray-50">
          {resource.name}
        </h3>
        <p className="text-sm leading-relaxed text-muted-foreground">{resource.description}</p>
        <p className="text-[13px] leading-relaxed text-muted-foreground/90">
          <span className="font-medium text-foreground">When to use: </span>
          {resource.whenToUse}
        </p>
        {resource.command && <CommandBlock command={resource.command} />}
        {resource.note && (
          <p className="text-xs leading-relaxed text-muted-foreground/80">{resource.note}</p>
        )}
      </CardBody>
      {resource.url && (
        <CardFooter>
          <OutboundLink href={resource.url} label={resource.urlLabel ?? 'Open documentation'} />
        </CardFooter>
      )}
    </Card>
  )
}

// ---------------- C. AI Prompts ----------------

export function PromptCard({ resource }: { resource: PromptResource }) {
  const [expanded, setExpanded] = useState(false)
  return (
    <Card>
      <div className="px-5 pt-5">
        <PromptVisual resource={resource} />
      </div>
      <CardBody>
        <div className="flex items-center justify-between gap-2">
          <p className="truncate text-[13px] text-muted-foreground">
            {resource.useCases.join(' · ')}
          </p>
          {resource.label && <LabelChip label={resource.label} />}
        </div>
        <h3 className="text-base font-semibold tracking-tight text-gray-900 dark:text-gray-50">
          {resource.name}
        </h3>
        <p className="text-sm leading-relaxed text-muted-foreground">{resource.description}</p>
        <RevealPanel
          text={resource.prompt}
          expanded={expanded}
          collapsedLines={4}
          variant="doc"
        />
      </CardBody>
      <CardFooter>
        <CopyButton text={resource.prompt} label="Copy prompt" />
        <RevealToggle
          expanded={expanded}
          onToggle={() => setExpanded((v) => !v)}
          showLabel="Show full prompt"
          hideLabel="Collapse prompt"
        />
      </CardFooter>
    </Card>
  )
}

// ---------------- D. Design Patterns & Techniques ----------------

export function PatternCard({ resource }: { resource: PatternResource }) {
  const [expanded, setExpanded] = useState(false)
  return (
    <Card>
      <div className="px-5 pt-5">
        <PatternVisual resource={resource} />
      </div>
      <CardBody>
        <div className="flex items-center justify-between gap-2">
          <p className="truncate text-[13px] text-muted-foreground">{resource.group}</p>
          {resource.label && <LabelChip label={resource.label} />}
        </div>
        <h3 className="text-base font-semibold tracking-tight text-gray-900 dark:text-gray-50">
          {resource.name}
        </h3>
        {resource.originNote && (
          <p className="-mt-1.5 text-xs text-muted-foreground/80">{resource.originNote}</p>
        )}
        <p className="text-sm leading-relaxed text-muted-foreground">{resource.what}</p>
        <p className="text-[13px] leading-relaxed text-muted-foreground/90">
          <span className="font-medium text-foreground">Where: </span>
          {resource.where}
        </p>
        <p className="text-[13px] leading-relaxed text-muted-foreground/90">
          <span className="font-medium text-foreground">How: </span>
          {resource.how}
        </p>
        <RevealPanel text={resource.code} expanded={expanded} collapsedLines={6} />
      </CardBody>
      <CardFooter>
        <CopyButton text={resource.code} label="Copy recipe" />
        <RevealToggle
          expanded={expanded}
          onToggle={() => setExpanded((v) => !v)}
          showLabel="Implementation"
          hideLabel="Hide implementation"
        />
      </CardFooter>
    </Card>
  )
}

/** Featured compact card: points a first-time visitor into a category. */
export function FeaturedCompact({
  title,
  description,
  action,
  onClick,
}: {
  title: string
  description: string
  action: string
  onClick: () => void
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="group flex w-full cursor-pointer flex-col gap-1.5 rounded-xl border border-border bg-card p-5 text-left shadow-sm transition-colors duration-150 hover:border-foreground/25 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring active:scale-[0.99]"
    >
      <span className="flex items-center justify-between gap-2 text-base font-semibold tracking-tight text-gray-900 dark:text-gray-50">
        {title}
        <ArrowUpRight className="size-4 shrink-0 text-muted-foreground transition-colors group-hover:text-foreground" aria-hidden />
      </span>
      <span className="text-[13px] leading-relaxed text-muted-foreground">{description}</span>
      <span className="text-xs font-medium text-muted-foreground/80">{action}</span>
    </button>
  )
}
