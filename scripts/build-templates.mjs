// ============================================================
// build-templates.mjs - one-shot pipeline that turns the cloned
// VoltAgent/awesome-design-md repo into the MrDesign template
// library:
//   src/data/templates/index.json   normalized metadata (categories,
//                                   colors, type, radius, picks)
//   public/templates/{slug}.md      raw DESIGN.md (agent downloads)
//
// Usage: node scripts/build-templates.mjs [repoPath]
// Default repoPath: /home/z/research/awesome-design-md
//
// The script is committed for provenance; its OUTPUT is committed
// too, so the app never needs the upstream repo at runtime.
// Follow-ups after a rebuild:
//   node scripts/fetch-template-logos.mjs   (refresh brand marks)
// Every written DESIGN.md carries the agent-readable provenance
// comment (see stamp-template-provenance.mjs); logo/sourceUrl fields
// are carried over from an existing index.json so a rebuild never
// wipes them.
// ============================================================

import { readFileSync, writeFileSync, mkdirSync, readdirSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { stampProvenance } from './stamp-template-provenance.mjs'

const REPO = resolve(process.argv[2] ?? '/home/z/research/awesome-design-md')
const OUT_DATA = resolve('src/data/templates')
const OUT_PUBLIC = resolve('public/templates')

// ---------- tiny YAML subset parser ----------
// Handles exactly what the upstream frontmatter uses: flat maps of
// scalar values, one nested map level (typography styles), block
// scalars (description: |). Not a general YAML parser - by design.

function parseFrontmatter(text) {
  const m = /^---\r?\n([\s\S]*?)\r?\n---/.exec(text)
  if (!m) return null
  const lines = m[1].split(/\r?\n/)
  const doc = {}
  let i = 0
  while (i < lines.length) {
    const line = lines[i]
    if (!line.trim() || line.trim().startsWith('#')) { i++; continue }
    const top = /^([A-Za-z0-9_-]+):\s*(.*)$/.exec(line)
    if (!top) { i++; continue }
    const [, key, inline] = top
    if (inline === '|' || inline === '|-' || inline === '>') {
      // block scalar - collect more-indented lines
      const buf = []
      i++
      while (i < lines.length && (lines[i].startsWith('  ') || !lines[i].trim())) {
        buf.push(lines[i].replace(/^ {2}/, ''))
        i++
      }
      doc[key] = buf.join('\n').trim()
      continue
    }
    if (inline === '') {
      // nested map - one or two levels deep
      const map = {}
      i++
      let childKey = null
      while (i < lines.length) {
        const l = lines[i]
        if (!l.trim()) { i++; continue }
        const indent = l.length - l.trimStart().length
        if (indent < 2) break
        const child = /^([A-Za-z0-9_ -]+):\s*(.*)$/.exec(l.trim())
        if (!child) { i++; continue }
        if (indent <= 2) {
          childKey = child[1].trim()
          if (child[2] === '' ) { map[childKey] = {}; }
          else map[childKey] = unquote(child[2])
        } else {
          if (childKey && typeof map[childKey] === 'object') {
            map[childKey][child[1].trim()] = unquote(child[2])
          }
        }
        i++
      }
      doc[key] = map
      continue
    }
    doc[key] = unquote(inline)
    i++
  }
  return doc
}

function unquote(v) {
  const t = v.trim()
  if (/^".*"$/.test(t) || /^'.*'$/.test(t)) return t.slice(1, -1)
  return t
}

// ---------- color math ----------
function hexToRgb(hex) {
  const m = /^#?([0-9A-Fa-f]{6})$/.exec(hex)
  if (!m) return null
  const n = parseInt(m[1], 16)
  return { r: (n >> 16) & 255, g: (n >> 8) & 255, b: n & 255 }
}
function luminance(hex) {
  const c = hexToRgb(hex)
  if (!c) return 1
  const f = (v) => { const s = v / 255; return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4 }
  return 0.2126 * f(c.r) + 0.7152 * f(c.g) + 0.0722 * f(c.b)
}
function saturation(hex) {
  const c = hexToRgb(hex)
  if (!c) return 0
  const max = Math.max(c.r, c.g, c.b), min = Math.min(c.r, c.g, c.b)
  if (max === 0) return 0
  return (max - min) / max
}

// ---------- README category parsing ----------
function parseReadmeCategories() {
  const md = readFileSync(join(REPO, 'README.md'), 'utf8')
  const categories = []
  let current = null
  for (const line of md.split(/\r?\n/)) {
    const h = /^### (.+)$/.exec(line)
    if (h) {
      current = { label: h[1].trim(), items: [] }
      categories.push(current)
      continue
    }
    if (!current) continue
    const b = /^- \[\*\*(.+?)\*\*\]\(https:\/\/getdesign\.md\/(.+?)\/design-md\)\s*-\s*(.+)$/.exec(line)
    if (b) current.items.push({ name: b[1].trim(), slug: b[2].trim(), tagline: b[3].trim() })
  }
  return categories
}

const catId = (label) =>
  ({ 'AI & LLM Platforms': 'ai', 'Developer Tools & IDEs': 'devtools', 'Backend, Database & DevOps': 'backend',
     'Productivity & SaaS': 'saas', 'Design & Creative Tools': 'design', 'Fintech & Crypto': 'fintech',
     'E-commerce & Retail': 'ecommerce', 'Media & Consumer Tech': 'consumer', 'Automotive': 'automotive',
     'Retro Web · DESIGN.md Nostalgia': 'retro' }[label] ||
    label.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, ''))

