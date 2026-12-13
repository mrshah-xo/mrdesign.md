'use client'

import {
  useCallback,
  useLayoutEffect,
  useRef,
  useSyncExternalStore,
  useState,
  type PointerEvent as ReactPointerEvent,
} from 'react'
import {
  animate,
  motion,
  useAnimationControls,
  useDragControls,
  useMotionValue,
} from 'framer-motion'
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
  Trash2,
  Wrench,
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

export type AppView = 'home' | 'templates' | 'skills'

interface HeaderProps {
  projects: ProjectSummary[]
  loadingProjects: boolean
  onOpenProject: (id: string) => void
  onNewProject: () => void
  /** Ask the shell to delete a project (shell owns confirm + API call). */
  onDeleteProject?: (id: string) => void
  /** Project whose delete is in flight - the row shows a busy spinner. */
  deletingProjectId?: string | null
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
 * Segmented view switch - Studio | Templates | Skills, built as Apple's
 * liquid control: a quiet glass track whose ONLY colored element is the
 * solid black selection lens. Press anywhere on the control and drag -
 * the lens follows the pointer 1:1, swelling in the hand (grab springs)
 * while stretching along the drag axis and squashing perpendicular
 * (volume-preserving); the segment it floats over highlights
 * prospectively; on release it snaps to the nearest stop with a spring
 * and commits that view. A tap (drag under a few px) selects the tapped
 * segment directly, and keyboard activation keeps working through the
 * buttons.
 */
const VIEW_ITEMS = [
  { id: 'home' as const, label: 'Studio', icon: Sparkles },
  { id: 'templates' as const, label: 'Templates', icon: LayoutTemplate },
  { id: 'skills' as const, label: 'Skills', icon: Wrench },
]

const VIEW_SPRING = { type: 'spring' as const, stiffness: 900, damping: 50 }

function ViewSwitch({
  view,
  onViewChange,
  overSky = false,
}: {
  view: AppView
  onViewChange?: (view: AppView) => void
  /** Floating transparently on the cloud sky - track goes white-glass. */
  overSky?: boolean
}) {
  const containerRef = useRef<HTMLDivElement>(null)
  const segRefs = useRef<(HTMLButtonElement | null)[]>([])
  const indicatorRef = useRef<HTMLDivElement>(null)

  // Layout metrics per segment: offsetLeft/offsetWidth relative to the
  // container. These are layout-only properties, so drag transforms on
  // the lens never skew the measurements.
  const [metrics, setMetrics] = useState<{ x: number; w: number }[]>([])
  const measuredOnce = useRef(false)
  const draggingRef = useRef(false)
  const tappedRef = useRef<AppView | null>(null)
  // Whether the current drag session has moved far enough to count as a
  // grab - the swell engages there, not on pointer-down, so a simple tap
  // flies the lens without any bloom.
  const grabbedRef = useRef(false)

  // Liquid lens values: the grab baseline (the solid lens visibly GROWS
  // while held, Apple-style) plus the volume-preserving velocity stretch
  // along the drag axis, all composed into one scale pair. They relax
  // back to 1 with a spring on release.
  const GRAB_X = 1.07
  const GRAB_Y = 1.18
  const stretchX = useMotionValue(1)
  const stretchY = useMotionValue(1)

  // Segment the lens currently floats over. Prospective while dragging,
  // and keeps converging during the post-release spring flight - this is
  // what drives label colors, so a label only turns white once the black
  // lens is actually beneath it (never before, never after it leaves).
  const [lensSeg, setLensSeg] = useState<AppView>(view)

  const dragControls = useDragControls()
  const controls = useAnimationControls()

  const measure = useCallback(() => {
    const next = VIEW_ITEMS.map((_, i) => {
      const el = segRefs.current[i]
      return el ? { x: el.offsetLeft, w: el.offsetWidth } : { x: 0, w: 0 }
    })
    // Never let a detached-refs measurement collapse the lens to zero
    // (e.g. a late fonts.ready firing after a subtree rebuild).
    if (next.every((m) => m.w === 0)) return
    setMetrics((prev) =>
      prev.length === next.length &&
      prev.every(
        (m, i) => Math.abs(m.x - next[i].x) < 0.5 && Math.abs(m.w - next[i].w) < 0.5
      )
        ? prev
        : next
    )
  }, [])

  useLayoutEffect(() => {
    measure()
    const container = containerRef.current
    if (!container) return
    const ro = new ResizeObserver(measure)
    ro.observe(container)
    // Webfonts change label metrics - re-measure once they settle.
    document.fonts?.ready.then(measure).catch(() => {})
    return () => ro.disconnect()
  }, [measure])

  // Track the active stop. The first pass after measuring is instant
  // (no slide-in from the left edge); later moves spring between stops.
  // AnimationControls drive x/width because the drag gesture owns the x
  // axis - the declarative animate prop is ignored for it.
  const viewIndex = VIEW_ITEMS.findIndex((it) => it.id === view)
  useLayoutEffect(() => {
    if (!metrics.length) return
    // Never fight an active drag (e.g. a mid-drag resize re-measure).
    if (draggingRef.current) return
    const m = metrics[viewIndex]
    if (!m) return
    const first = !measuredOnce.current
    measuredOnce.current = true
    controls.start({
      x: m.x,
      width: m.w,
      transition: first ? { duration: 0 } : VIEW_SPRING,
    })
  }, [viewIndex, metrics, controls])

  /** Segment whose midpoint is closest to a viewport x coordinate. */
  const nearestIndex = (center: number) => {
    let best = 0
    let bestDist = Infinity
    segRefs.current.forEach((el, i) => {
      if (!el) return
      const mid = el.getBoundingClientRect().left + el.offsetWidth / 2
      const d = Math.abs(mid - center)
      if (d < bestDist) {
        bestDist = d
        best = i
      }
    })
    return best
  }

  /** Which view the lens is over right now (by its current rect). */
  const segUnderLens = () => {
    const el = indicatorRef.current
    if (!el) return view
    const rect = el.getBoundingClientRect()
    return VIEW_ITEMS[nearestIndex(rect.left + rect.width / 2)].id
  }

  /**
   * Any pointer-down on the control starts a drag session (Apple lets
   * you grab the blob or the track itself). Releasing under a few px is
   * a tap and commits the pressed segment; a real drag commits the
   * nearest stop to the lens.
   */
  const handlePointerDown = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (e.button !== 0 && e.pointerType === 'mouse') return
    const target = e.target as HTMLElement
    const btn = target.closest<HTMLButtonElement>('button[data-view]')
    tappedRef.current = (btn?.dataset.view as AppView | undefined) ?? null
    dragControls.start(e)
  }

