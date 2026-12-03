'use client'

import { useSyncExternalStore } from 'react'
import { Clock, ChevronDown, Plus, Loader2, LayoutTemplate } from 'lucide-react'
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
import { AppearancePanel } from '@/components/wizard/appearance-panel'
import { LogoThumb } from '@/components/wizard/logo-thumb'
import { SecretsPanel } from '@/components/wizard/secrets-panel'
import { GlassSurface } from '@/components/ui/glass-surface'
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
  /** Which main view is active - drives the Templates nav state. */
  view?: AppView
  /** Switch the main view (templates live behind the nav bar, not on home). */
  onViewChange?: (view: AppView) => void
  /** Landing view: header floats transparently on the full-bleed cloud sky. */
  overSky?: boolean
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

  // The light/dark toggle lives inside the AppearancePanel together with
  // the accent, radius, and density controls - one pro appearance entry
  // point instead of scattered toggles.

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
        className="relative mx-auto flex h-14 w-full max-w-6xl items-center justify-between gap-2 rounded-full py-1 pl-4 pr-2 sm:pl-6 sm:pr-2.5"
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
        <div className="flex min-w-0 items-center gap-1.5">
          {/* Brand wordmark in the identity font - Sacramento calligraphy,
              matching the look of the retired PNG signature. Real text stays
              crisp at any zoom and recolors per color mode via CSS (no
              mounted gate - server and hydration renders agree). Clicking it
              returns to the start, same as "New project". */}
          <button
            type="button"
            onClick={() => onViewChange?.('home')}
            aria-label="MrDesign.md - back to start"
            title="MrDesign.md - back to start"
            className={
              'font-identity shrink-0 cursor-pointer pr-1.5 text-2xl leading-[1.5] tracking-normal transition-opacity hover:opacity-70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background sm:text-3xl ' +
              (overSky
                ? // White calligraphy over the sky, like the reference hero.
                  'text-white [text-shadow:0_1px_3px_rgb(0_0_0/0.22)]'
                : 'text-gray-900 dark:text-gray-50')
            }
          >
            MrDesign.md
          </button>

          {/* Primary nav - the template library lives here, not on the
              home page, so the upload flow stays focused. */}
          <button
            type="button"
            onClick={() => onViewChange?.('templates')}
            aria-current={view === 'templates' ? 'page' : undefined}
            title="Template library"
            className={
              'inline-flex h-9 shrink-0 items-center gap-1.5 rounded-md px-2.5 text-sm font-medium transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ' +
              (view === 'templates'
                ? 'bg-muted text-foreground'
                : overSky
                  ? 'text-white/85 hover:bg-white/10 hover:text-white'
                  : 'text-muted-foreground hover:text-foreground')
            }
          >
            <LayoutTemplate className="size-4" />
            <span className="hidden sm:inline">Templates</span>
          </button>
        </div>

        <nav aria-label="Project actions" className="flex items-center gap-2">
          <SecretsPanel />

          <AppearancePanel />

          {/* Utility cluster | project cluster divider - tone follows the
              pill surface (dark smoked pill over the sky, light pane else). */}
          <div
            aria-hidden="true"
            className={cn('h-5 w-px', overSky ? 'bg-white/40' : 'bg-border')}
          />

          {mounted ? (
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button
                variant="outline"
                size="default"
                className="gap-1.5"
                title="Projects"
              >
                <Clock className="size-4 text-gray-400" />
                <span className="hidden sm:inline">Projects</span>
                <ChevronDown className="size-3.5 text-gray-400" />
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
                        <span className="block truncate text-sm font-medium">{p.name}</span>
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
              variant="outline"
              size="default"
              className="gap-1.5"
              aria-label="Projects"
              title="Projects"
            >
              <Clock className="size-4 text-gray-400" />
              <span className="hidden sm:inline">Projects</span>
              <ChevronDown className="size-3.5 text-gray-400" />
            </Button>
          )}

          <Button
            size="default"
            onClick={onNewProject}
            aria-label="New project"
            title="New project"
            className="bg-primary text-primary-foreground hover:bg-primary/90"
          >
            <Plus className="size-4" />
            <span className="hidden sm:inline">New project</span>
          </Button>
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
