'use client'

// ============================================================
// SitePreview - redesigned live preview replicating the
// getdesign.md preview experience.
//
// A mock branded website rendered purely from DesignTokens with
// inline styles (the site obeys the BRAND tokens, never the app
// theme), wrapped in an app-chrome toolbar that is always dark ink
// with Live Preview / DESIGN.md and Light / Dark segmented toggles.
//
// - resolveToneTokens(): pure light/dark derivation (luminance +
//   mixHex), primary hue kept constant, per-role contrast rules.
// - Coexists with live-preview.tsx and reuses its exported helpers
//   (FALLBACK_HEX, isHex, withAlpha) plus template-tokens'
//   readableOn / mixHex for contrast work.
// ============================================================

import {
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type MouseEvent as ReactMouseEvent,
  type ReactNode,
  type RefObject,
} from 'react'
import {
  Check,
  ClipboardList,
  FileText,
  Home,
  LayoutDashboard,
  Monitor,
  Moon,
  ShieldCheck,
  Sparkles,
  Sun,
  Tags,
  Zap,
  type LucideIcon,
} from 'lucide-react'
import ReactMarkdown from 'react-markdown'
import type {
  ColorRole,
  ColorToken,
  DesignTokens,
  PreviewCopy,
  PreviewFeatureIcon,
} from '@/lib/types'
import { DEFAULT_PREVIEW_COPY } from '@/lib/types'
import {
  DashboardSurface,
  FALLBACK_HEX,
  FormSurface,
  isHex,
  PricingSurface,
  withAlpha,
  type PageMockTheme,
  type PreviewPageType,
} from '@/components/preview/live-preview'
import { mixHex, readableOn } from '@/lib/template-tokens'
import { cn } from '@/lib/utils'

// ---------- public API ----------

export type SitePreviewMode = 'site' | 'doc'
export type SitePreviewTone = 'light' | 'dark'

export interface SitePreviewProps {
  tokens: DesignTokens
  /** DESIGN.md markdown for the doc mode; when omitted the toggle hides. */
  markdown?: string
  initialMode?: SitePreviewMode
  initialTone?: SitePreviewTone
  /** Mock page to render inside the site viewport; defaults to 'hero'. */
  pageType?: PreviewPageType
  /** Optional change listener; the control works uncontrolled either way. */
  onPageTypeChange?: (pageType: PreviewPageType) => void
  /** Chrome label in the toolbar; defaults to "Preview". */
  title?: string
  className?: string
}

