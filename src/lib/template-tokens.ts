// ============================================================
// Template -> DesignTokens converter.
//
// The gallery previews and the "start from a template" flow both
// render through the same DesignTokens shape the generated designs
// use, so a template and a generated design are interchangeable in
// the editor, the live preview and the export.
// ============================================================

import type {
  ColorRole,
  ColorToken,
  DesignTokens,
  PaletteStep,
  PreviewCopy,
} from '@/lib/types'
import type { TemplateMeta } from '@/lib/templates'

// ---------- color math (client-safe, no deps) ----------

function hexToRgb(hex: string): { r: number; g: number; b: number } | null {
  if (!/^#[0-9A-Fa-f]{6}$/.test(hex)) return null
  const n = parseInt(hex.slice(1), 16)
  return { r: (n >> 16) & 255, g: (n >> 8) & 255, b: n & 255 }
}

function lum(hex: string): number {
  const c = hexToRgb(hex)
  if (!c) return 1
  const f = (v: number) => {
    const s = v / 255
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4
  }
  return 0.2126 * f(c.r) + 0.7152 * f(c.g) + 0.0722 * f(c.b)
}

/** Black or white - whichever is readable on the given surface. */
export function readableOn(hex: string): string {
  return lum(hex) > 0.4 ? '#111111' : '#ffffff'
}

/** Mix two hex colors; amount 0 = a, 1 = b. */
export function mixHex(a: string, b: string, amount: number): string {
  const ca = hexToRgb(a) ?? { r: 0, g: 0, b: 0 }
  const cb = hexToRgb(b) ?? { r: 255, g: 255, b: 255 }
  const t = Math.min(1, Math.max(0, amount))
  const ch = (x: number, y: number) => Math.round(x + (y - x) * t)
  return (
    '#' +
    [ch(ca.r, cb.r), ch(ca.g, cb.g), ch(ca.b, cb.b)]
      .map((v) => v.toString(16).padStart(2, '0'))
      .join('')
  )
}

function token(hex: string, name: string, usage: string): ColorToken {
  return { hex, name, usage }
}

// ---------- category-flavored preview copy ----------

interface CopyFlavor {
  navLinks: string[];
  primaryCta: string;
  secondaryCta: string;
  featureTitles: [string, string, string];
}

const CATEGORY_COPY: Record<string, CopyFlavor> = {
  ecommerce: {
    navLinks: ['New Releases', 'Men', 'Women', 'Collections'],
    primaryCta: 'Shop the drop',
    secondaryCta: 'Become a member',
    featureTitles: ['Free shipping', 'Member rewards', 'Easy returns'],
  },
  saas: {
    navLinks: ['Product', 'Pricing', 'Docs', 'Changelog'],
    primaryCta: 'Start building',
    secondaryCta: 'Book a demo',
    featureTitles: ['Ship faster', 'Scale safely', 'Integrations'],
  },
  fintech: {
    navLinks: ['Accounts', 'Payments', 'Pricing', 'Security'],
    primaryCta: 'Open an account',
    secondaryCta: 'See pricing',
    featureTitles: ['Instant transfers', 'Bank-grade security', 'Zero fees'],
  },
  ai: {
    navLinks: ['Models', 'API', 'Research', 'Pricing'],
    primaryCta: 'Get API access',
    secondaryCta: 'Read the docs',
    featureTitles: ['One-line setup', 'Built for agents', 'Usage-based'],
  },
  devtools: {
    navLinks: ['Features', 'Terminal', 'Docs', 'Blog'],
    primaryCta: 'Download now',
    secondaryCta: 'View source',
    featureTitles: ['Keyboard-first', 'Extensible', 'Blazing fast'],
  },
  consumer: {
    navLinks: ['Overview', 'Products', 'Stories', 'Support'],
    primaryCta: 'Get started',
    secondaryCta: 'Learn more',
    featureTitles: ['Designed for you', 'Private by default', 'Effortless'],
  },
  design: {
    navLinks: ['Templates', 'Components', 'Showcase', 'Pricing'],
    primaryCta: 'Start designing',
    secondaryCta: 'Browse gallery',
    featureTitles: ['Drag and drop', 'Design tokens', 'Publish anywhere'],
  },
  backend: {
    navLinks: ['Database', 'Auth', 'Storage', 'Docs'],
    primaryCta: 'Create project',
    secondaryCta: 'Read docs',
    featureTitles: ['Instant APIs', 'Realtime', 'Self-hostable'],
  },
  automotive: {
    navLinks: ['Models', 'Configurator', 'Ownership', 'Heritage'],
    primaryCta: 'Build yours',
    secondaryCta: 'Book a drive',
    featureTitles: ['Track pedigree', 'Handcrafted', 'Connected'],
  },
  retro: {
    navLinks: ['Home', 'Catalog', 'Support', 'Search'],
    primaryCta: 'Enter store',
    secondaryCta: 'Sign guestbook',
    featureTitles: ['Brand new!', 'Award winning', 'Fast shipping'],
  },
}

function copyFor(template: TemplateMeta): PreviewCopy {
  const flavor = CATEGORY_COPY[template.category] ?? CATEGORY_COPY.consumer
  const description = template.description || template.tagline
  return {
    navLinks: flavor.navLinks,
    navCta: 'Get started',
    heroHeadline: `Design system analysis of ${template.name}`,
    heroSubhead:
      description.length > 320 ? `${description.slice(0, 317).trimEnd()}…` : description,
    primaryCta: flavor.primaryCta,
    secondaryCta: flavor.secondaryCta,
    featureCards: [
      { icon: 'sparkles', title: flavor.featureTitles[0], text: `Signature to the ${template.name} system - straight from the analysis.` },
      { icon: 'shield', title: flavor.featureTitles[1], text: `A trust pattern the ${template.name} system leans on.` },
      { icon: 'zap', title: flavor.featureTitles[2], text: `How the ${template.name} system keeps the experience fast.` },
    ],
    pricing: {
      features: [
        `${template.name} palette scale`,
        `${template.typography.display?.family ?? 'Display'} type system`,
        'Component recipes',
      ],
    },
    testimonial: {
      quote: `The ${template.name} system makes every surface feel intentional.`,
      author: 'Design review',
      role: template.categoryLabel,
    },
    alerts: {
      success: { title: 'All set', text: 'Your changes were saved successfully.' },
      warning: { title: 'Heads up', text: 'This pattern is reserved for secondary emphasis.' },
      danger: { title: 'Careful', text: 'Destructive actions get the danger color only.' },
    },
  }
}

// ---------- radius / shadows ----------

function pickRadius(template: TemplateMeta): DesignTokens['radius'] {
  const r = template.radius ?? {}
  const fallback = template.dark ? { sm: '6px', md: '10px', lg: '16px', full: '9999px' } : { sm: '4px', md: '8px', lg: '14px', full: '9999px' }
  const sm = /^\d+px$/.test(r.sm ?? '') ? r.sm : undefined
  const md = /^\d+px$/.test(r.md ?? '') ? r.md : undefined
  const lg = /^\d+px$/.test(r.lg ?? '') ? r.lg : undefined
  return {
    sm: sm ?? fallback.sm,
    md: md ?? fallback.md,
    lg: lg ?? fallback.lg,
    full: fallback.full,
  }
}

function scaleFrom(radius: DesignTokens['radius']): string {
  const n = parseInt(radius.md) || 8
  if (n >= 16) return 'Extra soft - large radii on every surface'
  if (n >= 10) return 'Soft and friendly'
  if (n >= 6) return 'Balanced, product-grade'
  return 'Tight and technical'
}

// ---------- main converter ----------

export function templateToTokens(template: TemplateMeta): DesignTokens {
  const c = template.colors
  const dark = template.dark
  const display = template.typography.display
  const body = template.typography.body

  const background = c.bg
  const foreground = c.fg
  const primary = c.primary
  const primaryForeground = readableOn(primary)
  const muted = mixHex(background, foreground, 0.07)
  const mutedForeground = mixHex(foreground, background, 0.45)
  const border = mixHex(foreground, background, 0.88)
  const secondary = muted
  const accent = mixHex(c.accent, background, 0.08)

  const colors = {
    background: token(background, 'Canvas', 'Page background'),
    foreground: token(foreground, 'Ink', 'Primary text'),
    primary: token(primary, 'Primary', 'CTAs and key actions'),
    primaryForeground: token(primaryForeground, 'On primary', 'Text on primary CTAs'),
    secondary: token(secondary, 'Secondary', 'Quiet surfaces'),
    accent: token(accent, 'Accent', 'Highlights and focus'),
    muted: token(muted, 'Muted', 'Cards and wells'),
    mutedForeground: token(mutedForeground, 'Muted foreground', 'Secondary text'),
    border: token(border, 'Border', 'Hairlines and outlines'),
    success: token(dark ? '#3fb950' : '#16a34a', 'Success', 'Positive states'),
    warning: token(dark ? '#d29922' : '#d97706', 'Warning', 'Cautionary states'),
    danger: token(dark ? '#f85149' : '#dc2626', 'Danger', 'Destructive actions'),
  } as Record<ColorRole, ColorToken>

  const paletteScale: PaletteStep[] = (c.swatches.length ? c.swatches : [background, muted, primary, accent, foreground])
    .slice(0, 10)
    .map((hex, i) => ({ step: String((i + 1) * 100), hex, name: `Tone ${i + 1}` }))

  const radius = pickRadius(template)

  const tokens: DesignTokens = {
    brand: {
      name: template.name,
      personality: template.tagline
        .split(/[.,;]/)
        .map((s) => s.trim().toLowerCase())
        .filter((s) => s.length > 2 && s.length < 26)
        .slice(0, 4),
      voice: template.tagline || `${template.categoryLabel} design system`,
    },
    colors,
    paletteScale,
    typography: {
      heading: {
        family: display?.stack ?? "system-ui, 'Segoe UI', sans-serif",
        weights: [display?.weight ?? 800],
        letterSpacing: display?.tracking ?? '0',
      },
      body: {
        family: body?.stack ?? "system-ui, 'Segoe UI', sans-serif",
        weights: [400, 500, 700],
        lineHeight: body?.lineHeight ?? '1.6',
      },
      scale: {
        h1: `${Math.min(display?.size ?? 72, 112)}px`,
        h2: `${Math.round((display?.size ?? 72) * 0.5)}px`,
        h3: `${Math.round((display?.size ?? 72) * 0.32)}px`,
        h4: `${Math.round((display?.size ?? 72) * 0.24)}px`,
        body: '16px',
        small: '14px',
        caption: '12px',
      },
    },
    radius,
    shadows: dark
      ? {
          sm: '0 1px 2px rgba(0,0,0,0.5)',
          md: '0 4px 16px rgba(0,0,0,0.45)',
          lg: '0 12px 40px rgba(0,0,0,0.55)',
        }
      : {
          sm: '0 1px 2px rgba(0,0,0,0.06)',
          md: '0 4px 16px rgba(0,0,0,0.10)',
          lg: '0 12px 40px rgba(0,0,0,0.14)',
        },
    buttons: {
      primary: `background ${primary}; color ${primaryForeground}`,
      secondary: `background ${muted}; color ${foreground}`,
      shape: parseInt(radius.md) >= 16 ? 'pill' : 'rounded',
    },
    trustPatterns: [
      `${template.name} carries its trust in ${template.categoryLabel.toLowerCase()} conventions`,
      scaleFrom(radius),
    ],
    previewCopy: copyFor(template),
    style: {
      gradientHero: false,
      glass: false,
      glow: false,
      softAmbient: false,
      buttonPreset: '',
      cursorPack: '',
      layoutRedesign: '',
    },
  }

  return tokens
}
