// ============================================================
// fetch-template-logos.mjs - one-shot pipeline that attaches the
// OFFICIAL brand mark to every template in the library.
//
//   1. Simple Icons (npm package via jsDelivr) - official single-path
//      brand marks. Stored WITHOUT fill so the UI tints them via CSS
//      mask to any surface color.
//   2. Google favicon service (sz=128) - official app icon for brands
//      Simple Icons does not carry (removed for trademark or too new).
//   3. Nothing found - no logo field; the UI renders a typographic
//      monogram tile instead.
//
// Patches src/data/templates/index.json in place:
//   logo      "/templates/logos/{slug}.svg" | ".png" | undefined
//   logoKind  "svg" (monochrome, tintable) | "png" (full-color icon)
//   logoColor brand hex for the svg tint (contrast-adjusted in the UI)
//   sourceUrl canonical upstream DESIGN.md path
//   top-level: license, repoUrl
//
// Usage: node scripts/fetch-template-logos.mjs
// ============================================================

import { readFileSync, writeFileSync, mkdirSync } from 'node:fs'
import { join, resolve } from 'node:path'

const ROOT = resolve(import.meta.dirname, '..')
const DATA_PATH = join(ROOT, 'src/data/templates/index.json')
const LOGOS_DIR = join(ROOT, 'public/templates/logos')
const SI_VERSION = '13'

// ---------- our slug -> Simple Icons title (exact match) ----------
const SI_TITLE = {
  'linear.app': 'Linear',
  cal: 'Cal.com',
  'mistral.ai': null,
  'x.ai': null,
  'together.ai': null,
  'opencode.ai': null,
  voltagent: null,
  theverge: null,
  wired: null,
  aljazeera: null,
  mydealz: null,
  jobright: null,
  '1win': null,
  'dell-1996': 'Dell',
  'nintendo-2001': 'Nintendo',
  'bmw-m': 'BMW',
  oura: null,
  runwayml: null,
  lovable: null,
  superhuman: null,
  mercury: null,
  clay: null,
  cohere: null,
  kraken: null,
  nerdwallet: null,
  composio: null,
  minimax: null,
  cursor: null,
  ibm: null,
  mastercard: 'MasterCard',
}

// Favicon domains for everything Simple Icons does not carry.
const FAVICON_DOMAIN = {
  'mistral.ai': 'mistral.ai',
  'x.ai': 'x.ai',
  'together.ai': 'together.ai',
  'opencode.ai': 'opencode.ai',
  voltagent: 'voltagent.dev',
  theverge: 'theverge.com',
  wired: 'wired.com',
  aljazeera: 'aljazeera.net',
  mydealz: 'mydealz.de',
  jobright: 'jobright.ai',
  '1win': '1win.com',
  'dell-1996': 'dell.com',
  'nintendo-2001': 'nintendo.com',
  'bmw-m': 'bmw.com',
  oura: 'ouraring.com',
  runwayml: 'runwayml.com',
  lovable: 'lovable.dev',
  superhuman: 'superhuman.com',
  mercury: 'mercury.com',
  clay: 'clay.com',
  cohere: 'cohere.com',
  kraken: 'kraken.com',
  nerdwallet: 'nerdwallet.com',
  composio: 'composio.dev',
  minimax: 'minimax.io',
  cursor: 'cursor.com',
  ibm: 'ibm.com',
  // Extra safety for anything the title match misses at runtime:
  'apple': 'apple.com', 'nike': 'nike.com', 'stripe': 'stripe.com',
  '1win': '1win.com',
}

async function fetchJson(url) {
  const res = await fetch(url, { headers: { 'user-agent': 'mrdesign-template-sync' } })
  if (!res.ok) throw new Error(`${url}: HTTP ${res.status}`)
  return res.json()
}

async function fetchOk(url) {
  try {
    const res = await fetch(url, { redirect: 'follow' })
    if (!res.ok) return null
    const buf = Buffer.from(await res.arrayBuffer())
    return buf.length > 80 ? buf : null
  } catch {
    return null
  }
}

