// ============================================================
// Deterministic template recommendations from a logo analysis.
//
// No AI round-trip: scoring runs on the analysis the pipeline
// already produced (palette, style tags, industry), so the gallery
// can answer "which prebuilt system fits my logo?" instantly.
// ============================================================

import type { PaletteColor } from '@/lib/types'
import type { TemplateMeta } from '@/lib/templates'

interface ScoredTemplate {
  slug: string;
  score: number;
  reasons: string[];
}

function hexToRgb(hex: string) {
  const m = /^#([0-9A-Fa-f]{6})$/.exec(hex)
  if (!m) return null
  const n = parseInt(m[1], 16)
  return { r: (n >> 16) & 255, g: (n >> 8) & 255, b: n & 255 }
}

function luminance(hex: string): number {
  const c = hexToRgb(hex)
  if (!c) return 1
  const f = (v: number) => {
    const s = v / 255
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4
  }
  return 0.2126 * f(c.r) + 0.7152 * f(c.g) + 0.0722 * f(c.b)
}

function saturation(hex: string): number {
  const c = hexToRgb(hex)
  if (!c) return 0
  const max = Math.max(c.r, c.g, c.b)
  const min = Math.min(c.r, c.g, c.b)
  return max === 0 ? 0 : (max - min) / max
}

function hue(hex: string): number | null {
  const c = hexToRgb(hex)
  if (!c || saturation(hex) < 0.12) return null
  const { r, g, b } = c
  const max = Math.max(r, g, b)
  const min = Math.min(r, g, b)
  const d = max - min
  let h = 0
  if (max === r) h = ((g - b) / d) % 6
  else if (max === g) h = (b - r) / d + 2
  else h = (r - g) / d + 4
  h *= 60
  return h < 0 ? h + 360 : h
}

/** Circular hue distance in degrees (0-180). */
function hueDistance(a: number, b: number): number {
  const d = Math.abs(a - b) % 360
  return d > 180 ? 360 - d : d
}

// Which template categories fit which project industry.
const INDUSTRY_AFFINITY: Record<string, string[]> = {
  fintech: ['fintech', 'saas'],
  ecommerce: ['ecommerce', 'consumer'],
  saas: ['saas', 'devtools', 'ai'],
  health: ['consumer', 'saas'],
  education: ['saas', 'consumer'],
  social: ['consumer', 'ai'],
  gaming: ['consumer', 'ai'],
  realestate: ['saas', 'consumer'],
  food: ['ecommerce', 'consumer'],
  other: ['saas', 'consumer', 'ecommerce'],
}

const STYLE_HINTS: Array<{ re: RegExp; slugs: string[]; reason: string }> = [
  { re: /minimal|flat|clean/i, slugs: ['linear.app', 'vercel', 'notion', 'cal', 'apple'], reason: 'shares your minimal footing' },
  { re: /dark|night|neon/i, slugs: ['shopify', 'supabase', 'spotify', 'raycast', 'warp'], reason: 'dark-first like your logo energy' },
  { re: /luxur|premium|elegant/i, slugs: ['mercury', 'bmw', 'bugatti', 'ferrari', 'superhuman'], reason: 'premium surfaces to match your logo' },
  { re: /playful|friendly|rounded/i, slugs: ['zapier', 'lovable', 'miro', 'airbnb', 'figma'], reason: 'friendly geometry that suits your logo' },
  { re: /bold|geometric|industrial/i, slugs: ['nike', 'tesla', 'spacex', 'uber', 'binance'], reason: 'bold structural color for a bold mark' },
  { re: /gradient|glass|glow/i, slugs: ['stripe', 'cursor', 'lovable', 'cohere', 'framer'], reason: 'gradient-rich systems in your lane' },
  { re: /serif|editorial/i, slugs: ['notion', 'theverge', 'wired', 'oura', 'sanity'], reason: 'editorial type culture fits your mark' },
]

export interface RecommendInput {
  palette: PaletteColor[];
  styleTags: string[];
  industry: string;
  mood?: string;
}

/**
 * Score every template against the analysis. Returns the top N with
 * human-readable reasons. Deterministic and instant - no AI call.
 */
export function recommendTemplates(
  templates: TemplateMeta[],
  input: RecommendInput,
  limit = 8
): ScoredTemplate[] {
  const palette = (input.palette ?? []).filter((p) => /^#[0-9A-Fa-f]{6}$/i.test(p.hex))
  const styleTags = input.styleTags ?? []
  const styleText = [...styleTags, input.mood ?? ''].join(' ')

  // The logo's "voice": highest-weight saturated color carries the hue.
  const sortedByWeight = [...palette].sort((a, b) => (b.weight ?? 0) - (a.weight ?? 0))
  const logoHueSource =
    sortedByWeight.find((p) => saturation(p.hex) > 0.2) ?? sortedByWeight[0]
  const logoHue = logoHueSource ? hue(logoHueSource.hex) : null
  const logoLight = sortedByWeight.length
    ? sortedByWeight.slice(0, 3).reduce((acc, p) => acc + luminance(p.hex), 0) /
      Math.min(3, sortedByWeight.length)
    : 1
  const logoDark = logoLight < 0.35

  const affinity = INDUSTRY_AFFINITY[input.industry] ?? INDUSTRY_AFFINITY.other
  const matchedHints = STYLE_HINTS.filter((h) => h.re.test(styleText))

  const scored = templates.map((t) => {
    let score = 0
    const reasons: string[] = []

    // 1. Industry -> category affinity (dominant signal).
    if (affinity.includes(t.category)) {
      score += 34
      reasons.push(`built for ${t.categoryLabel.toLowerCase()}`)
    }

    // 2. Hue kinship between the logo and the template's action color.
    const tHue = hue(t.colors.primary)
    if (logoHue !== null && tHue !== null) {
      const d = hueDistance(logoHue, tHue)
      if (d <= 30) {
        score += 26
        reasons.push('primary hue sits right next to your logo color')
      } else if (d <= 75) {
        score += 12
        reasons.push('color family is in harmony with your logo')
      }
    }

    // 3. Surface polarity harmony: a light logo wants a light canvas to
    //    sit in the gallery preview, and vice versa - subtle nudge only.
    if ((logoDark && t.dark) || (!logoDark && !t.dark)) {
      score += 8
    }

    // 4. Style-tag overlap with curated hint lists.
    for (const hint of matchedHints) {
      if (hint.slugs.includes(t.slug)) {
        score += 18
        reasons.push(hint.reason)
        break
      }
    }

    // 5. Mild social proof from real install counts (passed via stat map).
    return { slug: t.slug, score, reasons }
  })

  scored.sort((a, b) => b.score - a.score)
  return scored.slice(0, limit)
}