/** Page-type segmented control entries (toolbar). */
const PAGE_TYPE_OPTIONS: Array<{ value: PreviewPageType; label: string; icon: LucideIcon }> = [
  { value: 'hero', label: 'Hero', icon: Home },
  { value: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { value: 'pricing', label: 'Pricing', icon: Tags },
  { value: 'form', label: 'Form', icon: ClipboardList },
]

// ---------- constants ----------

const PANGRAM = 'The quick brown fox jumps over the lazy dog'

const MONO_STACK = "ui-monospace, 'SF Mono', Menlo, Consolas, 'Liberation Mono', monospace"

const FALLBACK_HEAD_STACK = "'Inter', ui-sans-serif, system-ui, sans-serif"
const FALLBACK_BODY_STACK = "'Inter', ui-sans-serif, system-ui, sans-serif"

/** Bare CSS generic family names must never get quoted/wrapped. */
const GENERIC_FAMILIES = new Set([
  'serif',
  'sans-serif',
  'monospace',
  'cursive',
  'fantasy',
  'system-ui',
  'ui-serif',
  'ui-sans-serif',
  'ui-monospace',
  'ui-rounded',
  'math',
])

type TypeScaleKey = 'h1' | 'h2' | 'h3' | 'h4' | 'body' | 'small' | 'caption'

const SCALE_FALLBACK: Record<TypeScaleKey, string> = {
  h1: '3rem',
  h2: '2rem',
  h3: '1.5rem',
  h4: '1.25rem',
  body: '1rem',
  small: '0.875rem',
  caption: '0.75rem',
}

const RADIUS_FALLBACK = { sm: '6px', md: '10px', lg: '16px', full: '9999px' }

const SHADOWS_FALLBACK = {
  sm: '0 1px 2px 0 rgb(0 0 0 / 0.06)',
  md: '0 4px 12px -2px rgb(0 0 0 / 0.10)',
  lg: '0 16px 40px -12px rgb(0 0 0 / 0.16)',
}

const ROLE_META: Record<ColorRole, { name: string; usage: string }> = {
  primary: { name: 'Primary', usage: 'Primary actions and highlights' },
  primaryForeground: { name: 'On primary', usage: 'Text and icons on primary surfaces' },
  secondary: { name: 'Secondary', usage: 'Secondary surfaces and fills' },
  accent: { name: 'Accent', usage: 'Accents, badges and highlights' },
  background: { name: 'Background', usage: 'Page and section backgrounds' },
  foreground: { name: 'Foreground', usage: 'Primary text' },
  muted: { name: 'Muted', usage: 'Cards, wells and secondary fills' },
  mutedForeground: { name: 'Muted foreground', usage: 'Secondary text and captions' },
  border: { name: 'Border', usage: 'Hairlines, dividers and outlines' },
  success: { name: 'Success', usage: 'Positive states' },
  warning: { name: 'Warning', usage: 'Cautionary states' },
  danger: { name: 'Danger', usage: 'Destructive and error states' },
}

const ROLE_SWATCHES: Array<{ role: ColorRole; label: string }> = [
  { role: 'background', label: 'Background' },
  { role: 'foreground', label: 'Foreground' },
  { role: 'primary', label: 'Primary' },
  { role: 'muted', label: 'Muted' },
  { role: 'border', label: 'Border' },
  { role: 'accent', label: 'Accent' },
]

const NAV_SECTIONS = [
  { id: 'colors', label: 'Colors' },
  { id: 'typography', label: 'Typography' },
  { id: 'components', label: 'Components' },
  { id: 'layout', label: 'Layout' },
] as const

type NavSectionId = (typeof NAV_SECTIONS)[number]['id']

const FEATURE_ICONS: Record<PreviewFeatureIcon, LucideIcon> = {
  sparkles: Sparkles,
  shield: ShieldCheck,
  zap: Zap,
  check: Check,
}

// ---------- pure helpers (color + text) ----------

/** Validate/normalize a hex (#abc -> #aabbcc); invalid input falls back. */
function normHex(value: string | undefined | null, fallback: string): string {
  if (value && isHex(value)) return value.toLowerCase()
  if (value) {
    const m = /^#([0-9A-Fa-f]{3})$/.exec(value)
    if (m) {
      return `#${m[1]
        .split('')
        .map((ch) => ch + ch)
        .join('')}`.toLowerCase()
    }
  }
  return fallback
}

/** WCAG relative luminance (0 = black, 1 = white). */
function luminance(hex: string): number {
  const full = normHex(hex, '#000000')
  const n = parseInt(full.slice(1), 16)
  const channel = (v: number) => {
    const s = v / 255
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4
  }
  return (
    0.2126 * channel((n >> 16) & 255) +
    0.7152 * channel((n >> 8) & 255) +
    0.0722 * channel(n & 255)
  )
}

/** Accepts a bare family name ("Inter") or a full stack; returns a safe stack. */
function fontStack(family: string | undefined, fallback: string): string {
  const f = (family ?? '').trim()
  if (!f) return fallback
  if (f.includes(',') || /['"]/.test(f) || GENERIC_FAMILIES.has(f.toLowerCase())) return f
  return `'${f}', ${fallback}`
}

/** "Playfair Display, Georgia" -> "Playfair Display" (for type captions). */
function shortFamily(family: string | undefined): string {
  const bare = (family ?? '').split(',')[0]?.replace(/['"]/g, '').trim() ?? ''
  return bare || 'System'
}

function slugify(name: string): string {
  const slug = name
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
  return slug || 'brand'
}

function titleCase(word: string | undefined): string {
  if (!word) return ''
  return word.charAt(0).toUpperCase() + word.slice(1)
}

// ---------- tone derivation ----------

/**
 * Resolve the token set for the requested preview tone.
 *
 * - If the tokens already sit in the requested tone (background luminance
 *   agrees), they are returned as-is - but every role is repaired to a real
 *   hex first so the renderer can never crash on missing colors.
 * - Otherwise a light/dark variant is derived: near-white / near-black
 *   surfaces tinted by the brand primary hue, the primary hue kept constant
 *   (only brightness nudged for contrast), and the per-role contrast rules
 *   mutedForeground = mix(fg, bg, 0.45) / border = mix(fg, bg, 0.86).
 */
export function resolveToneTokens(tokens: DesignTokens, tone: SitePreviewTone): DesignTokens {
  const bgHex = normHex(tokens.colors?.background?.hex, FALLBACK_HEX.background)
  const sameTone = (tone === 'light') === (luminance(bgHex) > 0.5)

  const mk = (role: ColorRole, hex: string): ColorToken => ({
    hex,
    name: tokens.colors?.[role]?.name ?? ROLE_META[role].name,
    usage: tokens.colors?.[role]?.usage ?? ROLE_META[role].usage,
  })

  if (sameTone) {
    const colors = {} as Record<ColorRole, ColorToken>
    for (const role of Object.keys(FALLBACK_HEX) as ColorRole[]) {
      colors[role] = mk(role, normHex(tokens.colors?.[role]?.hex, FALLBACK_HEX[role]))
    }
    return { ...tokens, colors }
  }

  const primaryRaw = normHex(tokens.colors?.primary?.hex, FALLBACK_HEX.primary)
  let primary = primaryRaw
  if (tone === 'light' && luminance(primary) > 0.82) primary = mixHex(primary, '#000000', 0.3)
  if (tone === 'dark' && luminance(primary) < 0.3) primary = mixHex(primary, '#ffffff', 0.38)

  const accentRaw = normHex(tokens.colors?.accent?.hex, FALLBACK_HEX.accent)
  let accent = accentRaw
  if (tone === 'dark' && luminance(accent) < 0.15) accent = mixHex(accent, '#ffffff', 0.3)

  const background =
    tone === 'light'
      ? mixHex('#ffffff', primaryRaw, 0.03) // near-white, hint of the brand hue
      : mixHex('#0d1117', primaryRaw, 0.06) // near-black, hint of the brand hue
  const foreground =
    tone === 'light'
      ? mixHex('#111111', primaryRaw, 0.05) // near-black ink
      : mixHex('#f2f2f2', primaryRaw, 0.04) // near-white ink

  const colors: Record<ColorRole, ColorToken> = {
    background: mk('background', background),
    foreground: mk('foreground', foreground),
    primary: mk('primary', primary),
    primaryForeground: mk('primaryForeground', readableOn(primary)),
    secondary: mk('secondary', mixHex(foreground, background, 0.94)),
    accent: mk('accent', accent),
    muted: mk('muted', mixHex(foreground, background, 0.94)),
    mutedForeground: mk('mutedForeground', mixHex(foreground, background, 0.45)),
    border: mk('border', mixHex(foreground, background, 0.86)),
    success: mk('success', normHex(tokens.colors?.success?.hex, FALLBACK_HEX.success)),
    warning: mk('warning', normHex(tokens.colors?.warning?.hex, FALLBACK_HEX.warning)),
    danger: mk('danger', normHex(tokens.colors?.danger?.hex, FALLBACK_HEX.danger)),
  }

  return { ...tokens, colors }
}

// ---------- safe preview copy ----------

/** Shallow + nested merge over DEFAULT_PREVIEW_COPY so partial/invalid copy never crashes. */
function safePreviewCopy(partial?: Partial<PreviewCopy>): PreviewCopy {
  const d = DEFAULT_PREVIEW_COPY
  if (!partial) return d
  const str = (v: string | undefined, fb: string) =>
    typeof v === 'string' && v.trim().length > 0 ? v : fb
  return {
    navLinks: partial.navLinks?.length ? partial.navLinks.slice(0, 4) : d.navLinks,
    navCta: str(partial.navCta, d.navCta),
    heroHeadline: str(partial.heroHeadline, d.heroHeadline),
    heroSubhead: str(partial.heroSubhead, d.heroSubhead),
    primaryCta: str(partial.primaryCta, d.primaryCta),
    secondaryCta: str(partial.secondaryCta, d.secondaryCta),
    featureCards: partial.featureCards?.length ? partial.featureCards.slice(0, 3) : d.featureCards,
    pricing: {
      features: partial.pricing?.features?.length ? partial.pricing.features : d.pricing.features,
    },
    testimonial: {
      quote: str(partial.testimonial?.quote, d.testimonial.quote),
      author: str(partial.testimonial?.author, d.testimonial.author),
      role: str(partial.testimonial?.role, d.testimonial.role),
    },
    alerts: {
      success: {
        title: str(partial.alerts?.success?.title, d.alerts.success.title),
        text: str(partial.alerts?.success?.text, d.alerts.success.text),
      },
      warning: {
        title: str(partial.alerts?.warning?.title, d.alerts.warning.title),
        text: str(partial.alerts?.warning?.text, d.alerts.warning.text),
      },
      danger: {
        title: str(partial.alerts?.danger?.title, d.alerts.danger.title),
        text: str(partial.alerts?.danger?.text, d.alerts.danger.text),
      },
    },
  }
}

// ---------- scoped chrome CSS (token-driven) ----------

/**
 * Interactive states that inline styles cannot express (:hover / :focus /
 * :active / container queries), scoped under sp-* classes. Token hexes are
 * interpolated so hover/focus colors follow the resolved tone.
 */
function buildChromeCss(t: DesignTokens, docBg: string, docFg: string): string {
  const primary = normHex(t.colors?.primary?.hex, FALLBACK_HEX.primary)
  const background = normHex(t.colors?.background?.hex, FALLBACK_HEX.background)
  const foreground = normHex(t.colors?.foreground?.hex, FALLBACK_HEX.foreground)
  const mutedForeground = normHex(t.colors?.mutedForeground?.hex, FALLBACK_HEX.mutedForeground)
  const secondaryBg = mixHex(foreground, background, 0.94)
  const secondaryHover = mixHex(secondaryBg, foreground, 0.06)
  const headingStack = fontStack(t.typography?.heading?.family, FALLBACK_HEAD_STACK)
  const docMuted = mixHex(docFg, docBg, 0.42)
  const docBorder = withAlpha(docFg, 0.14)

  return `
.sp-scroll { container-type: inline-size; }
.sp-nav-links { display: flex; align-items: center; gap: 24px; }
@container (max-width: 719px) { .sp-nav-links { display: none !important; } }
@media (max-width: 719px) { .sp-nav-links { display: none !important; } }

.sp-btn { cursor: pointer; transition: transform 150ms ease, background-color 150ms ease, border-color 150ms ease, opacity 150ms ease, box-shadow 150ms ease; }
.sp-btn:active { transform: scale(0.97); }
.sp-btn:focus-visible { outline: 2px solid ${primary}; outline-offset: 2px; }
.sp-btn-primary:hover { opacity: 0.88; }
.sp-btn-secondary:hover { background-color: ${secondaryHover}; }
.sp-btn-outline:hover { background-color: ${withAlpha(foreground, 0.05)}; }

.sp-navlink { text-decoration: none; transition: opacity 150ms ease; }
.sp-navlink:hover { opacity: 0.7; }
.sp-navlink:focus-visible { outline: 2px solid ${primary}; outline-offset: 2px; border-radius: 4px; }

.sp-input { transition: border-color 150ms ease, box-shadow 150ms ease; }
.sp-input:focus { outline: none; border-color: ${primary}; box-shadow: 0 0 0 3px ${withAlpha(primary, 0.28)}; }
.sp-input::placeholder { color: ${mutedForeground}; opacity: 1; }

.sp-comp-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 16px; }
@container (max-width: 639px) { .sp-comp-grid { grid-template-columns: minmax(0, 1fr); } }

.sp-doc { font-size: 14px; line-height: 1.7; overflow-wrap: break-word; }
.sp-doc .sp-doc-inner > :first-child { margin-top: 0; }
.sp-doc h1, .sp-doc h2, .sp-doc h3, .sp-doc h4 { font-family: ${headingStack}; color: ${docFg}; font-weight: 700; letter-spacing: -0.01em; line-height: 1.3; }
.sp-doc h1 { font-size: 1.75rem; margin: 1.5rem 0 0.75rem; }
.sp-doc h2 { font-size: 1.35rem; margin: 1.6rem 0 0.6rem; padding-bottom: 0.35rem; border-bottom: 1px solid ${docBorder}; }
.sp-doc h3 { font-size: 1.1rem; margin: 1.3rem 0 0.5rem; }
.sp-doc h4 { font-size: 1rem; margin: 1.1rem 0 0.5rem; }
.sp-doc p { margin: 0.55rem 0; }
.sp-doc ul { list-style: disc; padding-left: 1.3rem; margin: 0.55rem 0; }
.sp-doc ol { list-style: decimal; padding-left: 1.3rem; margin: 0.55rem 0; }
.sp-doc li { margin: 0.3rem 0; }
.sp-doc code { background: ${withAlpha(docFg, 0.06)}; border-radius: 0.3rem; padding: 0.1rem 0.3rem; font-family: ${MONO_STACK}; font-size: 0.85em; }
.sp-doc pre { background: ${withAlpha(docFg, 0.06)}; border: 1px solid ${docBorder}; border-radius: 0.5rem; padding: 0.8rem 1rem; overflow-x: auto; margin: 0.8rem 0; }
.sp-doc pre code { background: transparent; padding: 0; font-size: 0.8125rem; }
.sp-doc table { width: 100%; border-collapse: collapse; margin: 0.8rem 0; font-size: 0.8125rem; display: block; overflow-x: auto; }
.sp-doc th, .sp-doc td { border: 1px solid ${docBorder}; padding: 0.4rem 0.6rem; text-align: left; vertical-align: top; }
.sp-doc th { background: ${withAlpha(docFg, 0.05)}; font-weight: 600; }
.sp-doc blockquote { border-left: 3px solid ${withAlpha(docFg, 0.3)}; padding-left: 0.8rem; color: ${docMuted}; margin: 0.8rem 0; }
.sp-doc a { color: ${primary}; font-weight: 500; text-decoration: underline; text-underline-offset: 2px; }
.sp-doc hr { border: 0; border-top: 1px solid ${docBorder}; margin: 1.2rem 0; }
.sp-doc strong { font-weight: 600; }
`
}

// ---------- the mock branded site ----------

interface SiteSurfaceProps {
  tokens: DesignTokens
  copy: PreviewCopy
  pageType: PreviewPageType
  colorsRef: RefObject<HTMLElement | null>
  typographyRef: RefObject<HTMLElement | null>
  componentsRef: RefObject<HTMLElement | null>
  layoutRef: RefObject<HTMLElement | null>
  onNavClick: (id: NavSectionId) => (event: ReactMouseEvent<HTMLAnchorElement>) => void
}

function SiteSurface({
  tokens,
  copy,
  pageType,
  colorsRef,
  typographyRef,
  componentsRef,
  layoutRef,
  onNavClick,
}: SiteSurfaceProps) {
  const brandName = tokens.brand?.name?.trim() || 'Brand'
  const slug = `${slugify(brandName)}-design.md`

  const c = useMemo(() => {
    const out = {} as Record<ColorRole, string>
    for (const role of Object.keys(FALLBACK_HEX) as ColorRole[]) {
      out[role] = normHex(tokens.colors?.[role]?.hex, FALLBACK_HEX[role])
    }
    return out
  }, [tokens])

  const headingWeightRaw = tokens.typography?.heading?.weights?.[0]
  const heading = {
    family: fontStack(tokens.typography?.heading?.family, FALLBACK_HEAD_STACK),
    weight: typeof headingWeightRaw === 'number' && headingWeightRaw > 0 ? headingWeightRaw : 700,
    spacing: tokens.typography?.heading?.letterSpacing?.trim() || '-0.02em',
  }
  const body = {
    family: fontStack(tokens.typography?.body?.family, FALLBACK_BODY_STACK),
    lineHeight: tokens.typography?.body?.lineHeight?.trim() || '1.6',
  }
  const scale: Record<TypeScaleKey, string> = {
    ...SCALE_FALLBACK,
    ...(tokens.typography?.scale ?? {}),
  }
  const radius = { ...RADIUS_FALLBACK, ...(tokens.radius ?? {}) }
  const shadows = { ...SHADOWS_FALLBACK, ...(tokens.shadows ?? {}) }
  const paletteScale = Array.isArray(tokens.paletteScale) ? tokens.paletteScale : []
  const trustPatterns = Array.isArray(tokens.trustPatterns) ? tokens.trustPatterns : []

  const heroWash =
    tokens.style?.gradientHero === true
      ? `linear-gradient(180deg, ${withAlpha(c.primary, 0.08)} 0%, transparent 100%)`
      : undefined

  const tileRing = `inset 0 0 0 1px ${withAlpha(c.foreground, 0.12)}`
  const secondaryBg = mixHex(c.foreground, c.background, 0.94)

  const pill: CSSProperties = {
    display: 'inline-flex',
    alignItems: 'center',
    justifyContent: 'center',
    border: 'none',
    borderRadius: radius.full,
    padding: '12px 24px',
    fontFamily: body.family,
    fontSize: 14,
    lineHeight: 1.2,
    whiteSpace: 'nowrap',
    cursor: 'pointer',
  }

  const sectionStyle: CSSProperties = {
    scrollMarginTop: 80,
    padding: '48px 8%',
    borderTop: `1px solid ${c.border}`,
  }

  const sectionTitle: CSSProperties = {
    margin: '0 0 24px',
    fontFamily: heading.family,
    fontWeight: heading.weight,
    letterSpacing: heading.spacing,
    fontSize: 28,
    lineHeight: 1.2,
    color: c.foreground,
  }

  const microLabel: CSSProperties = {
    margin: '0 0 12px',
    fontSize: 12,
    fontWeight: 600,
    letterSpacing: '0.08em',
    textTransform: 'uppercase',
    color: c.mutedForeground,
  }

  const monoCaption: CSSProperties = {
    marginTop: 8,
    fontSize: 12,
    fontFamily: MONO_STACK,
    color: c.mutedForeground,
  }

  const demoTile: CSSProperties = {
    border: `1px solid ${c.border}`,
    borderRadius: radius.lg,
    background: withAlpha(c.foreground, 0.03),
    padding: 24,
    minHeight: 112,
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
  }

  const typeRows: Array<{ key: 'h1' | 'h2' | 'h3' | 'h4' | 'body' | 'small'; sample: string; wrap: boolean }> = [
    { key: 'h1', sample: brandName, wrap: false },
    { key: 'h2', sample: copy.heroHeadline, wrap: false },
    { key: 'h3', sample: PANGRAM, wrap: false },
    { key: 'h4', sample: PANGRAM, wrap: false },
    { key: 'body', sample: PANGRAM, wrap: true },
    { key: 'small', sample: PANGRAM, wrap: true },
  ]

  const feature = copy.featureCards[0]
  const FeatureIcon = FEATURE_ICONS[feature.icon] ?? Sparkles
  const badgeLabel = titleCase(tokens.brand?.personality?.[0]) || 'New'

  // Page-type mocks reuse the shared token-driven surfaces from live-preview,
  // fed with the same resolved colors/typography the hero gallery uses.
  const pageTheme: PageMockTheme = {
    colors: c,
    headingFamily: heading.family,
    bodyFamily: body.family,
    lineHeight: body.lineHeight,
    headingSpacing: heading.spacing,
    scale,
    radius,
    shadows,
    brandName,
    initial: brandName.charAt(0).toUpperCase(),
    headline: copy.heroHeadline,
    subhead: copy.heroSubhead,
    primaryCta: copy.primaryCta,
    secondaryCta: copy.secondaryCta,
    pricingFeatures: copy.pricing.features,
    navLinks: copy.navLinks,
    navCta: copy.navCta,
  }

  return (
    <div
      style={{
        background: c.background,
        color: c.foreground,
        fontFamily: body.family,
        fontSize: 16,
        lineHeight: body.lineHeight,
      }}
    >
      {/* ---------- Nav ---------- */}
      <nav
        aria-label="Site navigation"
        style={{
          position: 'sticky',
          top: 0,
          zIndex: 20,
          background: c.background,
          borderBottom: `1px solid ${withAlpha(c.border, 0.6)}`,
        }}
      >
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            flexWrap: 'wrap',
            gap: '10px 16px',
            padding: '12px 8%',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 12, minWidth: 0 }}>
            <span
              style={{
                fontFamily: heading.family,
                fontWeight: 700,
                fontSize: 20,
                letterSpacing: heading.spacing,
                color: c.foreground,
                whiteSpace: 'nowrap',
                overflow: 'hidden',
                textOverflow: 'ellipsis',
              }}
            >
              {brandName}
            </span>
            <span
              title={slug}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 8,
                border: `1px solid ${c.border}`,
                borderRadius: 9999,
                padding: '4px 12px 4px 6px',
                fontSize: 12,
                color: c.mutedForeground,
                whiteSpace: 'nowrap',
                flexShrink: 0,
              }}
            >
              <span
                aria-hidden="true"
                style={{
                  width: 16,
                  height: 16,
                  borderRadius: 9999,
                  background: c.primary,
                  boxShadow: tileRing,
                  flexShrink: 0,
                }}
              />
              {slug}
            </span>
          </div>

          <div className="sp-nav-links">
            {pageType === 'hero'
              ? NAV_SECTIONS.map((section) => (
                  <a
                    key={section.id}
                    href={`#${section.id}`}
                    className="sp-navlink"
                    onClick={onNavClick(section.id)}
                    style={{ fontSize: 14, fontWeight: 500, color: c.foreground }}
                  >
                    {section.label}
                  </a>
                ))
              : copy.navLinks.slice(0, 4).map((link) => (
                  <span key={link} style={{ fontSize: 14, fontWeight: 500, color: c.foreground }}>
                    {link}
                  </span>
                ))}
          </div>

          <button
            type="button"
            className="sp-btn sp-btn-primary"
            style={{
              ...pill,
              padding: '10px 20px',
              fontWeight: 500,
              background: c.primary,
              color: c.primaryForeground,
              flexShrink: 0,
            }}
          >
            {copy.navCta}
          </button>
        </div>
      </nav>

      <main>
        {pageType !== 'hero' ? (
          pageType === 'dashboard' ? (
            <DashboardSurface t={pageTheme} />
          ) : pageType === 'pricing' ? (
            <PricingSurface t={pageTheme} />
          ) : (
            <FormSurface t={pageTheme} />
          )
        ) : (
          <>
        {/* ---------- Hero ---------- */}
        <header style={{ padding: '72px 8% 56px', backgroundImage: heroWash }}>
          <h1
            style={{
              margin: 0,
              fontFamily: heading.family,
              fontWeight: heading.weight,
              letterSpacing: heading.spacing,
              textTransform: 'uppercase',
              fontSize: 'clamp(44px, 7vw, 88px)',
              lineHeight: 0.95,
              color: c.foreground,
              overflowWrap: 'break-word',
            }}
          >
            {copy.heroHeadline}
          </h1>
          <p
            style={{
              margin: '28px 0 0',
              maxWidth: 640,
              fontFamily: body.family,
              fontSize: 19,
              lineHeight: 1.65,
              color: c.mutedForeground,
            }}
          >
            {copy.heroSubhead}
          </p>
          <div style={{ marginTop: 36, display: 'flex', flexWrap: 'wrap', gap: 12 }}>
            <button
              type="button"
              className="sp-btn sp-btn-primary"
              style={{ ...pill, padding: '14px 28px', fontWeight: 600, background: c.primary, color: c.primaryForeground }}
            >
              {copy.primaryCta}
            </button>
            <button
              type="button"
              className="sp-btn sp-btn-secondary"
              style={{ ...pill, padding: '14px 28px', fontWeight: 600, background: secondaryBg, color: c.foreground }}
            >
              {copy.secondaryCta}
            </button>
          </div>
        </header>

        {/* ---------- Colors ---------- */}
        <section id="colors" aria-label="Colors" ref={colorsRef} style={sectionStyle}>
          <h2 style={sectionTitle}>Colors</h2>
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(132px, 1fr))',
              gap: 16,
            }}
          >
            {ROLE_SWATCHES.map(({ role, label }) => (
              <figure key={role} style={{ margin: 0, minWidth: 0 }}>
                <div
                  aria-hidden="true"
                  style={{
                    height: 88,
                    borderRadius: radius.md,
                    background: c[role],
                    boxShadow: tileRing,
                  }}
                />
                <figcaption
                  style={{
                    ...monoCaption,
                    whiteSpace: 'nowrap',
                    overflow: 'hidden',
                    textOverflow: 'ellipsis',
                  }}
                >
                  {c[role]} · {label}
                </figcaption>
              </figure>
            ))}
          </div>
          {paletteScale.length > 0 && (
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10, marginTop: 24 }}>
              {paletteScale.map((step, index) => {
                const hex = normHex(step?.hex, c.muted)
                return (
                  <span
                    key={`${step?.step ?? index}-${index}`}
                    title={step?.name}
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: 8,
                      border: `1px solid ${c.border}`,
                      borderRadius: 9999,
                      padding: '6px 12px 6px 8px',
                    }}
                  >
                    <span
                      aria-hidden="true"
                      style={{
                        width: 14,
                        height: 14,
                        borderRadius: 9999,
                        background: hex,
                        boxShadow: tileRing,
                        flexShrink: 0,
                      }}
                    />
                    <span style={{ fontSize: 12, fontWeight: 600, color: c.foreground }}>
                      {step?.step}
                    </span>
                    <span style={{ fontSize: 12, fontFamily: MONO_STACK, color: c.mutedForeground }}>
                      {hex}
                    </span>
                  </span>
                )
              })}
            </div>
          )}
        </section>

        {/* ---------- Typography ---------- */}
        <section
          id="typography"
          aria-label="Typography"
          ref={typographyRef}
          style={{ ...sectionStyle, overflowX: 'hidden' }}
        >
          <h2 style={sectionTitle}>Typography</h2>
          <div>
            {typeRows.map((row, index) => {
              const isHeadingRow = row.key.startsWith('h')
              const isLast = index === typeRows.length - 1
              return (
                <div
                  key={row.key}
                  style={{
                    display: 'flex',
                    alignItems: 'baseline',
                    justifyContent: 'space-between',
                    gap: 24,
                    padding: '16px 0',
                    borderBottom: isLast ? undefined : `1px solid ${withAlpha(c.border, 0.6)}`,
                  }}
                >
                  <span
                    style={{
                      flex: 1,
                      minWidth: 0,
                      overflow: 'hidden',
                      textOverflow: row.wrap ? undefined : 'ellipsis',
                      whiteSpace: row.wrap ? 'normal' : 'nowrap',
                      fontFamily: isHeadingRow ? heading.family : body.family,
                      fontWeight: isHeadingRow ? heading.weight : 400,
                      fontSize: scale[row.key],
                      lineHeight: isHeadingRow ? 1.15 : body.lineHeight,
                      letterSpacing: isHeadingRow ? heading.spacing : undefined,
                      color: c.foreground,
                    }}
                  >
                    {row.sample}
                  </span>
                  <span
                    style={{
                      flexShrink: 0,
                      fontSize: 12,
                      fontFamily: MONO_STACK,
                      color: c.mutedForeground,
                      whiteSpace: 'nowrap',
                    }}
                  >
                    {row.key} · {scale[row.key]} ·{' '}
                    {shortFamily(
                      isHeadingRow
                        ? tokens.typography?.heading?.family
                        : tokens.typography?.body?.family,
                    )}
                  </span>
                </div>
              )
            })}
          </div>
        </section>

        {/* ---------- Components ---------- */}
        <section
          id="components"
          aria-label="Components"
          ref={componentsRef}
          style={sectionStyle}
        >
          <h2 style={sectionTitle}>Components</h2>
          <div className="sp-comp-grid">
            <div style={demoTile}>
              <button
                type="button"
                className="sp-btn sp-btn-primary"
                style={{ ...pill, fontWeight: 600, background: c.primary, color: c.primaryForeground }}
              >
                {copy.primaryCta}
              </button>
            </div>
            <div style={demoTile}>
              <button
                type="button"
                className="sp-btn sp-btn-secondary"
                style={{ ...pill, fontWeight: 600, background: secondaryBg, color: c.foreground }}
              >
                {copy.secondaryCta}
              </button>
            </div>
            <div style={demoTile}>
              <button
                type="button"
                className="sp-btn sp-btn-outline"
                style={{ ...pill, fontWeight: 500, background: 'transparent', border: `1px solid ${c.border}`, color: c.foreground }}
              >
                Documentation
              </button>
            </div>
            <div style={demoTile}>
              <input
                type="email"
                aria-label="Email address"
                placeholder="Email address"
                className="sp-input"
                style={{
                  width: '100%',
                  maxWidth: 240,
                  background: withAlpha(c.foreground, 0.04),
                  border: `1px solid ${c.border}`,
                  borderRadius: radius.sm,
                  padding: '10px 14px',
                  fontFamily: body.family,
                  fontSize: 14,
                  color: c.foreground,
                }}
              />
            </div>
            <div style={demoTile}>
              <span
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 6,
                  background: withAlpha(c.primary, 0.12),
                  color: c.primary,
                  borderRadius: 9999,
                  padding: '5px 12px',
                  fontSize: 12,
                  fontWeight: 600,
                  letterSpacing: '0.01em',
                }}
              >
                <span
                  aria-hidden="true"
                  style={{ width: 6, height: 6, borderRadius: 9999, background: c.primary }}
                />
                {badgeLabel}
              </span>
            </div>

            <div
              style={{
                border: `1px solid ${c.border}`,
                borderRadius: radius.lg,
                background: withAlpha(c.foreground, 0.03),
                padding: 24,
              }}
            >
              <FeatureIcon size={20} color={c.primary} aria-hidden="true" />
              <p
                style={{
                  margin: '12px 0 0',
                  fontFamily: heading.family,
                  fontWeight: 600,
                  fontSize: 16,
                  color: c.foreground,
                }}
              >
                {feature.title}
              </p>
              <p style={{ margin: '6px 0 0', fontSize: 14, lineHeight: 1.6, color: c.mutedForeground }}>
                {feature.text}
              </p>
            </div>

            <div style={{ gridColumn: '1 / -1', display: 'grid', gap: 12 }}>
              {(['success', 'warning', 'danger'] as const).map((kind) => {
                const hex = c[kind]
                const alert = copy.alerts[kind]
                return (
                  <div
                    key={kind}
                    style={{
                      background: withAlpha(hex, 0.12),
                      borderLeft: `3px solid ${hex}`,
                      borderRadius: radius.md,
                      padding: '14px 16px',
                    }}
                  >
                    <p style={{ margin: 0, fontSize: 14, fontWeight: 600, color: c.foreground }}>
                      {alert.title}
                    </p>
                    <p style={{ margin: '4px 0 0', fontSize: 13, lineHeight: 1.55, color: c.mutedForeground }}>
                      {alert.text}
                    </p>
                  </div>
                )
              })}
            </div>

            <figure style={{ gridColumn: '1 / -1', margin: 0 }}>
              <span
                aria-hidden="true"
                style={{
                  display: 'block',
                  width: 28,
                  height: 3,
                  borderRadius: 2,
                  background: c.primary,
                }}
              />
              <blockquote
                style={{
                  margin: '14px 0 0',
                  fontFamily: heading.family,
                  fontWeight: 500,
                  fontSize: 20,
                  lineHeight: 1.45,
                  color: c.foreground,
                }}
              >
                {'\u201C'}
                {copy.testimonial.quote}
                {'\u201D'}
              </blockquote>
              <figcaption style={{ marginTop: 12, fontSize: 13, color: c.mutedForeground }}>
                <span style={{ fontWeight: 600, color: c.foreground }}>
                  {copy.testimonial.author}
                </span>{' '}
                · {copy.testimonial.role}
              </figcaption>
            </figure>
          </div>
        </section>

        {/* ---------- Layout ---------- */}
        <section id="layout" aria-label="Layout" ref={layoutRef} style={sectionStyle}>
          <h2 style={sectionTitle}>Layout</h2>
          <div style={{ display: 'grid', gap: 28 }}>
            <div>
              <p style={microLabel}>Radius</p>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 20 }}>
                {(['sm', 'md', 'lg', 'full'] as const).map((key) => (
                  <figure key={key} style={{ margin: 0 }}>
                    <div
                      aria-hidden="true"
                      style={{
                        width: 72,
                        height: 72,
                        background: c.muted,
                        border: `1px solid ${c.border}`,
                        borderRadius: radius[key],
                      }}
                    />
                    <figcaption style={monoCaption}>
                      {key} · {radius[key]}
                    </figcaption>
                  </figure>
                ))}
              </div>
            </div>

            <div>
              <p style={microLabel}>Shadows</p>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 20 }}>
                {(['sm', 'md', 'lg'] as const).map((key) => (
                  <figure key={key} style={{ margin: 0 }}>
                    <div
                      aria-hidden="true"
                      style={{
                        width: 132,
                        height: 84,
                        background: c.background,
                        border: `1px solid ${withAlpha(c.foreground, 0.08)}`,
                        borderRadius: radius.md,
                        boxShadow: `${shadows[key]}, inset 0 0 0 1px ${withAlpha(c.foreground, 0.04)}`,
                      }}
                    />
                    <figcaption style={monoCaption}>{key}</figcaption>
                  </figure>
                ))}
              </div>
            </div>

            {trustPatterns.length > 0 && (
              <div>
                <p style={microLabel}>Trust patterns</p>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10 }}>
                  {trustPatterns.map((pattern, index) => (
                    <span
                      key={`${index}-${pattern}`}
                      style={{
                        border: `1px solid ${c.border}`,
                        borderRadius: 9999,
                        background: withAlpha(c.foreground, 0.03),
                        padding: '8px 14px',
                        fontSize: 13,
                        color: c.mutedForeground,
                      }}
                    >
                      {pattern}
                    </span>
                  ))}
                </div>
              </div>
            )}
          </div>
        </section>
          </>
        )}
      </main>
    </div>
  )
}