  const handleDragStart = () => {
    draggingRef.current = true
    tappedRef.current = null
    grabbedRef.current = false
  }

  const handleDrag = (_: unknown, info: { velocity: { x: number }; point: { x: number } }) => {
    // The grab swell engages on the first real movement of the session (an
    // actual grab), never on pointer-down - so a plain tap moves nothing
    // but the lens itself.
    if (!grabbedRef.current) {
      grabbedRef.current = true
      stretchX.set(GRAB_X)
      stretchY.set(GRAB_Y)
    }

    // Volume-preserving liquid stretch toward the drag direction, riding
    // on the grab baseline. Kept tight (max +0.10/-0.07 over the baseline):
    // a wide blob mid-flight slices through the neighbor segment's icon and
    // reads as a glitch - the reported one.
    const f = Math.min(Math.abs(info.velocity.x) / 1400, 1)
    stretchX.set(GRAB_X + f * 0.1)
    stretchY.set(GRAB_Y - f * 0.07)

    // Highlight the segment the lens currently floats over.
    setLensSeg(segUnderLens())
  }

  const handleDragEnd = (_: unknown, info: { offset: { x: number } }) => {
    draggingRef.current = false

    const isTap = Math.abs(info.offset.x) < 4 && tappedRef.current !== null
    const idx = isTap
      ? VIEW_ITEMS.findIndex((it) => it.id === tappedRef.current)
      : (() => {
          const el = indicatorRef.current
          if (!el) return viewIndex
          const rect = el.getBoundingClientRect()
          return nearestIndex(rect.left + rect.width / 2)
        })()
    tappedRef.current = null

    const target = VIEW_ITEMS[idx]
    if (target && target.id !== view) onViewChange?.(target.id)
    // The lens springs to the chosen stop immediately (the view commit
    // re-runs the stop effect to the same stop); per-frame updates below
    // keep the label colors converging with it.
    setLensSeg(target.id)

    // Snap (back) to the nearest stop and relax the swell + stretch.
    const m = metrics[idx]
    if (m) controls.start({ x: m.x, width: m.w, transition: VIEW_SPRING })
    animate(stretchX, 1, VIEW_SPRING)
    animate(stretchY, 1, VIEW_SPRING)
  }

