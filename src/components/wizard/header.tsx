'use client'

import { useSyncExternalStore, useState } from 'react'
import { motion } from 'framer-motion'
import {
  ChevronDown,
  ChevronRight,
  Clock,
  KeyRound,
  LayoutTemplate,
  Loader2,
  Plus,
  RotateCcw,
  SlidersHorizontal,
  Sparkles,
} from 'lucide-react'
import { useTheme } from 'next-themes'
import { cn } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from '@/components/ui/popover'
import { Separator } from '@/components/ui/separator'
import { AppearanceContent } from '@/components/wizard/appearance-panel'
import { GitHubStarButton } from '@/components/wizard/github-star-button'
import { LogoThumb } from '@/components/wizard/logo-thumb'
import { SecretsPanel } from '@/components/wizard/secrets-panel'
import { GlassSurface } from '@/components/ui/glass-surface'
import { resetAppearance } from '@/lib/client/appearance'
import { prettyStatus } from '@/components/wizard/status-badge'
import type { ProjectSummary } from '@/lib/types'

export type AppView = 'home' | 'templates'

interface HeaderProps {
  projects: ProjectSummary[]
  loadingProjects: boolean
  onOpenProject: (id: string) => void
  onNewProject: () => void
  /** Wizard completion percentage (0-100); hidden while undefined. */
  progress?: number
  /** Which main view is active - drives the segmented switch state. */
  view?: AppView
  /** Switch the main view (templates live behind the nav bar, not on home). */
  onViewChange?: (view: AppView) => void
  /** Landing view: header floats transparently on the full-bleed cloud sky. */
  overSky?: boolean
}

/**
 * Segmented view switch - Studio | Templates. A morphing indicator
 * slides between the two stops (spring layoutId), so the control reads
 * like an iOS segmented control: current location is always visible and
 * the motion itself is the feedback. Adding future views means adding
 * one entry here, not more buttons in the chrome.
 */
function ViewSwitch({
  view,
  onViewChange,
  overSky,
}: {
  view: AppView
  onViewChange?: (view: AppView) => void
  overSky: boolean
}) {
  const items = [
    { id: 'home' as const, label: 'Studio', icon: Sparkles },
    { id: 'templates' as const, label: 'Templates', icon: LayoutTemplate },
  ]

  return (
    <div
      role="navigation"
      aria-label="Primary"
      className={cn(
        'flex items-center gap-0.5 rounded-full border p-0.5',
        overSky
          ? 'border-white/30 bg-white/10 shadow-[inset_0_1px_0_rgb(255_255_255/0.22)]'
          : 'border-border bg-muted/50'
      )}
    >
      {items.map(({ id, label, icon: Icon }) => {
        const active = view === id
        return (
          <button
            key={id}
            type="button"
            onClick={() => onViewChange?.(id)}
            aria-current={active ? 'page' : undefined}
            title={label}
            className={cn(
              'relative flex h-7 items-center gap-1.5 rounded-full px-2 text-[13px] font-normal transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:px-3',
              active
                ? overSky
                  ? 'text-white'
                  : 'text-foreground'
                : overSky
                  ? 'text-white/70 hover:text-white'
                  : 'text-muted-foreground hover:text-foreground'
            )}
          >
            {active && (
              <motion.span
                layoutId="header-view-pill"
                transition={{ type: 'spring', stiffness: 520, damping: 38 }}
                className={cn(
                  'absolute inset-0 rounded-full',
                  overSky
                    ? 'bg-white/25 shadow-[0_1px_6px_rgb(0_0_0/0.16),inset_0_1px_0_rgb(255_255_255/0.35)]'
                    : 'bg-background shadow-[0_1px_4px_rgb(0_0_0/0.12)]'
                )}
              />
            )}
            <Icon className="relative z-10 size-3.5" />
            <span className="relative z-10 hidden sm:inline">{label}</span>
          </button>
        )
      })}
    </div>
  )
}