// ---------- DESIGN.md doc pane ----------

function DocPane({ markdown, background }: { markdown: string; background: string }) {
  return (
    <div className="sp-doc" style={{ background, color: 'inherit', minHeight: '100%' }}>
      <div className="sp-doc-inner mx-auto max-w-[720px] px-6 py-8">
        <ReactMarkdown>{markdown}</ReactMarkdown>
      </div>
    </div>
  )
}

// ---------- toolbar segmented button ----------

interface SegmentedButtonProps {
  active: boolean
  onClick: () => void
  icon: ReactNode
  label: string
}

function SegmentedButton({ active, onClick, icon, label }: SegmentedButtonProps) {
  return (
    <button
      type="button"
      aria-pressed={active}
      onClick={onClick}
      className={cn(
        'inline-flex h-7 cursor-pointer items-center gap-1.5 rounded-md px-2.5 text-xs font-medium transition-colors duration-150 focus-visible:ring-2 focus-visible:ring-white/60 focus-visible:outline-none',
        active ? 'bg-btn-ink text-btn-ink-fg' : 'text-[#9c9c9c] hover:text-[#e4e4e7]',
      )}
    >
      {icon}
      {label}
    </button>
  )
}

// ---------- SitePreview ----------

/**
 * A self-contained live preview: app-chrome toolbar on top (always dark
 * ink), then a rounded framed viewport whose inner content scrolls
 * independently and renders either the mock branded site or the DESIGN.md
 * markdown - both in the selected light/dark tone.
 */