  return (
    <div
      ref={containerRef}
      role="navigation"
      aria-label="Primary"
      onPointerDown={handlePointerDown}
      className={cn(
        'relative flex touch-pan-y select-none items-center gap-0.5 rounded-full border p-0.5 transition-colors duration-200',
        overSky
          ? 'border-white/30 bg-white/10 shadow-[inset_0_1px_0_rgb(255_255_255/0.22)] backdrop-blur-md'
          : 'border-border bg-muted/50'
      )}
    >
      {/* The selection lens - the ONLY solid-black element of the whole
          control, riding on a quiet glass track. While held it swells in
          the hand and stretches along the drag axis; everything springs
          back smoothly on release. x/width are driven through animation
          controls, which (unlike the animate prop) always win from the
          drag gesture that owns the x axis. */}
      <motion.div
        ref={indicatorRef}
        aria-hidden="true"
        drag="x"
        dragListener={false}
        dragMomentum={false}
        dragElastic={0.06}
        dragConstraints={containerRef}
        dragControls={dragControls}
        animate={controls}
        onDragStart={handleDragStart}
        onDrag={handleDrag}
        onDragEnd={handleDragEnd}
        style={{ scaleX: stretchX, scaleY: stretchY }}
        className="pointer-events-none absolute inset-y-0.5 left-0 z-0"
      >
        <div
          className="absolute inset-0 rounded-full bg-[#0d0d0d] shadow-[0_3px_10px_rgb(0_0_0/0.4),inset_0_1px_0_rgb(255_255_255/0.18)]"
        />
      </motion.div>

      {VIEW_ITEMS.map(({ id, label, icon: Icon }, i) => {
        const lensed = id === lensSeg
        return (
          <button
            key={id}
            ref={(el) => {
              segRefs.current[i] = el
            }}
            type="button"
            data-view={id}
            onClick={() => {
              // Apple behavior: a tap slides the lens to the tapped
              // segment immediately - no waiting for the view commit
              // (which arrives behind the cloud wall).
              setLensSeg(id)
              const m = metrics[i]
              if (m) controls.start({ x: m.x, width: m.w, transition: VIEW_SPRING })
              onViewChange?.(id)
            }}
            aria-current={view === id ? 'page' : undefined}
            title={label}
            className={cn(
              'relative z-10 flex h-7 cursor-pointer items-center gap-1.5 rounded-full px-1.5 text-[13px] font-normal transition-colors duration-100 focus-visible:outline-none focus-visible:ring-2 sm:px-3',
              lensed
                ? 'text-white'
                : overSky
                  ? 'text-white/60 hover:text-white/95 focus-visible:ring-white/40'
                  : 'text-muted-foreground hover:text-foreground focus-visible:ring-ring'
            )}
          >
            <Icon className="relative z-10 size-3.5" />
            <span className="relative z-10 hidden sm:inline">{label}</span>
          </button>
        )
      })}
    </div>
  )
}