// Folders absent from the README's category sections, mapped by hand.
const MANUAL_CATEGORY = {
  slack: { id: 'saas', label: 'Productivity & SaaS' },
}

// Curated "best for" shortlists shown as recommendation rows in the gallery.
const BEST_FOR = {
  'SaaS & dashboards': { id: 'saas', slugs: ['linear.app', 'cal', 'notion', 'vercel', 'resend'] },
  'E-commerce': { id: 'ecommerce', slugs: ['nike', 'shopify', 'airbnb', 'starbucks'] },
  'User-focused products': { id: 'consumer', slugs: ['apple', 'spotify', 'oura', 'pinterest', 'uber'] },
  'Fintech & trust': { id: 'fintech', slugs: ['stripe', 'mercury', 'wise', 'coinbase'] },
  'Developer tools': { id: 'devtools', slugs: ['cursor', 'raycast', 'supabase', 'warp'] },
}

// ---------- typography helpers ----------
const FONT_ALIAS = [
  [ /futura/i, "'Futura', 'Futura PT', 'Century Gothic', 'Jost', sans-serif" ],
  [ /helvetica/i, "'Helvetica Neue', Helvetica, Arial, sans-serif" ],
  [ /sohne|soehne/i, "'Inter', 'Sohne', 'Helvetica Neue', sans-serif" ],
  [ /sf pro|san francisco|-apple/i, "-apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif" ],
  [ /geist/i, "'Geist', 'Inter', system-ui, sans-serif" ],
  [ /circular/i, "'Circular', 'Avenir Next', 'Futura', system-ui, sans-serif" ],
  [ /ibm plex/i, "'IBM Plex Sans', 'Helvetica Neue', sans-serif" ],
  [ /poppins|circular|sofia/i, "'Poppins', 'Inter', sans-serif" ],
  [ /inter\b/i, "'Inter', system-ui, sans-serif" ],
  [ /roboto/i, "'Roboto', 'Inter', sans-serif" ],
  [ /open sans/i, "'Open Sans', 'Inter', sans-serif" ],
  [ /garamond|playfair|times|georgia|editorial serif|serif display/i, "Georgia, 'Times New Roman', serif" ],
  [ /mono/i, "ui-monospace, 'SF Mono', 'Cascadia Mono', Menlo, monospace" ],
]
function fontStack(family) {
  if (!family) return 'system-ui, sans-serif'
  for (const [re, stack] of FONT_ALIAS) if (re.test(family)) return stack
  return /serif/i.test(family) && !/sans/i.test(family)
    ? "Georgia, 'Times New Roman', serif"
    : "system-ui, 'Segoe UI', sans-serif"
}
function normTracking(v) {
  if (v == null || v === '0' || v === 0) return '0'
  const s = String(v).trim()
  if (/^-?[\d.]+%$/.test(s)) { const n = parseFloat(s); return `${(n / 100).toFixed(3)}em` }
  if (/^-?[\d.]+$/.test(s)) return `${s}px`
  return s
}

