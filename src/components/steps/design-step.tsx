'use client'

import { useState, type ReactNode } from 'react'
import ReactMarkdown from 'react-markdown'
import { toast } from 'sonner'
import {
  Check,
  ChevronDown,
  Copy,
  Download,
  Eraser,
  FileText,
  GitCompareArrows,
  History,
  LayoutTemplate,
  Loader2,
  RefreshCw,
  RotateCcw,
  Save,
  Share2,
  SlidersHorizontal,
  Sparkles,
  Undo2,
  Wand2,
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { Badge } from '@/components/ui/badge'
import { Slider } from '@/components/ui/slider'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from '@/components/ui/alert-dialog'
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from '@/components/ui/collapsible'
import { FALLBACK_HEX, isHex } from '@/components/preview/live-preview'
import { SitePreview } from '@/components/preview/site-preview'
import { TemplateSuggestions } from '@/components/templates/template-suggestions'
import { themeTokens } from '@/lib/preview-themes'
import { STYLE_FEATURES, isFeatureOn, toggleStyleFeature, activeFeaturePreset, type StyleFeature, type StylePresetValue } from '@/lib/style-themes'
import { Switch } from '@/components/ui/switch'
import { DesignGenerating, type LiveProgress } from '@/components/wizard/design-generating'
import { InlineProgress } from '@/components/wizard/inline-progress'
import { DESIGN_MESSAGES, REFINE_MESSAGES } from '@/components/wizard/progress-messages'
import { api, copyToClipboard, downloadText, request } from '@/lib/client/api'
import {
  FONT_OPTIONS,
  type ColorRole,
  type ColorToken,
  type DesignTokens,
  type DesignVersionSummary,
  type ProjectDetail,
  type RefineMode,
  type RefineResult,
  type ThemeVariant,
} from '@/lib/types'

interface DesignStepProps {
  project: ProjectDetail
  saving: boolean
  generating: boolean
  /** True while an unslop / pro-ui refine pass runs. */
  refining: boolean
  /** Live pipeline steps while the design generates. */
  designLive: LiveProgress | null
  /** Live pipeline steps while AI theme suggestions generate. */
  themesLive: LiveProgress | null
  onSaveTokens: (tokens: DesignTokens) => Promise<void>
  onSaveMarkdown: (markdown: string) => Promise<void>
  onRegenerate: () => Promise<void>
  onGenerateThemes: () => Promise<ThemeVariant[]>
  /** Run a refine pass; resolves with the changelog (null on failure). */
  onRefine: (mode: RefineMode) => Promise<RefineResult | null>
}

const COLOR_ROLES = Object.keys(FALLBACK_HEX) as ColorRole[]

const ROLE_LABELS: Record<ColorRole, string> = {
  primary: 'Primary',
  primaryForeground: 'On primary',
  secondary: 'Secondary',
  accent: 'Accent',
  background: 'Background',
  foreground: 'Text',
  muted: 'Muted surface',
  mutedForeground: 'Muted text',
  border: 'Border',
  success: 'Success',
  warning: 'Warning',
  danger: 'Danger',
}

const SHADOW_PRESETS: Record<string, string> = {
  none: 'none',
  subtle: '0 1px 2px 0 rgb(0 0 0 / 0.05)',
  medium: '0 4px 6px -1px rgb(0 0 0 / 0.1), 0 2px 4px -2px rgb(0 0 0 / 0.1)',
  strong: '0 10px 15px -3px rgb(0 0 0 / 0.1), 0 4px 6px -4px rgb(0 0 0 / 0.1)',
}

/** Parse "12px" / "0.75rem" etc. into px for the slider. */
function parsePx(value: string | undefined, fallback: number): number {
  const m = /(-?\d+(?:\.\d+)?)\s*(px|rem)?/.exec(value ?? '')
  if (!m) return fallback
  const n = parseFloat(m[1])
  if (Number.isNaN(n)) return fallback
  return m[2] === 'rem' ? Math.round(n * 16) : Math.round(n)
}

/** Rough luminance check used to pick the redesigned preview's initial tone. */
function isDarkHex(hex: string): boolean {
  const m = /^#([0-9A-Fa-f]{6})$/.exec(hex)
  if (!m) return false
  const n = parseInt(m[1], 16)
  const r = (n >> 16) & 255
  const g = (n >> 8) & 255
  const b = n & 255
  return (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255 < 0.4
}

const roleLabel = (role: ColorRole): string =>
  ROLE_LABELS[role] ?? role.replace(/([A-Z])/g, ' $1').replace(/^./, (ch) => ch.toUpperCase())

function errMsg(err: unknown): string {
  return err instanceof Error ? err.message : 'Something went wrong'
}

/** "2h ago"-style relative timestamp for version rows. */
function relativeDate(iso: string): string {
  const then = new Date(iso).getTime()
  if (Number.isNaN(then)) return ''
  const mins = Math.round((Date.now() - then) / 60000)
  if (mins < 1) return 'just now'
  if (mins < 60) return `${mins}m ago`
  const hours = Math.round(mins / 60)
  if (hours < 24) return `${hours}h ago`
  const days = Math.round(hours / 24)
  if (days < 7) return `${days}d ago`
  return new Date(iso).toLocaleDateString()
}

/**
 * Fetch one version's full payload (tokens + markdown) for compare mode.
 * The history list endpoint is payload-free, so compare reads the single
 * version resource directly and tolerates both envelope shapes.
 */
async function fetchVersionDetail(
  projectId: string,
  versionId: string,
): Promise<{ tokens: DesignTokens; markdown: string }> {
  const data = await request<{
    version?: { tokens?: DesignTokens; markdown?: string }
    tokens?: DesignTokens
    markdown?: string
  }>(
    `/api/projects/${encodeURIComponent(projectId)}/design/versions/${encodeURIComponent(versionId)}`,
  )
  const tokens = data?.version?.tokens ?? data?.tokens
  if (!tokens?.colors) throw new Error('Version payload is missing design tokens')
  return { tokens, markdown: data?.version?.markdown ?? data?.markdown ?? '' }
}

/** One collapsible inspector section (Astryx card chrome, quiet trigger). */
function InspectorSection({
  title,
  icon,
  hint,
  defaultOpen = false,
  onOpenChange,
  children,
}: {
  title: string
  icon: ReactNode
  hint?: string
  defaultOpen?: boolean
  onOpenChange?: (open: boolean) => void
  children: ReactNode
}) {
  const [open, setOpen] = useState(defaultOpen)
  return (
    <Collapsible
      open={open}
      onOpenChange={(next) => {
        setOpen(next)
        onOpenChange?.(next)
      }}
      className="rounded-lg border border-border bg-card shadow-sm"
    >
      <CollapsibleTrigger className="group flex w-full items-center gap-2.5 rounded-lg px-4 py-3 text-left transition-colors hover:bg-muted/50 focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-ring">
        <span className="shrink-0 text-ink-600 dark:text-ink-300">{icon}</span>
        <span className="min-w-0 flex-1">
          <span className="block truncate text-sm font-semibold text-gray-900 dark:text-gray-50">
            {title}
          </span>
          {hint && (
            <span className="block truncate text-[11px] font-normal text-muted-foreground">
              {hint}
            </span>
          )}
        </span>
        <ChevronDown className="size-4 shrink-0 text-muted-foreground transition-transform duration-150 group-data-[state=open]:rotate-180" />
      </CollapsibleTrigger>
      <CollapsibleContent>
        <div className="border-t border-border px-4 py-4">{children}</div>
      </CollapsibleContent>
    </Collapsible>
  )
}

export function DesignStep({
  project,
  saving,
  generating,
  refining,
  designLive,
  themesLive,
  onSaveTokens,
  onSaveMarkdown,
  onRegenerate,
  onGenerateThemes,
  onRefine,
}: DesignStepProps) {
  const serverDesign = project.design

  const [tokens, setTokens] = useState<DesignTokens | null>(serverDesign?.tokens ?? null)
  const [markdown, setMarkdown] = useState(serverDesign?.markdown ?? '')
  const [hexDrafts, setHexDrafts] = useState<Partial<Record<ColorRole, string>>>({})

  // ---------- AI theme directions + light/dark presets (live preview switcher) ----------
  const [themes, setThemes] = useState<ThemeVariant[]>(project.themes ?? [])
  const [themesLoading, setThemesLoading] = useState(false)
  // activeThemeId selects: 'original' | a ThemeVariant id
  const [activeThemeId, setActiveThemeId] = useState<string>('original')
  const [applyingTheme, setApplyingTheme] = useState(false)
  // Style feature toggles (Liquid Glass, Google RGB glow, …) - each one
  // layers an effect onto the current theme without touching colors/type.
  const [savingFeature, setSavingFeature] = useState<StyleFeature['id'] | null>(null)

  // ---------- Share (read-only public link) ----------
  const [sharing, setSharing] = useState(false)
  const [shareUrl, setShareUrl] = useState<string | null>(null)

  // ---------- Version history + undo + compare ----------
  const [versions, setVersions] = useState<DesignVersionSummary[] | null>(null)
  const [versionsLoading, setVersionsLoading] = useState(false)
  const [restoringId, setRestoringId] = useState<string | null>(null)
  const [comparingId, setComparingId] = useState<string | null>(null)
  const [compareMode, setCompareMode] = useState(false)
  const [compareVersion, setCompareVersion] = useState<{ id: string; label: string } | null>(null)
  const [compareTokens, setCompareTokens] = useState<DesignTokens | null>(null)
  const [compareMarkdown, setCompareMarkdown] = useState('')

  // Editors are initialized once at mount; the shell remounts this step
  // (keyed by project id + design nonce) when the design is regenerated,
  // so no setState-in-effect sync is needed. Manual saves already match
  // the local state, and step switches remount the component anyway.

  // ---------- Regeneration in progress ----------
  if (generating) {
    return (
      <div className="rounded-lg border border-border bg-card shadow-sm">
        <DesignGenerating messages={DESIGN_MESSAGES} live={designLive} subtext="Takes 45-90 seconds." />
      </div>
    )
  }

  // ---------- Refine pass in progress ----------
  if (refining) {
    return (
      <div className="rounded-lg border border-border bg-card shadow-sm">
        <DesignGenerating
          messages={REFINE_MESSAGES}
          live={designLive}
          subtext="Mostly instant - the copy voice pass is the only AI step."
        />
      </div>
    )
  }

  if (!tokens || !serverDesign) {
    return (
      <p className="rounded-lg border border-border bg-card p-8 text-center text-sm text-muted-foreground shadow-sm">
        Generate the design in step 4 first.
      </p>
    )
  }

  const roleHex = (role: ColorRole): string => {
    const hex = tokens.colors?.[role]?.hex
    return isHex(hex) ? hex : FALLBACK_HEX[role]
  }

  // ---------- Theme switcher helpers ----------
  const bestThemeId =
    themes.length > 0
      ? themes.reduce((best, t) => (t.score > best.score ? t : best), themes[0]).id
      : null
  const activeTheme =
    activeThemeId === 'original'
      ? null
      : themes.find((t) => t.id === activeThemeId) ?? null
  const baseTokens = activeTheme ? activeTheme.tokens : tokens

  const handleGenerateThemes = () => {
    setThemesLoading(true)
    setActiveThemeId('original')
    onGenerateThemes()
      .then((list) => setThemes(list))
      .catch(() => {
        /* error already surfaced by the shell toast */
      })
      .finally(() => setThemesLoading(false))
  }

  const applyTheme = (theme: ThemeVariant) => {
    setApplyingTheme(true)
    Promise.resolve(onSaveTokens(theme.tokens))
      .then(() => {
        setTokens(theme.tokens)
        setActiveThemeId('original')
        toast.success(`Theme "${theme.name}" applied`)
      })
      .catch(() => {
        /* error already surfaced by the shell toast */
      })
      .finally(() => setApplyingTheme(false))
  }

  /** Derive + persist a light/dark variant of the applied design. */
  const applyPreset = (preset: 'light' | 'dark') => {
    const label = preset === 'light' ? 'Light' : 'Dark'
    const next = themeTokens(tokens, preset, null)
    setApplyingTheme(true)
    Promise.resolve(onSaveTokens(next))
      .then(() => {
        setTokens(next)
        setActiveThemeId('original')
        toast.success(`${label} theme applied`)
      })
      .catch(() => {
        /* error already surfaced by the shell toast */
      })
      .finally(() => setApplyingTheme(false))
  }

  /** Toggle a style feature (Liquid Glass, RGB glow, …): persists the flags. */
  const toggleFeature = (feature: StyleFeature, on: boolean, preset: StylePresetValue = 'plastic') => {
    if (!tokens) return
    const label = feature.name
    const next: DesignTokens = {
      ...tokens,
      style: toggleStyleFeature(tokens.style, feature.id, on, preset),
    }
    setSavingFeature(feature.id)
    Promise.resolve(onSaveTokens(next))
      .then(() => {
        setTokens(next)
        toast.success(`${label} ${on ? 'enabled' : 'disabled'}`, {
          description: on && feature.id === 'layoutRedesign' ? 'Pick an arrangement below.' : undefined,
        })
      })
      .catch(() => {
        /* error already surfaced by the shell toast */
      })
      .finally(() => setSavingFeature(null))
  }

  /** Switch the preset of a value-based feature (pill buttons, cursor pack) while it stays on. */
  const changeFeaturePreset = (feature: StyleFeature, preset: StylePresetValue) => {
    if (!tokens) return
    const next: DesignTokens = {
      ...tokens,
      style: toggleStyleFeature(tokens.style, feature.id, true, preset),
    }
    const presetLabel = feature.presets?.find((p) => p.value === preset)?.label ?? preset
    setSavingFeature(feature.id)
    Promise.resolve(onSaveTokens(next))
      .then(() => {
        setTokens(next)
        toast.success(`${feature.name}: ${presetLabel}`)
      })
      .catch(() => {
        /* error already surfaced by the shell toast */
      })
      .finally(() => setSavingFeature(null))
  }

  const previewPill = (active: boolean) =>
    `inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-medium transition-colors disabled:opacity-60 ${
      active
        ? 'border-ink-300 bg-ink-50 text-ink-800 dark:border-ink-500/40 dark:bg-ink-500/10 dark:text-ink-300'
        : 'border-border bg-transparent text-muted-foreground hover:bg-muted/60'
    }`

  const patchColor = (role: ColorRole, hex: string) => {
    setTokens((t) => {
      if (!t) return t
      const existing: ColorToken = t.colors?.[role] ?? { name: roleLabel(role), usage: '' }
      return { ...t, colors: { ...t.colors, [role]: { ...existing, hex } } }
    })
  }

  const patchRadius = (key: 'sm' | 'md' | 'lg', px: number) => {
    setTokens((t) => (t ? { ...t, radius: { ...t.radius, [key]: `${px}px` } } : t))
  }

  const applyShadowPreset = (preset: string) => {
    const css = SHADOW_PRESETS[preset]
    if (css === undefined) return
    setTokens((t) => (t ? { ...t, shadows: { sm: css, md: css, lg: css } } : t))
  }

  const currentShadowPreset =
    Object.entries(SHADOW_PRESETS).find(([, css]) => css === tokens.shadows?.sm)?.[0] ?? 'subtle'

  const familyOptions = (family: string): readonly string[] =>
    (FONT_OPTIONS as readonly string[]).includes(family) ? FONT_OPTIONS : [family, ...FONT_OPTIONS]

  const resetLocal = () => {
    setTokens(serverDesign.tokens)
    setMarkdown(serverDesign.markdown)
    setHexDrafts({})
    toast.info('Reverted to the last saved design')
  }

  const handleRefine = (mode: RefineMode) => {
    void onRefine(mode)
  }

  // ---------- Share ----------
  const handleShare = async () => {
    setSharing(true)
    try {
      const { url } = await api.shareProject(project.id)
      setShareUrl(url)
      await copyToClipboard(url)
      toast.success('Read-only link copied', { description: url })
    } catch (err) {
      toast.error('Could not create the share link', { description: errMsg(err) })
    } finally {
      setSharing(false)
    }
  }

  // ---------- Version history ----------
  const loadVersions = () => {
    if (versionsLoading) return
    setVersionsLoading(true)
    api
      .fetchDesignVersions(project.id)
      .then((list) => setVersions(list))
      .catch((err) => {
        setVersions([])
        toast.error('Could not load version history', { description: errMsg(err) })
      })
      .finally(() => setVersionsLoading(false))
  }

  /** Undo: restore a version, then refresh the design the same way a save does. */
  const handleRestore = async (version: DesignVersionSummary) => {
    setRestoringId(version.id)
    try {
      const detail = await api.restoreDesignVersion(project.id, version.id)
      if (detail.design) {
        setTokens(detail.design.tokens)
        setMarkdown(detail.design.markdown)
        setHexDrafts({})
        setActiveThemeId('original')
        // Sync the shell exactly like the save path keeps it fresh.
        void onSaveTokens(detail.design.tokens)
      }
      toast.success(`Restored "${version.label}"`, {
        description: 'The replaced design was kept as a new version.',
      })
      loadVersions()
    } catch (err) {
      toast.error('Could not restore that version', { description: errMsg(err) })
    } finally {
      setRestoringId(null)
    }
  }

  /** Compare: fetch the version's tokens and show two live previews side by side. */
  const handleCompare = async (version: DesignVersionSummary) => {
    setComparingId(version.id)
    try {
      const detail = await fetchVersionDetail(project.id, version.id)
      setCompareVersion({ id: version.id, label: version.label })
      setCompareTokens(detail.tokens)
      setCompareMarkdown(detail.markdown)
      setCompareMode(true)
    } catch (err) {
      toast.error('Could not load that version for compare', { description: errMsg(err) })
    } finally {
      setComparingId(null)
    }
  }

  const exitCompare = () => {
    setCompareMode(false)
    setCompareVersion(null)
    setCompareTokens(null)
    setCompareMarkdown('')
  }

  const previewInitialTone = isHex(baseTokens.colors?.background?.hex) && isDarkHex(baseTokens.colors.background.hex) ? 'dark' : 'light'

  return (
    <div className="space-y-4">
      {/* Header: title + read-only share */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          <h2 className="text-lg font-semibold text-gray-900 dark:text-gray-50">Design system</h2>
          <p className="mt-0.5 text-xs text-muted-foreground">
            Live preview first - every control lives in the inspector beside it.
          </p>
        </div>
        <Button
          variant="outline"
          size="sm"
          onClick={() => void handleShare()}
          disabled={sharing}
          className="gap-1.5"
        >
          {sharing ? <Loader2 className="size-3.5 animate-spin" /> : <Share2 className="size-3.5" />}
          Share
        </Button>
      </div>
      {shareUrl && (
        <p className="truncate text-xs text-muted-foreground">
          Read-only link:{' '}
          <a
            href={shareUrl}
            target="_blank"
            rel="noreferrer"
            className="break-all font-mono text-ink-600 underline decoration-dotted underline-offset-2 hover:text-ink-800 dark:text-ink-300 dark:hover:text-ink-200"
          >
            {shareUrl}
          </a>
        </p>
      )}

      {/* Preview-first workspace: hero preview + inspector column */}
      <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_380px] xl:items-start">
        {/* LEFT - the live preview (or compare split) is the hero */}
        <div className="min-w-0 space-y-3">
          {compareMode && compareVersion && compareTokens ? (
            <>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-xs text-muted-foreground">
                  Comparing the current design against{' '}
                  <span className="font-semibold text-gray-800 dark:text-gray-200">
                    &ldquo;{compareVersion.label}&rdquo;
                  </span>
                  .
                </p>
                <Button variant="ghost" size="sm" onClick={exitCompare} className="gap-1.5 text-xs">
                  Exit compare
                </Button>
              </div>
              <div className="grid gap-3 lg:grid-cols-2">
                <SitePreview
                  tokens={tokens}
                  markdown={markdown}
                  title="Current"
                  initialTone={previewInitialTone}
                />
                <SitePreview
                  tokens={compareTokens}
                  markdown={compareMarkdown}
                  title={compareVersion.label}
                  initialTone={
                    isHex(compareTokens.colors?.background?.hex) && isDarkHex(compareTokens.colors.background.hex)
                      ? 'dark'
                      : 'light'
                  }
                />
              </div>
            </>
          ) : (
            <SitePreview
              tokens={baseTokens}
              markdown={markdown}
              title="Live preview"
              initialTone={previewInitialTone}
            />
          )}
        </div>

        {/* RIGHT - single inspector column with stacked collapsible sections */}
        <aside className="min-w-0 space-y-2 xl:sticky xl:top-24 xl:max-h-[calc(100vh-7.5rem)] xl:overflow-y-auto xl:pr-1 df-scroll">
          {/* Theme directions */}
          <InspectorSection
            title="Theme directions"
            icon={<Sparkles className="size-4" />}
            hint={themes.length > 0 ? `${themes.length} AI directions ready` : 'AI-suggested variants'}
            defaultOpen
          >
            <div className="flex flex-wrap items-start justify-between gap-2">
              <AlertDialog>
                <AlertDialogTrigger asChild>
                  <Button variant="outline" size="sm" disabled={themesLoading || saving || generating}>
                    {themesLoading ? (
                      <Loader2 className="size-3.5 animate-spin" />
                    ) : (
                      <Sparkles className="size-3.5" />
                    )}
                    {themes.length === 0 ? 'Suggest themes' : 'Regenerate themes'}
                  </Button>
                </AlertDialogTrigger>
                <AlertDialogContent>
                  <AlertDialogHeader>
                    <AlertDialogTitle>
                      {themes.length === 0 ? 'Generate theme directions?' : 'Regenerate theme directions?'}
                    </AlertDialogTitle>
                    <AlertDialogDescription>
                      Nothing changes until you apply one.
                      {themes.length > 0 && ' Previous suggestions will be replaced.'}
                    </AlertDialogDescription>
                  </AlertDialogHeader>
                  <AlertDialogFooter>
                    <AlertDialogCancel>Cancel</AlertDialogCancel>
                    <AlertDialogAction className="" onClick={handleGenerateThemes}>
                      Generate
                    </AlertDialogAction>
                  </AlertDialogFooter>
                </AlertDialogContent>
              </AlertDialog>
              {themesLoading && (
                <InlineProgress
                  live={themesLive}
                  fallback="Proposing 3 research-grounded directions…"
                  label="AI theme suggestions progress"
                />
              )}
            </div>

            {themesLoading ? (
              <div className="mt-3 flex flex-wrap items-center gap-3">
                {[0, 1, 2].map((i) => (
                  <span
                    key={i}
                    className="h-7 animate-pulse rounded-full bg-muted"
                    style={{ width: `${96 + i * 26}px` }}
                  />
                ))}
              </div>
            ) : (
              <div className="mt-3 flex flex-wrap gap-2">
                <button
                  type="button"
                  className={previewPill(activeThemeId === 'original')}
                  onClick={() => setActiveThemeId('original')}
                  aria-pressed={activeThemeId === 'original'}
                >
                  Applied design
                </button>
                {themes.map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    className={previewPill(activeThemeId === t.id)}
                    onClick={() => setActiveThemeId(t.id)}
                    aria-pressed={activeThemeId === t.id}
                  >
                    {t.id === bestThemeId && <Sparkles className="size-3 text-ink-500" />}
                    {t.name}
                    <span className="rounded-full bg-muted px-1.5 py-0.5 font-mono text-[10px] text-muted-foreground">
                      {t.score}
                    </span>
                  </button>
                ))}
              </div>
            )}

            {/* Persist a derived light/dark variant without leaving the inspector */}
            <div className="mt-3 flex flex-wrap items-center gap-2">
              <span className="text-xs text-muted-foreground">Persist a derived variant:</span>
              <Button
                variant="outline"
                size="sm"
                className="gap-1.5"
                disabled={applyingTheme || saving || generating || themesLoading}
                onClick={() => applyPreset('light')}
              >
                {applyingTheme ? <Loader2 className="size-3.5 animate-spin" /> : <Check className="size-3.5" />}
                Apply light
              </Button>
              <Button
                variant="outline"
                size="sm"
                className="gap-1.5"
                disabled={applyingTheme || saving || generating || themesLoading}
                onClick={() => applyPreset('dark')}
              >
                {applyingTheme ? <Loader2 className="size-3.5 animate-spin" /> : <Check className="size-3.5" />}
                Apply dark
              </Button>
            </div>

            {activeTheme && (
              <div className="mt-3 rounded-md border border-ink-200 bg-ink-50/60 p-3 dark:border-ink-500/30 dark:bg-ink-500/5">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      <span className="text-sm font-semibold text-ink-800 dark:text-ink-300">
                        {activeTheme.name}
                      </span>
                      {activeTheme.id === bestThemeId && (
                        <Badge className="border-ink-200 bg-ink-100 text-ink-800 dark:border-ink-500/40 dark:bg-ink-500/15 dark:text-ink-300">
                          <Sparkles className="size-3" />
                          Best match
                        </Badge>
                      )}
                      <span className="font-mono text-xs text-muted-foreground">{activeTheme.score}/100</span>
                    </div>
                    <p className="mt-1 text-xs leading-relaxed text-muted-foreground">{activeTheme.reason}</p>
                  </div>
                  <div className="flex shrink-0 items-center gap-2">
                    <Button
                      size="sm"
                      onClick={() => applyTheme(activeTheme)}
                      disabled={applyingTheme || saving}
                      className=""
                    >
                      {applyingTheme ? <Loader2 className="size-3.5 animate-spin" /> : <Check className="size-3.5" />}
                      Apply to design
                    </Button>
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() => setActiveThemeId('original')}
                      disabled={applyingTheme}
                    >
                      Back to applied
                    </Button>
                  </div>
                </div>
              </div>
            )}

            {/* Style features - toggleable effect layers on top of any theme */}
            <div className="mt-3 border-t border-border pt-3">
              <p className="mb-2 text-xs font-semibold text-gray-900 dark:text-gray-50">Style features</p>
              <div className="grid gap-2">
                {STYLE_FEATURES.map((feature) => {
                  const on = isFeatureOn(tokens?.style, feature.id)
                  const busy = savingFeature === feature.id
                  return (
                    <div
                      key={feature.id}
                      className={`flex items-start justify-between gap-3 rounded-lg border p-3 transition-colors ${
                        on
                          ? 'border-ink-200 bg-ink-50/60 dark:border-ink-500/30 dark:bg-ink-500/5'
                          : 'border-border bg-card'
                      }`}
                      title={feature.description}
                    >
                      <div className="min-w-0">
                        <p className="text-sm font-medium text-gray-800 dark:text-gray-200">{feature.name}</p>
                        {feature.hasPreset && on && (
                          <div className="mt-2 flex items-center gap-1.5" onClick={(e) => e.stopPropagation()}>
                            {feature.presets?.map((preset) => (
                              <button
                                key={preset.value}
                                type="button"
                                disabled={busy || saving}
                                onClick={() => changeFeaturePreset(feature, preset.value)}
                                aria-pressed={activeFeaturePreset(tokens?.style, feature.id) === preset.value}
                                className={`rounded-full border px-2.5 py-1 text-[11px] font-medium transition-colors disabled:opacity-60 ${
                                  activeFeaturePreset(tokens?.style, feature.id) === preset.value
                                    ? 'border-ink-300 bg-ink-100 text-ink-800 dark:border-ink-500/40 dark:bg-ink-500/15 dark:text-ink-300'
                                    : 'border-border bg-transparent text-muted-foreground hover:bg-muted/60'
                                }`}
                              >
                                {preset.label}
                              </button>
                            ))}
                          </div>
                        )}
                      </div>
                      <Switch
                        checked={on}
                        disabled={busy || saving}
                        onCheckedChange={(value) => void toggleFeature(feature, value, feature.presets?.[0]?.value ?? 'plastic')}
                        aria-label={`${feature.name} feature`}
                      />
                    </div>
                  )
                })}
              </div>
            </div>
          </InspectorSection>

          {/* Refine passes */}
          <InspectorSection
            title="Refine passes"
            icon={<Wand2 className="size-4" />}
            hint="One-click design reviews over the whole system"
            defaultOpen
          >
            <p className="text-xs leading-relaxed text-muted-foreground">
              What changed and why, saved into DESIGN.md.
            </p>
            <div className="mt-3 flex flex-wrap gap-2">
              <Button
                variant="outline"
                size="sm"
                disabled={saving || generating || themesLoading}
                onClick={() => handleRefine('unslop')}
              >
                <Eraser className="size-3.5" />
                Unslop pass
              </Button>
              <Button
                variant="outline"
                size="sm"
                disabled={saving || generating || themesLoading}
                onClick={() => handleRefine('pro_ui')}
              >
                <Wand2 className="size-3.5" />
                Pro UI pass
              </Button>
            </div>
          </InspectorSection>

          {/* Version history + undo + compare */}
          <InspectorSection
            title="Version history"
            icon={<History className="size-4" />}
            hint="Undo a pass or compare side by side"
            onOpenChange={(open) => {
              if (open && versions === null) loadVersions()
            }}
          >
            {versionsLoading ? (
              <p className="flex items-center gap-2 text-xs text-muted-foreground">
                <Loader2 className="size-3.5 animate-spin" />
                Loading history…
              </p>
            ) : !versions || versions.length === 0 ? (
              <p className="text-xs leading-relaxed text-muted-foreground">
                No saved versions yet. Refine passes and restores snapshot the design here automatically.
              </p>
            ) : (
              <ul className="max-h-72 space-y-2 overflow-y-auto df-scroll pr-1">
                {versions.map((version) => (
                  <li
                    key={version.id}
                    className={`rounded-lg border p-3 ${
                      compareMode && compareVersion?.id === version.id
                        ? 'border-ink-300 bg-ink-50/60 dark:border-ink-500/40 dark:bg-ink-500/10'
                        : 'border-border'
                    }`}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="min-w-0">
                        <p className="truncate text-sm font-medium text-gray-800 dark:text-gray-200">
                          {version.label}
                        </p>
                        <p className="text-[11px] text-muted-foreground">
                          {relativeDate(version.createdAt)}
                          {version.changes?.length
                            ? ` · ${version.changes.length} change${version.changes.length === 1 ? '' : 's'}`
                            : ''}
                        </p>
                      </div>
                      <div className="flex shrink-0 items-center gap-1.5">
                        <Button
                          variant="ghost"
                          size="sm"
                          className="gap-1 text-xs"
                          disabled={restoringId !== null || comparingId !== null || saving || generating}
                          onClick={() => void handleRestore(version)}
                        >
                          {restoringId === version.id ? (
                            <Loader2 className="size-3.5 animate-spin" />
                          ) : (
                            <Undo2 className="size-3.5" />
                          )}
                          Undo
                        </Button>
                        <Button
                          variant="outline"
                          size="sm"
                          className="gap-1 text-xs"
                          disabled={restoringId !== null || comparingId !== null || saving || generating}
                          onClick={() => void handleCompare(version)}
                        >
                          {comparingId === version.id ? (
                            <Loader2 className="size-3.5 animate-spin" />
                          ) : (
                            <GitCompareArrows className="size-3.5" />
                          )}
                          Compare
                        </Button>
                      </div>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </InspectorSection>

          {/* Template suggestions */}
          <InspectorSection
            title="Start from a template"
            icon={<LayoutTemplate className="size-4" />}
            hint="Proven DESIGN.md systems matched to your logo"
          >
            <TemplateSuggestions
              project={project}
              onApplied={(design) => {
                setTokens(design.tokens)
                setMarkdown(design.markdown)
                setHexDrafts({})
                setActiveThemeId('original')
                void onSaveTokens(design.tokens)
              }}
            />
          </InspectorSection>

          {/* Tokens (visual editor) */}
          <InspectorSection
            title="Tokens"
            icon={<SlidersHorizontal className="size-4" />}
            hint="Brand, colors, type, radius, shadows"
          >
            <div className="space-y-5">
              {/* Brand */}
              <section>
                <h3 className="mb-3 text-sm font-semibold text-gray-900 dark:text-gray-50">Brand</h3>
                <div className="space-y-4">
                  <div className="space-y-1.5">
                    <Label htmlFor="brand-name">Brand name</Label>
                    <Input
                      id="brand-name"
                      value={tokens.brand?.name ?? ''}
                      onChange={(e) =>
                        setTokens((t) =>
                          t
                            ? {
                                ...t,
                                brand: { ...t.brand, name: e.target.value, personality: t.brand?.personality ?? [] },
                              }
                            : t
                        )
                      }
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="brand-voice">Brand voice</Label>
                    <Textarea
                      id="brand-voice"
                      value={tokens.brand?.voice ?? ''}
                      onChange={(e) =>
                        setTokens((t) =>
                          t
                            ? {
                                ...t,
                                brand: { ...t.brand, voice: e.target.value, personality: t.brand?.personality ?? [] },
                              }
                            : t
                        )
                      }
                      rows={2}
                    />
                  </div>
                  {(tokens.brand?.personality ?? []).length > 0 && (
                    <div>
                      <Label className="mb-1.5 block text-xs text-muted-foreground">
                        Personality (read-only)
                      </Label>
                      <div className="flex flex-wrap gap-1.5">
                        {tokens.brand.personality.map((trait) => (
                          <Badge
                            key={trait}
                            variant="outline"
                            className="border-ink-200 bg-ink-50 text-ink-700 dark:border-ink-500/30 dark:bg-ink-500/10 dark:text-ink-300"
                          >
                            {trait}
                          </Badge>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              </section>

              {/* Colors */}
              <section>
                <h3 className="mb-2 text-sm font-semibold text-gray-900 dark:text-gray-50">Colors</h3>
                <div className="divide-y divide-gray-100 dark:divide-gray-800">
                  {COLOR_ROLES.map((role) => {
                    const draft = hexDrafts[role] ?? tokens.colors?.[role]?.hex ?? ''
                    return (
                      <div key={role} className="flex items-center gap-3 py-2.5">
                        <div className="min-w-0 flex-1">
                          <Label className="text-xs font-medium">{roleLabel(role)}</Label>
                          <p className="truncate text-xs text-muted-foreground">
                            {tokens.colors?.[role]?.usage ?? '-'}
                          </p>
                        </div>
                        <input
                          type="color"
                          value={roleHex(role)}
                          aria-label={`${roleLabel(role)} color picker`}
                          onChange={(e) => patchColor(role, e.target.value)}
                          className="size-8 shrink-0 cursor-pointer rounded-md border border-input bg-transparent p-0.5"
                        />
                        <Input
                          value={draft}
                          aria-label={`${roleLabel(role)} hex value`}
                          onChange={(e) => {
                            const v = e.target.value
                            setHexDrafts((d) => ({ ...d, [role]: v }))
                            if (isHex(v)) patchColor(role, v)
                          }}
                          onBlur={() =>
                            setHexDrafts((d) => {
                              const next = { ...d }
                              delete next[role]
                              return next
                            })
                          }
                          className="w-24 shrink-0 font-mono text-xs"
                          maxLength={7}
                          placeholder="#000000"
                        />
                      </div>
                    )
                  })}
                </div>
              </section>

              {/* Typography */}
              <section>
                <h3 className="mb-3 text-sm font-semibold text-gray-900 dark:text-gray-50">Typography</h3>
                <div className="grid gap-4">
                  <div className="space-y-1.5">
                    <Label htmlFor="font-heading">Heading family</Label>
                    <Select
                      value={tokens.typography?.heading?.family ?? 'Inter'}
                      onValueChange={(v) =>
                        setTokens((t) =>
                          t
                            ? {
                                ...t,
                                typography: {
                                  ...t.typography,
                                  heading: {
                                    family: v,
                                    weights: t.typography?.heading?.weights ?? [700, 800],
                                    letterSpacing: t.typography?.heading?.letterSpacing ?? '-0.02em',
                                  },
                                },
                              }
                            : t
                        )
                      }
                    >
                      <SelectTrigger id="font-heading" className="w-full">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent className="max-h-72 df-scroll">
                        {familyOptions(tokens.typography?.heading?.family ?? 'Inter').map((f) => (
                          <SelectItem key={f} value={f}>
                            {f}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="font-body">Body family</Label>
                    <Select
                      value={tokens.typography?.body?.family ?? 'Inter'}
                      onValueChange={(v) =>
                        setTokens((t) =>
                          t
                            ? {
                                ...t,
                                typography: {
                                  ...t.typography,
                                  body: {
                                    family: v,
                                    weights: t.typography?.body?.weights ?? [400, 500, 600],
                                    lineHeight: t.typography?.body?.lineHeight ?? '1.6',
                                  },
                                },
                              }
                            : t
                        )
                      }
                    >
                      <SelectTrigger id="font-body" className="w-full">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent className="max-h-72 df-scroll">
                        {familyOptions(tokens.typography?.body?.family ?? 'Inter').map((f) => (
                          <SelectItem key={f} value={f}>
                            {f}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                </div>
              </section>

              {/* Radius */}
              <section>
                <h3 className="mb-3 text-sm font-semibold text-gray-900 dark:text-gray-50">Corner radius</h3>
                <div className="space-y-4">
                  {(['sm', 'md', 'lg'] as const).map((key) => {
                    const px = parsePx(tokens.radius?.[key], key === 'sm' ? 6 : key === 'md' ? 10 : 16)
                    return (
                      <div key={key} className="space-y-2">
                        <div className="flex items-center justify-between">
                          <Label className="text-xs uppercase tracking-wide text-muted-foreground">
                            Radius {key}
                          </Label>
                          <span className="font-mono text-xs text-gray-500">{px}px</span>
                        </div>
                        <Slider
                          min={0}
                          max={24}
                          step={1}
                          value={[px]}
                          onValueChange={(v) => patchRadius(key, v[0] ?? px)}
                          aria-label={`Corner radius ${key}`}
                        />
                      </div>
                    )
                  })}
                </div>
              </section>

              {/* Shadows */}
              <section>
                <h3 className="mb-3 text-sm font-semibold text-gray-900 dark:text-gray-50">Shadows</h3>
                <div className="space-y-1.5">
                  <Label htmlFor="shadow-preset">Shadow preset</Label>
                  <Select value={currentShadowPreset} onValueChange={applyShadowPreset}>
                    <SelectTrigger id="shadow-preset" className="w-full">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {Object.keys(SHADOW_PRESETS).map((preset) => (
                        <SelectItem key={preset} value={preset}>
                          <span className="capitalize">{preset}</span>
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              </section>

              {/* Trust patterns */}
              <section>
                <h3 className="mb-3 text-sm font-semibold text-gray-900 dark:text-gray-50">Trust patterns</h3>
                <div className="space-y-1.5">
                  <Label htmlFor="trust-patterns">One per line</Label>
                  <Textarea
                    id="trust-patterns"
                    value={(tokens.trustPatterns ?? []).join('\n')}
                    onChange={(e) =>
                      setTokens((t) => (t ? { ...t, trustPatterns: e.target.value.split('\n') } : t))
                    }
                    rows={4}
                    className="min-h-20"
                  />
                </div>
              </section>
            </div>

            {/* Editor actions */}
            <div className="mt-5 flex flex-wrap items-center gap-2">
              <Button
                onClick={() => void onSaveTokens(tokens)}
                disabled={saving || generating}
                size="sm"
                className=""
              >
                {saving ? <Loader2 className="size-3.5 animate-spin" /> : <Save className="size-3.5" />}
                Save changes
              </Button>
              <Button variant="outline" size="sm" onClick={resetLocal} disabled={saving || generating}>
                <RotateCcw className="size-3.5" />
                Reset
              </Button>
              <AlertDialog>
                <AlertDialogTrigger asChild>
                  <Button variant="outline" size="sm" disabled={saving || generating}>
                    <RefreshCw className="size-3.5" />
                    Regenerate
                  </Button>
                </AlertDialogTrigger>
                <AlertDialogContent>
                  <AlertDialogHeader>
                    <AlertDialogTitle>Regenerate the design system?</AlertDialogTitle>
                    <AlertDialogDescription>
                      Unsaved manual edits will be lost.
                    </AlertDialogDescription>
                  </AlertDialogHeader>
                  <AlertDialogFooter>
                    <AlertDialogCancel>Cancel</AlertDialogCancel>
                    <AlertDialogAction
                      className=""
                      onClick={() => void onRegenerate()}
                    >
                      Regenerate
                    </AlertDialogAction>
                  </AlertDialogFooter>
                </AlertDialogContent>
              </AlertDialog>
            </div>
          </InspectorSection>

          {/* DESIGN.md */}
          <InspectorSection
            title="DESIGN.md"
            icon={<FileText className="size-4" />}
            hint="Read, edit, copy or download the spec"
          >
            <div className="mb-3 flex justify-end gap-2">
              <Button
                variant="outline"
                size="sm"
                onClick={() => downloadText('DESIGN.md', markdown, 'text/markdown')}
              >
                <Download className="size-3.5" />
                Download
              </Button>
              <Button
                variant="outline"
                size="sm"
                onClick={() =>
                  void copyToClipboard(markdown)
                    .then(() => toast.success('DESIGN.md copied to clipboard'))
                    .catch(() => toast.error('Could not copy to clipboard'))
                }
              >
                <Copy className="size-3.5" />
                Copy
              </Button>
            </div>
            <Tabs defaultValue="rendered">
              <TabsList>
                <TabsTrigger value="rendered">Rendered</TabsTrigger>
                <TabsTrigger value="source">Source</TabsTrigger>
              </TabsList>
              <TabsContent value="rendered" className="mt-3">
                <div className="df-md max-h-[420px] overflow-y-auto df-scroll rounded-lg border border-border bg-card p-5">
                  <ReactMarkdown>{markdown}</ReactMarkdown>
                </div>
              </TabsContent>
              <TabsContent value="source" className="mt-3 space-y-3">
                <Textarea
                  value={markdown}
                  onChange={(e) => setMarkdown(e.target.value)}
                  aria-label="DESIGN.md markdown source"
                  className="df-scroll min-h-[360px] font-mono text-xs leading-relaxed"
                />
                <div className="flex justify-end">
                  <Button
                    onClick={() => void onSaveMarkdown(markdown)}
                    disabled={saving || generating || markdown === serverDesign.markdown}
                    size="sm"
                    className=""
                  >
                    {saving ? <Loader2 className="size-3.5 animate-spin" /> : <Save className="size-3.5" />}
                    Save markdown
                  </Button>
                </div>
              </TabsContent>
            </Tabs>
          </InspectorSection>
        </aside>
      </div>
    </div>
  )
}