export function Header({ projects, loadingProjects, onOpenProject, onNewProject, progress, view = 'home', onViewChange, overSky = false }: HeaderProps) {
  // Radix DropdownMenu generates useId() values that can differ between the
  // server and client render in dev, producing a hydration mismatch warning.
  // The dropdown is the only SSR-rendered Radix component, so we gate it on
  // mount: identical markup server-side (inert button), real menu after hydration.
  // useSyncExternalStore is the hydration-safe way to detect "client mounted"
  // without a setState-in-effect round trip.
  const emptySubscribe = () => () => {}
  const mounted = useSyncExternalStore(
    emptySubscribe,
    () => true,
    () => false
  )

  // Workspace toolbox popover + the API keys sheet it opens. Every
  // utility and future feature lives behind ONE button, so the visible
  // chrome stays fixed no matter how many capabilities the app gains.
  const [toolboxOpen, setToolboxOpen] = useState(false)
  const [secretsOpen, setSecretsOpen] = useState(false)
  const { setTheme } = useTheme()

  return (
    // Detached floating nav - a pill that hovers above the page (12px
    // clearance), like the Mainline reference. It stays sticky while
    // scrolling; content slides under it, and the pill surface stays
    // readable in every preset: LiquidGlass lens on Glass, smoked glass
    // over the sky, frosted df-glass pane elsewhere.
    <header className="sticky top-3 z-40 px-3 sm:px-4">
      <GlassSurface
        radius={999}
        bevelDepth={12}
        scale={30}
        aberration={2}
        frost={0.35}
        tint={overSky ? 0.14 : 0.1}
        className="relative mx-auto grid h-14 w-full max-w-6xl grid-cols-[auto_1fr_auto] items-center gap-1.5 rounded-full py-1 pl-4 pr-2 sm:gap-2 sm:pl-6 sm:pr-2.5"
        glassClassName={
          overSky
            ? 'border border-white/35 shadow-[0_14px_44px_rgb(0_0_0/0.28),inset_0_1px_0_rgb(255_255_255/0.55)]'
            : 'border border-white/45 shadow-[0_12px_36px_rgb(0_0_0/0.16),inset_0_1px_0_rgb(255_255_255/0.6)]'
        }
        fallbackClassName={
          overSky
            ? 'border border-white/25 bg-neutral-900/30 shadow-[0_10px_30px_rgb(0_0_0/0.25)] backdrop-blur-md'
            : 'df-glass border border-border shadow-sm'
        }
      >
        {/* Zone 1 - brand. Sacramento calligraphy wordmark, matching the
            retired PNG signature; clicking it returns to the Studio. */}
        <button
          type="button"
          onClick={() => onViewChange?.('home')}
          aria-label="MrDesign.md - back to start"
          title="MrDesign.md - back to start"
          className={
            'font-identity shrink-0 cursor-pointer pr-1 text-xl leading-[1.5] tracking-normal transition-opacity hover:opacity-70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background sm:text-3xl ' +
            (overSky
              ? // White calligraphy over the sky, like the reference hero.
                'text-white [text-shadow:0_1px_3px_rgb(0_0_0/0.22)]'
              : 'text-gray-900 dark:text-gray-50')
          }
        >
          MrDesign.md
        </button>

        {/* Zone 2 - the morphing view switch, optically centered. */}
        <div className="flex justify-center">
          <ViewSwitch view={view} onViewChange={onViewChange} overSky={overSky} />
        </div>

        {/* Zone 3 - actions: star badge, projects, the one solid CTA,
            and the Workspace toolbox that holds everything else. */}
        <nav aria-label="Workspace actions" className="flex items-center gap-1.5">
          <GitHubStarButton overSky={overSky} />

          {mounted ? (
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button
                variant="ghost"
                size="default"
                className={
                  'gap-1.5 px-2 sm:px-3 ' +
                  (overSky
                    ? 'text-white/85 hover:bg-white/10 hover:text-white'
                    : 'text-muted-foreground hover:bg-muted/60 hover:text-foreground')
                }
                title="Projects"
              >
                <Clock className="size-4" />
                <span className="hidden sm:inline">Projects</span>
                <ChevronDown className="hidden size-3.5 opacity-60 sm:block" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-72">
              <DropdownMenuLabel className="text-xs text-gray-500">
                Projects
              </DropdownMenuLabel>
              <DropdownMenuSeparator />
              {loadingProjects ? (
                <div className="flex items-center justify-center gap-2 py-6 text-sm text-muted-foreground">
                  <Loader2 className="size-4 animate-spin" />
                  Loading…
                </div>
              ) : projects.length === 0 ? (
                <p className="px-3 py-6 text-center text-sm text-muted-foreground">
                  No projects yet.
                </p>
              ) : (
                <div className="max-h-72 overflow-y-auto df-scroll">
                  {projects.map((p) => (
                    <DropdownMenuItem
                      key={p.id}
                      onSelect={() => onOpenProject(p.id)}
                      className="cursor-pointer gap-2.5 py-2.5"
                    >
                      <LogoThumb src={p.logoDataUrl} name={p.name} size={28} />
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-sm font-normal">{p.name}</span>
                        {p.description && (
                          <span className="block truncate text-xs text-muted-foreground">
                            {p.description}
                          </span>
                        )}
                      </span>
                      <Badge
                        variant="secondary"
                        className="shrink-0 border border-border bg-muted text-[10px] text-gray-500 dark:text-gray-400"
                      >
                        {prettyStatus(p.status)}
                      </Badge>
                    </DropdownMenuItem>
                  ))}
                </div>
              )}
            </DropdownMenuContent>
          </DropdownMenu>
          ) : (
            <Button
              variant="ghost"
              size="default"
              className="gap-1.5 px-2 sm:px-3"
              aria-label="Projects"
              title="Projects"
            >
              <Clock className="size-4" />
              <span className="hidden sm:inline">Projects</span>
              <ChevronDown className="hidden size-3.5 opacity-60 sm:block" />
            </Button>
          )}

          <Button
            size="default"
            onClick={onNewProject}
            aria-label="New project"
            title="New project"
            className="gap-1.5 rounded-full bg-primary px-2.5 text-primary-foreground shadow-[0_6px_18px_rgb(0_0_0/0.18)] hover:bg-primary/90 sm:px-3"
          >
            <Plus className="size-4" />
            <span className="hidden sm:inline">New</span>
          </Button>

          {/* Workspace toolbox - the single scalable slot. Appearance,
              API keys and any future capability open from here, so the
              visible chrome never grows. */}
          <Popover open={toolboxOpen} onOpenChange={setToolboxOpen}>
            <PopoverTrigger asChild>
              <Button
                variant="ghost"
                size="icon"
                className={
                  'size-9 shrink-0 ' +
                  (overSky
                    ? 'text-white/85 hover:bg-white/10 hover:text-white'
                    : 'text-muted-foreground hover:bg-muted/60 hover:text-foreground')
                }
                aria-label="Workspace settings"
                title="Workspace settings"
              >
                <SlidersHorizontal className="size-4" />
              </Button>
            </PopoverTrigger>
            <PopoverContent align="end" className="w-80 p-4">
              <div className="mb-3 flex items-center justify-between">
                <p className="text-sm font-semibold">Workspace</p>
                <button
                  type="button"
                  onClick={() => {
                    resetAppearance()
                    setTheme('light')
                  }}
                  className="flex items-center gap-1 text-xs font-normal text-muted-foreground transition-colors hover:text-foreground"
                >
                  <RotateCcw className="size-3" />
                  Reset
                </button>
              </div>

              <div className="max-h-[60vh] space-y-4 overflow-y-auto df-scroll pr-0.5">
                <AppearanceContent />
              </div>

              <Separator className="my-3" />

              <button
                type="button"
                onClick={() => {
                  setToolboxOpen(false)
                  setSecretsOpen(true)
                }}
                className="flex w-full items-center gap-2.5 rounded-lg border border-border px-3 py-2.5 text-left text-sm font-normal text-foreground transition-colors hover:bg-muted/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                <KeyRound className="size-4 text-ink-500" />
                <span className="flex-1">API keys</span>
                <ChevronRight className="size-3.5 text-muted-foreground" />
              </button>
            </PopoverContent>
          </Popover>

          {/* The secrets sheet itself - trigger-less; opened from the
              toolbox row above (or automatically when a key is missing). */}
          <SecretsPanel open={secretsOpen} onOpenChange={setSecretsOpen} />
        </nav>

        {/* Wizard progress hairline - a quick "how far along am I" cue,
            docked to the lower edge of the floating pill. */}
        {typeof progress === 'number' && (
          <div
            role="progressbar"
            aria-label="Wizard progress"
            aria-valuenow={Math.round(progress)}
            aria-valuemin={0}
            aria-valuemax={100}
            className="absolute inset-x-6 bottom-1 h-0.5 overflow-hidden rounded-full bg-border/60"
          >
            <div
              className="h-full bg-primary transition-[width] duration-500 ease-out"
              style={{ width: `${Math.min(100, Math.max(0, progress))}%` }}
            />
          </div>
        )}
      </GlassSurface>
    </header>
  )
}