export function SitePreview({
  tokens,
  markdown,
  initialMode = 'site',
  initialTone = 'light',
  pageType,
  onPageTypeChange,
  title = 'Preview',
  className,
}: SitePreviewProps) {
  const hasDoc = typeof markdown === 'string' && markdown.trim().length > 0
  const [mode, setMode] = useState<SitePreviewMode>(
    initialMode === 'doc' && hasDoc ? 'doc' : 'site',
  )
  const [tone, setTone] = useState<SitePreviewTone>(initialTone === 'dark' ? 'dark' : 'light')
  // Page-type control works uncontrolled by default; an optional controlled
  // value + change listener lets parents (e.g. compare mode) sync both panes.
  const [pageTypeState, setPageTypeState] = useState<PreviewPageType>('hero')
  const activePageType: PreviewPageType = pageType ?? pageTypeState
  const handlePageType = (next: PreviewPageType): void => {
    setPageTypeState(next)
    onPageTypeChange?.(next)
  }
  const effectiveMode: SitePreviewMode = hasDoc ? mode : 'site'

  const resolved = useMemo(() => resolveToneTokens(tokens, tone), [tokens, tone])
  const copy = useMemo(() => safePreviewCopy(tokens?.previewCopy), [tokens])

  const colorsRef = useRef<HTMLElement | null>(null)
  const typographyRef = useRef<HTMLElement | null>(null)
  const componentsRef = useRef<HTMLElement | null>(null)
  const layoutRef = useRef<HTMLElement | null>(null)

  const handleNavClick =
    (id: NavSectionId) =>
    (event: ReactMouseEvent<HTMLAnchorElement>): void => {
      event.preventDefault()
      // Refs are only read inside the event handler, never during render.
      const target =
        id === 'colors'
          ? colorsRef.current
          : id === 'typography'
            ? typographyRef.current
            : id === 'components'
              ? componentsRef.current
              : layoutRef.current
      const reduceMotion =
        typeof window !== 'undefined' &&
        typeof window.matchMedia === 'function' &&
        window.matchMedia('(prefers-reduced-motion: reduce)').matches
      target?.scrollIntoView({
        behavior: reduceMotion ? 'auto' : 'smooth',
        block: 'start',
      })
    }

  // Doc pane follows the SELECTED tone: white paper vs near-black derived
  // from the resolved primary (an #0b0e14-like ink with a brand tint).
  const docBg =
    tone === 'light' ? '#ffffff' : mixHex('#0b0e14', resolved.colors.primary.hex, 0.04)
  const docFg = tone === 'light' ? '#18181b' : '#e6edf3'

  const chromeCss = useMemo(
    () => buildChromeCss(resolved, docBg, docFg),
    [resolved, docBg, docFg],
  )

  return (
    <div className={cn('overflow-hidden rounded-lg border border-border bg-muted/30', className)}>
      <style>{chromeCss}</style>

      {/* Toolbar - always dark ink regardless of the preview tone */}
      <div className="flex min-h-14 shrink-0 flex-wrap items-center justify-between gap-x-3 gap-y-1.5 border-b border-white/10 bg-[#1b1b1b] px-3 py-1.5 sm:px-4">
        <span className="truncate text-lg font-semibold text-white">{title}</span>
        <div className="flex shrink-0 flex-wrap items-center gap-2">
          {hasDoc && (
            <div
              role="group"
              aria-label="Preview mode"
              className="flex items-center gap-0.5 rounded-lg bg-white/[0.07] p-1"
            >
              <SegmentedButton
                active={effectiveMode === 'site'}
                onClick={() => setMode('site')}
                icon={<Monitor size={14} aria-hidden="true" />}
                label="Live Preview"
              />
              <SegmentedButton
                active={effectiveMode === 'doc'}
                onClick={() => setMode('doc')}
                icon={<FileText size={14} aria-hidden="true" />}
                label="DESIGN.md"
              />
            </div>
          )}
          {/* Page-type switch - the mock content the viewport renders */}
          <div
            role="group"
            aria-label="Preview page type"
            className="flex items-center gap-0.5 rounded-lg bg-white/[0.07] p-1"
          >
            {PAGE_TYPE_OPTIONS.map(({ value, label, icon: Icon }) => (
              <SegmentedButton
                key={value}
                active={activePageType === value}
                onClick={() => handlePageType(value)}
                icon={<Icon size={14} aria-hidden="true" />}
                label={label}
              />
            ))}
          </div>
          <div
            role="group"
            aria-label="Preview tone"
            className="flex items-center gap-0.5 rounded-lg bg-white/[0.07] p-1"
          >
            <SegmentedButton
              active={tone === 'light'}
              onClick={() => setTone('light')}
              icon={<Sun size={14} aria-hidden="true" />}
              label="Light"
            />
            <SegmentedButton
              active={tone === 'dark'}
              onClick={() => setTone('dark')}
              icon={<Moon size={14} aria-hidden="true" />}
              label="Dark"
            />
          </div>
        </div>
      </div>

      {/* Viewport - framed area with independently scrolling inner content */}
      <div
        role="region"
        aria-label="Preview content"
        tabIndex={0}
        className="df-scroll sp-scroll max-h-[640px] overflow-y-auto focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring/60 focus-visible:outline-none"
        style={{
          background: effectiveMode === 'doc' ? docBg : resolved.colors.background.hex,
        }}
      >
        {effectiveMode === 'doc' && markdown ? (
          <DocPane markdown={markdown} background={docBg} />
        ) : (
          <SiteSurface
            tokens={resolved}
            copy={copy}
            pageType={activePageType}
            colorsRef={colorsRef}
            typographyRef={typographyRef}
            componentsRef={componentsRef}
            layoutRef={layoutRef}
            onNavClick={handleNavClick}
          />
        )}
      </div>
    </div>
  )
}

export default SitePreview