// Simple Icons filenames are slugs of the title. Handle the known
// conventions: spaces dropped, "." -> "dot", "&" -> "and", apostrophes dropped.
function siFileCandidates(title) {
  const t = title.toLowerCase()
  const base = t.replace(/[’'"]/g, '')
  const out = new Set()
  out.add(base.replace(/[^a-z0-9]/g, ''))
  out.add(base.replace(/\./g, 'dot').replace(/&/g, 'and').replace(/[^a-z0-9]/g, ''))
  out.add(base.replace(/[^a-z0-9]+/g, ''))
  return [...out].filter(Boolean)
}

async function main() {
  const index = JSON.parse(readFileSync(DATA_PATH, 'utf8'))
  mkdirSync(LOGOS_DIR, { recursive: true })

  console.log('loading simple-icons index…')
  const si = await fetchJson(`https://cdn.jsdelivr.net/npm/simple-icons@${SI_VERSION}/_data/simple-icons.json`)
  const icons = si.icons ?? si
  const byTitle = new Map(icons.map((x) => [x.title, x]))
  const byLower = new Map(icons.map((x) => [x.title.toLowerCase(), x]))
  const byAlias = new Map()
  for (const x of icons) {
    for (const a of x.aliases?.aka ?? []) byAlias.set(a.toLowerCase(), x)
  }

  let svg = 0
  let png = 0
  let none = 0
  const failures = []

  for (const t of index.templates) {
    // 1) Simple Icons by explicit override, exact title, case-insensitive
    //    title, or alias.
    let icon = null
    const forced = SI_TITLE[t.slug]
    if (forced === null) icon = null
    else if (forced) icon = byTitle.get(forced) ?? byLower.get(forced.toLowerCase())
    if (!icon) {
      const guessName = t.name.replace(/\s+/g, ' ').trim()
      icon =
        byTitle.get(guessName) ??
        byLower.get(guessName.toLowerCase()) ??
        byAlias.get(guessName.toLowerCase()) ??
        byLower.get(t.slug.toLowerCase()) ??
        byAlias.get(t.slug.toLowerCase())
    }

    if (icon) {
      let saved = false
      for (const file of siFileCandidates(icon.title)) {
        const buf = await fetchOk(`https://cdn.jsdelivr.net/npm/simple-icons@${SI_VERSION}/icons/${file}.svg`)
        if (buf) {
          writeFileSync(join(LOGOS_DIR, `${t.slug}.svg`), buf)
          t.logo = `/templates/logos/${t.slug}.svg`
          t.logoKind = 'svg'
          t.logoColor = `#${icon.hex}`
          saved = true
          svg++
          break
        }
      }
      if (saved) continue
    }

    // 2) Google favicon (official app icon) for brands SI does not carry.
    const domain = FAVICON_DOMAIN[t.slug] ?? `${t.slug}.com`
    const buf = await fetchOk(`https://www.google.com/s2/favicons?domain=${domain}&sz=128`)
    if (buf) {
      writeFileSync(join(LOGOS_DIR, `${t.slug}.png`), buf)
      t.logo = `/templates/logos/${t.slug}.png`
      t.logoKind = 'png'
      delete t.logoColor
      png++
      continue
    }

    // 3) No mark found - the UI falls back to a typographic monogram.
    delete t.logo
    delete t.logoKind
    delete t.logoColor
    none++
    failures.push(t.slug)
  }

  // Provenance metadata (top level) + canonical upstream file URL per brand.
  index.license = 'MIT'
  index.repoUrl = 'https://github.com/VoltAgent/awesome-design-md'
  for (const t of index.templates) {
    t.sourceUrl = `https://github.com/VoltAgent/awesome-design-md/blob/main/design-md/${t.slug}/DESIGN.md`
  }

  writeFileSync(DATA_PATH, JSON.stringify(index, null, 2))
  console.log(`svg (simple-icons): ${svg}`)
  console.log(`png (favicon): ${png}`)
  console.log(`no mark: ${none}${failures.length ? ' -> ' + failures.join(', ') : ''}`)
  console.log('index.json patched.')
}

main().catch((err) => {
  console.error(err)
  process.exitCode = 1
})
