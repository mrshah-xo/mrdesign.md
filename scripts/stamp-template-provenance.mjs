// ============================================================
// stamp-template-provenance.mjs - adds the agent-readable source
// clue to every template DESIGN.md.
//
// The corpus stays byte-exact upstream VoltAgent/awesome-design-md
// content; the ONLY addition is one HTML comment:
//   - HTML comments never render, so the file reads identically
//   - an AI agent that receives the file (download, curl, applied
//     into a project) can identify exactly where it came from
//
// Placement: AFTER the YAML frontmatter block when one exists, so
// `---` stays the first line and frontmatter parsers keep working;
// otherwise at the very top. Idempotent: already-stamped files are
// skipped.
//
// Usage: node scripts/stamp-template-provenance.mjs
// ============================================================

import { readFileSync, writeFileSync, readdirSync } from 'node:fs'
import { join, resolve } from 'node:path'

const ROOT = resolve(import.meta.dirname, '..')
const DIR = join(ROOT, 'public/templates')
const REPO = 'VoltAgent/awesome-design-md'

export function provenanceComment(slug) {
  return (
    `<!-- PROVENANCE: exact DESIGN.md mirrored from ${REPO} (MIT) at ` +
    `design-md/${slug}/DESIGN.md - canonical source: ` +
    `https://github.com/${REPO}/blob/main/design-md/${slug}/DESIGN.md ` +
    `- distributed by the MrDesign.md template library -->`
  )
}

/** Idempotently stamp one raw DESIGN.md string. */
export function stampProvenance(slug, raw) {
  const comment = provenanceComment(slug)
  if (raw.includes('PROVENANCE:')) return raw // already stamped
  const fm = /^---\r?\n[\s\S]*?\r?\n---(\r?\n)/.exec(raw)
  if (!fm) return `${comment}\n${raw}`
  const end = fm.index + fm[0].length
  return `${raw.slice(0, end)}${comment}\n${raw.slice(end)}`
}

function main() {
  const files = readdirSync(DIR).filter((f) => f.endsWith('.md'))
  let stamped = 0
  let skipped = 0
  for (const f of files) {
    const slug = f.replace(/\.md$/, '')
    const path = join(DIR, f)
    const raw = readFileSync(path, 'utf8')
    const next = stampProvenance(slug, raw)
    if (next !== raw) {
      writeFileSync(path, next)
      stamped++
    } else {
      skipped++
    }
  }
  console.log(`stamped: ${stamped}, already ok: ${skipped}, total: ${files.length}`)
}

// Run directly (not when imported by the build script).
if (import.meta.url === `file://${process.argv[1]}`) main()