// pick the display style (largest font, display-ish name preferred)
function pickDisplay(typ) {
  if (!typ || typeof typ !== 'object') return null
  const entries = Object.entries(typ).filter(([, v]) => v && typeof v === 'object')
  if (!entries.length) return null
  const score = ([k, v]) => {
    const size = parseFloat(v.fontSize) || 0
    let s = size
    if (/display|hero|mega|campaign|banner|headline/i.test(k)) s += 60
    if (/body|caption|small|label|button/i.test(k)) s -= 40
    return s
  }
  const [key, v] = entries.sort((a, b) => score(b) - score(a))[0]
  return {
    role: key,
    family: String(v.fontFamily || ''),
    stack: fontStack(String(v.fontFamily || '')),
    weight: parseInt(v.fontWeight) || 700,
    tracking: normTracking(v.letterSpacing),
    uppercase: /uppercase/i.test(String(v.textTransform || '')),
    size: Math.round(parseFloat(v.fontSize) || 64),
  }
}
function pickBody(typ) {
  if (!typ || typeof typ !== 'object') return null
  const entries = Object.entries(typ).filter(([, v]) => v && typeof v === 'object')
  if (!entries.length) return null
  const score = ([k, v]) => {
    const size = parseFloat(v.fontSize) || 99
    let s = -size
    if (/body|paragraph|regular|ui|text/i.test(k)) s += 100
    if (/display|mega|banner|caption|small/i.test(k)) s -= 30
    return s
  }
  const [key, v] = entries.sort((a, b) => score(b) - score(a))[0]
  return {
    role: key,
    family: String(v.fontFamily || ''),
    stack: fontStack(String(v.fontFamily || '')),
    lineHeight: String(v.lineHeight || '1.6'),
  }
}

// ---------- colors normalization ----------
const BG_KEYS = ['canvas', 'background', 'surface', 'page', 'paper', 'canvas-soft', 'off-white', 'cream', 'app-background']
const FG_KEYS = ['ink', 'foreground', 'text', 'on-canvas', 'heading', 'charcoal', 'text-primary', 'ink-secondary']
const PRIMARY_KEYS = ['primary', 'action', 'accent', 'brand', 'cta', 'interactive', 'primary-action']

