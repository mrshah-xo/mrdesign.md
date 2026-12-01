// ============================================================
// Deterministic template recommendations from a logo analysis.
//
// No AI round-trip: scoring runs on the analysis the pipeline
// already produced (palette, style tags, industry, mood and the
// free-text description), so the gallery can answer "which
// prebuilt system fits my logo?" instantly and explain why.
//
// Accuracy model (v2):
//   1. industry tiering  - exact category match beats loose affinity
//   2. hue kinship       - weighted logo hue vs template primary+accent
//   3. palette overlap   - multi-color logos score on shared hues
//   4. surface polarity  - dark logo prefers dark canvas
//   5. style hints       - curated slug lists keyed off style tags
//   6. keyword matching  - project description words vs the template's
//                          own copy (tagline/description/category)
//   7. type culture      - serif/mono/uppercase mood vs template type
//   8. popularity        - real install counts as a mild nudge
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
  { re: /minimal|flat|clean|understated/i, slugs: ['linear.app', 'vercel', 'notion', 'cal', 'apple'], reason: 'shares your minimal footing' },
  { re: /dark|night|neon|midnight/i, slugs: ['shopify', 'supabase', 'spotify', 'raycast', 'warp'], reason: 'dark-first like your logo energy' },
  { re: /luxur|premium|elegant|refined/i, slugs: ['mercury', 'bmw', 'bugatti', 'ferrari', 'superhuman'], reason: 'premium surfaces to match your logo' },
  { re: /playful|friendly|rounded|warm/i, slugs: ['zapier', 'lovable', 'miro', 'airbnb', 'figma'], reason: 'friendly geometry that suits your logo' },
  { re: /bold|geometric|industrial|brutal/i, slugs: ['nike', 'tesla', 'spacex', 'uber', 'binance'], reason: 'bold structural color for a bold mark' },
  { re: /gradient|glass|glow|mesh/i, slugs: ['stripe', 'cursor', 'lovable', 'cohere', 'framer'], reason: 'gradient-rich systems in your lane' },
  { re: /serif|editorial|broadsheet/i, slugs: ['notion', 'theverge', 'wired', 'oura', 'sanity'], reason: 'editorial type culture fits your mark' },
  { re: /trust|secure|banking|finance|payments/i, slugs: ['stripe', 'mercury', 'wise', 'revolut', 'coinbase'], reason: 'built for trust, like your product' },
  { re: /terminal|cli|developer|engineer/i, slugs: ['warp', 'cursor', 'raycast', 'supabase', 'hashicorp'], reason: 'developer-tool energy, same tribe' },
  { re: /retro|nostalgi|vintage|pixel/i, slugs: ['nintendo-2001', 'dell-1996'], reason: 'nostalgic systems for a retro streak' },
]

const STOPWORDS = new Set([
  'the', 'and', 'for', 'with', 'that', 'this', 'from', 'into', 'their',
  'have', 'has', 'are', 'was', 'will', 'your', 'its', 'our', 'who',
  'what', 'when', 'how', 'why', 'all', 'any', 'can', 'use', 'uses',
  'using', 'more', 'most', 'also', 'very', 'just', 'like', 'them',
  'they', 'than', 'then', 'these', 'those', 'there', 'here', 'over',
  'such', 'each', 'both', 'about', 'after', 'before', 'between', 'being',
  'product', 'company', 'brand', 'design', 'system', 'website', 'site',
  'page', 'project', 'application', 'platform', 'service', 'business',
])

function tokenize(text: string): string[] {
  return [
    ...new Set(
      (text.toLowerCase().match(/[a-z][a-z-]{3,}/g) ?? []).filter(
        (w) => !STOPWORDS.has(w)
      )
    ),
  ]
}

export interface RecommendInput {
  palette: PaletteColor[];
  styleTags: string[];
  industry: string;
  mood?: string;
  /** Free-text project description from the analysis - keyword-matched. */
  description?: string;
}

/** Install counters used for the popularity nudge and tie-breaking. */
export type TemplateStatMap = Record<string, { installs?: number; saves?: number }>

/**
 * Score every template against the analysis. Returns the top N with
 * human-readable reasons. Deterministic and instant - no AI call.
 */