export function Header({ projects, loadingProjects, onOpenProject, onNewProject, onDeleteProject, deletingProjectId, progress, view = 'home', onViewChange, overSky = false }: HeaderProps) {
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
    <header className="sticky top-3 z-40 px-2.5 sm:px-4">
      <GlassSurface
        radius={999}
        bevelDepth={12}
        scale={30}
        aberration={2}
        frost={0.35}
        tint={overSky ? 0.14 : 0.1}
        className="relative mx-auto grid h-14 w-full max-w-6xl grid-cols-[auto_1fr_auto] items-center gap-1 rounded-full py-1 pl-3.5 pr-1.5 sm:gap-2 sm:pl-6 sm:pr-2.5"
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
            'font-identity shrink-0 cursor-pointer pr-0.5 text-xl leading-[1.5] tracking-normal transition-opacity hover:opacity-70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background sm:text-3xl ' +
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
        <nav aria-label="Workspace actions" className="flex items-center gap-1 sm:gap-1.5">
          <a
            href="/pricing"
            className={
              'gap-1.5 rounded-full px-2 py-2 text-sm transition-colors sm:px-3 ' +
              (overSky
                ? 'text-white/85 hover:bg-white/10 hover:text-white'
                : 'text-muted-foreground hover:bg-muted/60 hover:text-foreground')
            }
            title="Plans and pricing"
          >
            Pricing
          </a>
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
                      disabled={deletingProjectId === p.id}
                      onKeyDown={(e) => {
                        // Keyboard path to the delete affordance: Radix
                        // menus swallow Tab, so a highlighted row accepts
                        // the Delete key directly.
                        if (
                          onDeleteProject &&
                          deletingProjectId !== p.id &&
                          e.key === 'Delete' &&
                          !e.shiftKey &&
                          !e.ctrlKey &&
                          !e.metaKey &&
                          !e.altKey
                        ) {
                          e.preventDefault()
                          onDeleteProject(p.id)
                        }
                      }}
                      className="group/item cursor-pointer gap-2.5 py-2.5"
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
                      {onDeleteProject &&
                        (deletingProjectId === p.id ? (
                          <span
                            className="flex size-7 shrink-0 items-center justify-center text-muted-foreground"
                            aria-label="Deleting project"
                          >
                            <Loader2 className="size-3.5 animate-spin" />
                          </span>
                        ) : (
                          /* Per-row delete affordance. stopPropagation on
                             every pointer/key phase so Radix's item never
                             selects (the row's click opens the project);
                             the button itself stays a plain, keyboard-
                             activatable <button> with its own aria-label. */
                          <button
                            type="button"
                            aria-label="Delete project"
                            title="Delete project"
                            onPointerDown={(e) => e.stopPropagation()}
                            onPointerUp={(e) => e.stopPropagation()}
                            onMouseDown={(e) => e.stopPropagation()}
                            onKeyDown={(e) => e.stopPropagation()}
                            onKeyUp={(e) => e.stopPropagation()}
                            onClick={(e) => {
                              e.stopPropagation()
                              e.preventDefault()
                              onDeleteProject(p.id)
                            }}
                            className="flex size-7 shrink-0 cursor-pointer items-center justify-center rounded-md text-muted-foreground/60 opacity-0 transition-opacity hover:bg-muted hover:text-red-600 focus-visible:opacity-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring group-hover/item:opacity-100 group-focus-within/item:opacity-100 group-data-[highlighted]/item:opacity-100"
                          >
                            <Trash2 className="size-3.5" />
                          </button>
                        ))}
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
            className="gap-1.5 rounded-full px-2.5 shadow-[0_6px_18px_rgb(0_0_0/0.18)] sm:px-3"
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