function normalizeColors(colors, polarityHint) {
  const entries = Object.entries(colors || {}).filter(([, v]) => /^#?[0-9A-Fa-f]{6}$/.test(String(v).trim()))
  const map = new Map(entries.map(([k, v]) => [k.toLowerCase(), String(v).trim().startsWith('#') ? String(v).trim() : `#${String(v).trim()}`]))
  if (!map.size) return null
  const pick = (keys) => { for (const k of keys) { if (map.has(k)) return map.get(k) } return null }
  const bySat = [...map.entries()].sort((a, b) => saturation(b[1]) - saturation(a[1]))
  const byLight = [...map.entries()].sort((a, b) => luminance(a[1]) - luminance(b[1]))
  const neutrals = [...map.entries()].filter(([, h]) => saturation(h) < 0.26)
  const darkNeutrals = neutrals.filter(([, h]) => luminance(h) < 0.35).length
  const lightNeutrals = neutrals.length - darkNeutrals
  const majorityDark = neutrals.length >= 2 && darkNeutrals > lightNeutrals
  const darkBias = polarityHint === 'dark' || (!polarityHint && !pick(BG_KEYS) && majorityDark)
  let bg = pick(BG_KEYS)
  let fg = pick(FG_KEYS)
  let primary = pick(PRIMARY_KEYS)
  // A dark-first tagline overrides a light key pick: prefer keys whose NAME
  // carries the dark surface (surface-night, surface-canvas-dark, ink-deep...).
  if (darkBias && bg && luminance(bg) > 0.5) {
    const namedDark = [...map.entries()].find(([k, h]) => /(surface|canvas|bg|background|night|void|carbon)/.test(k) && luminance(h) < 0.35)
    bg = namedDark ? namedDark[1] : (neutrals.length ? [...neutrals].sort((a, b) => luminance(a[1]) - luminance(b[1]))[0][1] : byLight[0][1])
  }
  if (!bg) {
    const pool = neutrals.length ? neutrals : [...map.entries()]
    const sorted = [...pool].sort((a, b) => luminance(a[1]) - luminance(b[1]))
    bg = darkBias ? sorted[0][1] : sorted[sorted.length - 1][1]
  }
  // Foreground must contrast the background; key semantics lose to contrast.
  if (!fg || Math.abs(luminance(fg) - luminance(bg)) < 0.15) {
    const pool = neutrals.length ? neutrals : [...map.entries()]
    fg = [...pool].sort((a, b) => Math.abs(luminance(b[1]) - luminance(bg)) - Math.abs(luminance(a[1]) - luminance(bg)))[0][1]
  }
  // Primary must stay legible on the chosen surface. On a near-monochrome
  // system (Shopify's dark canvas, Runway's pure black pills) the foreground
  // color becomes the CTA color - the brand's own monochrome behavior.
  if (!primary || Math.abs(luminance(primary) - luminance(bg)) < 0.15) {
    const sat = bySat.filter(([, h]) => saturation(h) > 0.15 && Math.abs(luminance(h) - luminance(bg)) > 0.15)
    const best = sat.sort((a, b) => Math.abs(luminance(b[1]) - luminance(bg)) - Math.abs(luminance(a[1]) - luminance(bg)))[0]
    primary = best ? best[1] : fg
  }
  // swatch strip: dedupe, saturated first
  const swatches = []
  for (const [, hex] of [...map.entries()].sort((a, b) => saturation(b[1]) - saturation(a[1]))) {
    if (!swatches.some((s) => s.toLowerCase() === hex.toLowerCase())) swatches.push(hex)
    if (swatches.length >= 10) break
  }
  return { bg, fg, primary, accent: bySat.length ? bySat[0][1] : primary, swatches }
}

/** Display-style fallback for prose-only files: derive from the description. */
function fallbackDisplay(description, dark) {
  const text = description || ''
  const serif = /serif|garamond|times|editorial type|broadsheet/i.test(text)
  const mono = /monospace|mono font|terminal/i.test(text)
  return {
    role: 'display',
    family: serif ? 'editorial serif' : mono ? 'monospace display' : 'grotesque display',
    stack: mono ? "ui-monospace, 'SF Mono', Menlo, monospace" : serif ? "Georgia, 'Times New Roman', serif" : "system-ui, 'Segoe UI', sans-serif",
    weight: /light|thin|weight-300|300 \(/i.test(text) ? 300 : 800,
    tracking: /negative|tight|condensed/i.test(text) ? '-0.03em' : /uppercase|monumental/i.test(text) ? '0.01em' : '0',
    uppercase: /uppercase|monumental/i.test(text),
    size: 72,
  }
}

// ---------- prose fallback (no frontmatter files) ----------
function parseProse(text) {
  const hexes = [...text.matchAll(/#[0-9A-Fa-f]{6}\b/g)].map((m) => m[0])
  const uniq = [...new Set(hexes)]
  const para = /##\s*1\.[^\n]*\n+([^\n]+)/.exec(text)
  const description = para ? para[1].slice(0, 600) : text.replace(/^#.*$/m, '').trim().split('\n\n')[0].slice(0, 600)
  return { description, hexes: uniq }
}

// ---------- main ----------
const categories = parseReadmeCategories()
mkdirSync(OUT_DATA, { recursive: true })
mkdirSync(OUT_PUBLIC, { recursive: true })

// Existing logo fields survive a rebuild (fetch-template-logos.mjs owns them).
let previousTemplates = []
try {
  previousTemplates = JSON.parse(readFileSync(join(OUT_DATA, 'index.json'), 'utf8')).templates ?? []
} catch {
  /* first build - nothing to carry over */
}
const logoBySlug = new Map(previousTemplates.filter((t) => t.logo).map((t) => [t.slug, t]))

const templates = []
const catOf = {}
for (const c of categories) {
  for (const item of c.items) catOf[item.slug] = { id: catId(c.label), label: c.label }
}

const folders = readdirSync(join(REPO, 'design-md')).sort()
const missingCategory = []

for (const slug of folders) {
  const mdPath = join(REPO, 'design-md', slug, 'DESIGN.md')
  let raw
  try { raw = readFileSync(mdPath, 'utf8') } catch { continue }
  const meta = catOf[slug] || MANUAL_CATEGORY[slug]
  if (!meta) missingCategory.push(slug)
  const fm = parseFrontmatter(raw)
  const readmeItem = Object.values(categories).flatMap((c) => c.items).find((i) => i.slug === slug)

  let description = fm?.description || ''
  const proseHexes = fm?.colors ? [] : parseProse(raw).hexes
  const proseMap = () => Object.fromEntries(proseHexes.slice(0, 24).map((h, i) => [`hex-${i}`, h]))
  let colors = normalizeColors(fm?.colors || proseMap())
  if (!description) description = parseProse(raw).description
  const tagline = readmeItem?.tagline || description.split(/[.!?]/)[0]?.slice(0, 140) || ''
  // Polarity signal from the human-written one-liner + description lead.
  const polarity = /dark/i.test(tagline) ? 'dark' : /light|white|paper|bright/i.test(tagline) ? 'light' : null
  if (polarity) {
    const recolor = normalizeColors(fm?.colors || proseMap(), polarity) || colors
    if (recolor) colors = recolor
  }
  const display = pickDisplay(fm?.typography) || fallbackDisplay(description || tagline, false)
  const body = pickBody(fm?.typography)
  // No usable hexes anywhere (rare prose file): a monochrome fallback keeps
  // the preview and the gallery card alive.
  if (!colors) {
    const dark = polarity === 'dark'
    colors = {
      bg: dark ? '#0b0b0c' : '#ffffff',
      fg: dark ? '#fafafa' : '#111111',
      primary: dark ? '#fafafa' : '#111111',
      accent: dark ? '#fafafa' : '#111111',
      swatches: [],
    }
  }
  const rounded = {}
  for (const [k, v] of Object.entries(fm?.rounded || {})) rounded[k] = String(v)

  templates.push({
    slug,
    name: readmeItem?.name || slug,
    category: meta?.id || 'more',
    categoryLabel: meta?.label || 'More',
    tagline,
    description: (description || tagline).replace(/\s*\{colors\.[a-z0-9-]+\}/gi, '').slice(0, 900),
    dark: luminance(colors.bg) < 0.35,
    colors,
    typography: { display, body },
    radius: rounded,
    sourceUrl: `https://github.com/VoltAgent/awesome-design-md/blob/main/design-md/${slug}/DESIGN.md`,
  })

  writeFileSync(join(OUT_PUBLIC, `${slug}.md`), stampProvenance(slug, raw))
}

const usedCats = [...new Set(templates.map((t) => t.category))]
const categoriesOut = [...new Set(categories.map((c) => ({ id: catId(c.label), label: c.label })))]
  .filter((c) => usedCats.includes(c.id))
  .map((c) => ({ ...c, count: templates.filter((t) => t.category === c.id).length }))

const index = {
  generatedAt: new Date().toISOString(),
  source: 'VoltAgent/awesome-design-md (130k stars) - independent design-system analyses',
  license: 'MIT',
  repoUrl: 'https://github.com/VoltAgent/awesome-design-md',
  categories: categoriesOut,
  bestFor: BEST_FOR,
  templates,
}
// Carry over brand-mark fields fetched by fetch-template-logos.mjs.
for (const t of templates) {
  const prev = logoBySlug.get(t.slug)
  if (prev) {
    t.logo = prev.logo
    t.logoKind = prev.logoKind
    if (prev.logoColor) t.logoColor = prev.logoColor
  }
}
writeFileSync(join(OUT_DATA, 'index.json'), JSON.stringify(index, null, 2))

console.log(`templates: ${templates.length}`)
console.log(`categories: ${categoriesOut.map((c) => `${c.label}(${c.count})`).join(', ')}`)
if (missingCategory.length) console.log('missing category mapping:', missingCategory.join(', '))
const noColors = templates.filter((t) => !t.colors).map((t) => t.slug)
if (noColors.length) console.log('no colors:', noColors.join(', '))
console.log(`index size: ${(readFileSync(join(OUT_DATA, 'index.json')).length / 1024).toFixed(0)}KB`)