export function recommendTemplates(
  templates: TemplateMeta[],
  input: RecommendInput,
  limit = 8,
  stats: TemplateStatMap = {}
): ScoredTemplate[] {
  const palette = (input.palette ?? []).filter((p) => /^#[0-9A-Fa-f]{6}$/i.test(p.hex))
  const styleTags = input.styleTags ?? []
  const styleText = [...styleTags, input.mood ?? ''].join(' ')
  const keywords = tokenize(input.description ?? '')

  // The logo's "voice": hue from the highest-weight saturated color, plus
  // the runner-up saturated hues for multi-color marks.
  const sortedByWeight = [...palette].sort((a, b) => (b.weight ?? 0) - (a.weight ?? 0))
  const saturated = sortedByWeight.filter((p) => saturation(p.hex) > 0.15)
  const logoHueSource = saturated[0] ?? sortedByWeight[0]
  const logoHue = logoHueSource ? hue(logoHueSource.hex) : null
  const logoHues = saturated
    .slice(0, 3)
    .map((p) => hue(p.hex))
    .filter((h): h is number => h !== null)
  const logoLight = sortedByWeight.length
    ? sortedByWeight.slice(0, 3).reduce((acc, p) => acc + luminance(p.hex), 0) /
      Math.min(3, sortedByWeight.length)
    : 1
  const logoDark = logoLight < 0.35

  const affinity = INDUSTRY_AFFINITY[input.industry] ?? INDUSTRY_AFFINITY.other
  const matchedHints = STYLE_HINTS.filter((h) => h.re.test(styleText))

  const typeSignals: Array<{ re: RegExp; test: (t: TemplateMeta) => boolean; reason: string }> = [
    {
      re: /serif|editorial/i,
      test: (t) => /serif/i.test(t.typography.display?.family ?? '') || /serif/i.test(t.typography.body?.family ?? ''),
      reason: 'editorial type culture fits your mark',
    },
    {
      re: /mono|terminal|technical|code/i,
      test: (t) => /mono/i.test(t.typography.display?.stack ?? '') || /mono/i.test(t.typography.body?.stack ?? ''),
      reason: 'monospace culture matches your technical mood',
    },
    {
      re: /uppercase|monumental|industrial|bold/i,
      test: (t) => !!t.typography.display?.uppercase,
      reason: 'uppercase display voice, same as your brand',
    },
  ]
  const matchedTypeSignals = typeSignals.filter((s) => s.re.test(styleText))

  const scored = templates.map((t) => {
    let score = 0
    const reasons: string[] = []
    const addReason = (text: string) => {
      if (!reasons.includes(text) && reasons.length < 3) reasons.push(text)
    }

    // 1. Industry tiering: exact category beats loose affinity.
    if (t.category === input.industry) {
      score += 40
      addReason(`built for ${t.categoryLabel.toLowerCase()}`)
    } else if (affinity.includes(t.category)) {
      score += 16
      addReason(`built for ${t.categoryLabel.toLowerCase()}`)
    }

    // 2. Hue kinship between the logo's lead color and the template's
    //    action colors (primary first, accent as fallback).
    let bestHueDistance: number | null = null
    for (const anchor of [t.colors.primary, t.colors.accent]) {
      const tHue = hue(anchor)
      if (logoHue === null || tHue === null) continue
      const d = hueDistance(logoHue, tHue)
      bestHueDistance = bestHueDistance === null ? d : Math.min(bestHueDistance, d)
    }
    if (bestHueDistance !== null) {
      if (bestHueDistance <= 25) {
        score += 22
        addReason('primary hue sits right next to your logo color')
      } else if (bestHueDistance <= 70) {
        score += 10
        addReason('color family is in harmony with your logo')
      }
    }

    // 3. Palette overlap: how many of the logo's distinct hues also live
    //    in the template's own swatch strip (multi-color marks reward
    //    richer systems).
    const templateHues = [...new Set([t.colors.primary, t.colors.accent, ...t.colors.swatches])]
      .map((hex) => hue(hex))
      .filter((h): h is number => h !== null)
    if (logoHues.length >= 2 && templateHues.length) {
      let shared = 0
      for (const lh of logoHues) {
        if (templateHues.some((th) => hueDistance(lh, th) <= 40)) shared++
      }
      shared = Math.min(shared, 3)
      if (shared >= 2) {
        score += shared * 5
        addReason(`shares ${shared} palette colors with your logo`)
      }
    }

    // 4. Surface polarity harmony: a light logo wants a light canvas to
    //    sit in the gallery preview, and vice versa - subtle nudge only.
    if ((logoDark && t.dark) || (!logoDark && !t.dark)) {
      score += 8
    }

    // 5. Style-tag overlap with curated hint lists.
    for (const hint of matchedHints) {
      if (hint.slugs.includes(t.slug)) {
        score += 18
        addReason(hint.reason)
        break
      }
    }

    // 6. Keyword match: the project's own description vs the template's
    //    copy ("payments" hits fintech taglines, "dashboard" hits SaaS).
    if (keywords.length) {
      const haystack = `${t.name} ${t.tagline} ${t.description} ${t.categoryLabel}`.toLowerCase()
      const hits = keywords.filter((w) => haystack.includes(w))
      if (hits.length) {
        score += Math.min(21, hits.length * 7)
        addReason(`fits your "${hits[0]}" brief`)
      }
    }

    // 7. Type culture: mood words vs the template's typography.
    for (const signal of matchedTypeSignals) {
      if (signal.test(t)) {
        score += 8
        addReason(signal.reason)
        break
      }
    }

    // 8. Popularity nudge from real install counts (+ tiebreak data).
    const installs = stats[t.slug]?.installs ?? 0
    score += Math.min(5, Math.floor(installs / 100))

    return { slug: t.slug, score, reasons, installs }
  })

  scored.sort(
    (a, b) => b.score - a.score || b.installs - a.installs || a.slug.localeCompare(b.slug)
  )
  return scored.slice(0, limit).map(({ slug, score, reasons }) => ({ slug, score, reasons }))
}
