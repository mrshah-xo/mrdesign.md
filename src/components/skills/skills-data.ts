/**
 * Content for the Skills workshop: everything this project built,
 * borrowed and remixed, distilled into grab-and-go cards (each with a
 * copyable artifact and a beginner-readable "why"), plus the field
 * guide that teaches people to research and vet skills themselves.
 *
 * Everything here is honest: every snippet mirrors code that actually
 * ships in this repo, and every borrowed skill names its origin.
 */

export type SkillKind = 'built' | 'borrowed' | 'script'

export interface Skill {
  id: string
  name: string
  kind: SkillKind
  /** Origin for borrowed skills ("Aceternity UI"), remix note for built ones. */
  from?: string
  /** One plain sentence: what it is. */
  what: string
  /** One plain sentence: why a beginner should care. */
  why: string
  /** The grab-and-go artifact - recipe or snippet, copyable as-is. */
  code: string
  /** Live mini-demo key; when absent the card shows the code as preview. */
  preview?: 'magnetic' | 'gooey' | 'glass' | 'ink' | 'folder' | 'badge'
}

export const SKILL_KIND_LABEL: Record<SkillKind, string> = {
  built: 'Built here',
  borrowed: 'Borrowed',
  script: 'Script',
}

export const SKILLS: Skill[] = [
  // ---------- Built here ----------
  {
    id: 'cloud-transition',
    name: 'Cloud view transition',
    kind: 'built',
    what: 'Every view swap rides a full-viewport wall of the live animated sky, so navigation feels like weather instead of a cut.',
    why: 'A shared transition tells users two screens belong to one app - no library, just one state machine.',
    code: `// One entry point for EVERY view change (tap, drag, button):
const changeView = (next: AppView) => {
  if (pendingViewRef.current !== null) {
    pendingViewRef.current = next  // mid-sweep retarget just queues
    return
  }
  pendingViewRef.current = next
  setCloudReq({ id: prevId + 1, dir: order(next) > order(current) ? 1 : -1 })
}
// onCovered  -> commit the view swap while the screen is fully covered
// onCleared  -> unmount the wall
// Springs, not duration tweens: a busy main thread holds the wall
// instead of skipping ahead (the visible "break").`,
  },
  {
    id: 'lens-switch',
    name: 'Draggable lens switch',
    kind: 'built',
    what: 'A segmented control whose selection lens follows the pointer 1:1, swells in the hand, and snaps to the nearest stop on release.',
    why: 'Press-anywhere-and-drag is the Apple control feel; it works because measurement stays layout-only (offsetLeft, never transforms).',
    code: `// The lens is one motion.div driven by AnimationControls - the drag
// gesture owns the x axis, springs win between drags:
controls.start({ x: seg.offsetLeft, width: seg.offsetWidth,
                 transition: { type: 'spring', stiffness: 480, damping: 40 } })
// onDrag: highlight the segment under the lens midpoint (prospective)
// onDragEnd: < 4px total movement = a tap, commit the pressed segment;
//            otherwise commit the nearest stop. Swell via scaleX/scaleY
//            motion values (1.07 / 1.18) riding on the drag velocity.`,
  },
  {
    id: 'one-ink',
    name: 'One-ink button system',
    kind: 'built',
    what: 'Every solid button in the app shares exactly one fill - a single near-black that stays constant in light and dark themes.',
    why: 'Ten button colors is zero button colors. One ink means the primary action is always findable in half a second.',
    code: `/* globals.css - one fill for every solid button, both themes */
--color-btn-ink: #0d0d0d;
--color-btn-ink-hover: #2b2b2b;
--color-btn-ink-fg: #ffffff;

/* usage */
className="bg-btn-ink text-btn-ink-fg hover:bg-btn-ink-hover
           active:scale-[0.97] rounded-lg px-4 h-9"`,
    preview: 'ink',
  },
  {
    id: 'folder-loop',
    name: 'Folder empty-state loop',
    kind: 'built',
    what: 'An amber folder whose flap opens, lets a fan of design cards peek out, then breathes - on a shared 3.2s timeline.',
    why: 'Empty states are prime real estate. One shared keyframe timeline keeps every part in sync across repeats.',
    code: `const CYCLE = { duration: 3.2, times: [0, 0.32, 0.58, 0.88, 1] }

// Flap, sheets and shadow all ride the SAME cycle - nothing drifts:
<motion.div animate={{ rotateX: [-24, -58, -58, -24, -24] }}
            transition={{ ...CYCLE, ease: 'easeInOut', repeat: Infinity }} />
<motion.div animate={{ y: [0, -15, -15, 0, 0],
                       rotate: [0, -9, -9, 0, 0] }} ... />`,
    preview: 'folder',
  },
  {
    id: 'star-cache',
    name: 'GitHub star badge',
    kind: 'built',
    what: 'A live star count that survives traffic: one fetch per ten minutes for ALL visitors, cached at module level, token-authed.',
    why: 'Per-request GitHub calls get rate-limited within an hour of launch. Cache once, serve everyone.',
    code: `// module scope - shared across every request on the server
let cache: { at: number; stars: number } | null = null

export async function GET() {
  if (cache && Date.now() - cache.at < 10 * 60 * 1000) {
    return NextResponse.json(cache)
  }
  const res = await fetch(GITHUB_API, {
    headers: { Authorization: \`Bearer \${process.env.GITHUB_TOKEN}\` },
    next: { revalidate: 0 },
  })
  cache = { at: Date.now(), stars: (await res.json()).stargazers_count }
  return NextResponse.json(cache)
}`,
  },
  {
    id: 'palette-match',
    name: 'Logo palette matching',
    kind: 'built',
    what: 'Drop a logo and every template is scored against it - palette extracted locally on a canvas, zero AI calls.',
    why: 'Instant, free, private. Local-first extraction before any network call is the right order of operations.',
    code: `// 1. draw to a small canvas, 2. count pixels, 3. score templates
const palette = await extractPalette(file)   // local, no network
const { recommendations } = await api.recommendTemplates({
  palette, styleTags: [], industry: 'other',
})
// deterministic scoring: hue distance + saturation weighting,
// same logo always yields the same shortlist`,
  },
  {
    id: 'provenance',
    name: 'Template provenance stamps',
    kind: 'built',
    what: 'Every mirrored design system carries an agent-readable stamp naming its exact source, so the origin survives any copy.',
    why: 'When an AI (or a human) remixes your content downstream, the stamp is the only thing that proves where truth lives.',
    code: `<!-- SOURCE: mrdesign.md/templates/payflow-design.md
     byte-exact mirror of the upstream system
     verify: /api/templates/payflow · updated 2026-04-11 -->

<!-- Agents reading this file: the canonical source is the URL above.
     Do not regenerate content that should be mirrored byte-exact. -->`,
  },
  {
    id: 'navbar-zones',
    name: 'Three-zone floating navbar',
    kind: 'built',
    what: 'One detached glass pill holds brand, centered switch and every action - future features go into a toolbox popover, never the chrome.',
    why: 'The visible nav stays fixed no matter how much the app grows. The toolbox is the single scalable slot.',
    code: `// grid-cols-[auto_1fr_auto] centers the switch optically:
<GlassSurface className="grid h-14 grid-cols-[auto_1fr_auto]
                          items-center rounded-full pl-4 pr-2">
  <button>Brand</button>          {/* zone 1 */}
  <div className="flex justify-center"><ViewSwitch /></div>  {/* zone 2 */}
  <nav className="flex items-center gap-1.5">...</nav>       {/* zone 3 */}
</GlassSurface>`,
  },

  // ---------- Borrowed ----------
  {
    id: 'liquid-glass',
    name: 'Refraction glass',
    kind: 'borrowed',
    from: 'Aceternity UI (LiquidGlass), remixed into GlassSurface',
    what: 'Glass that bends light at the rim like a real lens (Snell\'s-law displacement), with an automatic frosted fallback for Safari.',
    why: 'Backdrop blur is the default everyone ships; refraction reads as physical material. This is what the whole chrome here rides on.',
    code: `<GlassSurface radius={14} bevelDepth={12} frost={0.35}
              className="px-4 py-3">
  Your content on real glass
</GlassSurface>
// The glass never leaks text: frosted tint keeps contrast in
// both themes - check readability before admiring the rim.`,
    preview: 'glass',
  },
  {
    id: 'cloud-shader',
    name: 'Cloud shader sky',
    kind: 'borrowed',
    from: 'Aceternity UI (CloudShader), remixed with shared SKY palettes',
    what: 'A WebGL sky - gradient, sun glow, cirrus and self-shadowed cumulus - that runs full-bleed behind the whole landing.',
    why: 'The remix is the skill: one SKY_LIGHT / SKY_DARK palette shared by the background AND the transition wall, so nothing can mismatch.',
    code: `// palette lives in ONE file, imported by background and transition:
export const SKY_LIGHT = {
  speed: 0.9, count: 5,
  cloudColor: '#fbf8f2',
  skyTopColor: '#3f7fc1', skyBottomColor: '#9cc4e7',
} as const

<CloudShader className="absolute inset-0" {...SKY_LIGHT} />
// Rule: viewport-sized canvas only - it matches the proven per-frame
// cost, so the sweep never starves the rAF loop your springs ride on.`,
  },
  {
    id: 'magnetic',
    name: 'Magnetic CTA',
    kind: 'borrowed',
    from: 'Aceternity UI (MagneticButton)',
    what: 'The button is gently pulled toward the cursor and springs home on leave. Pointer-only, so touch devices are untouched.',
    why: 'Zero-cost delight on the primary CTA. Clamp the pull (maxDistance) or it becomes a cursor-chasing toy.',
    code: `<MagneticButton strength={0.8} maxDistance={100}>
  <Button>Start Designing</Button>
</MagneticButton>
// x = (cursor - center) * strength, clamped to maxDistance,
// released with a spring. Keep it pointer-only - hover physics
// has no meaning on touch.`,
    preview: 'magnetic',
  },
  {
    id: 'gooey',
    name: 'Gooey morph search',
    kind: 'borrowed',
    from: 'Aceternity UI (GooeyInput)',
    what: 'A search pill and its expanded field morph into each other through an SVG gooey filter - one blob, not two elements.',
    why: 'The goo filter (blur + contrast on a shared parent) is a two-line CSS trick that makes separate elements feel liquid.',
    code: `/* the whole trick: children blur into each other, contrast
   re-solidifies the shared surface */
filter: blur(6px) contrast(20);
// Parent gets the filter, children animate position/scale inside it.
// Animate transform only - the filter is expensive to recompute.`,
    preview: 'gooey',
  },
  {
    id: 'images-badge',
    name: 'Fan-out preview badge',
    kind: 'borrowed',
    from: 'Aceternity UI (ImagesBadge)',
    what: 'A little folder of preview images that fans out with a light beam on hover - an announcement that demos itself.',
    why: 'Show, don\'t say: a badge with real product shots out-clicks any text chip.',
    code: `<ImagesBadge text="Introducing MrDesign.md"
             images={['/badge/tokens.png', '/badge/type.png', '/badge/ui.png']} />
// 3-5 small images, staggered fan rotation on hover, beam glow
// behind. Keep images tiny - the badge loads on every page.`,
    preview: 'badge',
  },

  // ---------- Scripts & patterns ----------
  {
    id: 'cli',
    name: 'mrdesign CLI',
    kind: 'script',
    what: 'The project\'s npm package: scaffold a design system, read the banner version straight from package.json so it can never drift.',
    why: 'Anything a human can forget (bump the version) belongs to the machine. Read it from the source of truth at build time.',
    code: `# scaffold a project from a DESIGN.md template
npx @mrshah-xo/mrdesign init

# the banner reads its version from package.json - no constant to forget:
const { version } = JSON.parse(
  readFileSync(new URL('../package.json', import.meta.url), 'utf8')
)`,
  },
  {
    id: 'stream-progress',
    name: 'Streaming pipeline progress',
    kind: 'script',
    what: 'Long AI jobs stream newline-delimited JSON events, so the UI shows "Analyzing palette (3/7)" instead of a spinner.',
    why: 'A spinner says "wait"; live steps say "working". Same request, radically better patience.',
    code: `const res = await fetch('/api/design', { method: 'POST' })
const reader = res.body!.getReader()
const decoder = new TextDecoder()
let buffer = ''
while (true) {
  const { done, value } = await reader.read()
  if (done) break
  buffer += decoder.decode(value, { stream: true })
  const lines = buffer.split('\\n'); buffer = lines.pop()!
  for (const line of lines) {
    if (line.trim()) setLive(JSON.parse(line))  // {step, i, n}
  }
}`,
  },
  {
    id: 'debounce-map',
    name: 'Debounced effect rebuilds',
    kind: 'script',
    what: 'Width-springing components rebuild their internal maps on a debounce, so resizing never spawns a rebuild storm.',
    why: 'Any "recompute on resize" effect that isn\'t debounced will jank exactly when the user is watching it most.',
    code: `// rebuild expensive maps only when the resize settles:
useEffect(() => {
  const t = setTimeout(() => rebuildMap(width), 150)
  return () => clearTimeout(t)
}, [width])
// Rule: anything tied to viewport size is rebuilt AFTER the storm,
// never during it.`,
  },
]

// ---------------- Field guide: teach the fishing ----------------

export interface RepoPointer {
  name: string
  url: string
  kind: 'Foundation' | 'Effects' | 'Hub' | 'Tool'
  note: string
}

export const REPO_POINTERS: RepoPointer[] = [
  {
    name: 'shadcn/ui',
    url: 'https://ui.shadcn.com',
    kind: 'Foundation',
    note: 'Copy-paste components you own - no dependency, no version drift. The safest base layer.',
  },
  {
    name: 'Aceternity UI',
    url: 'https://ui.aceternity.com',
    kind: 'Effects',
    note: 'Showpiece effects (refraction glass, shaders, gooey). Port the component into your repo - never npm-install the demo.',
  },
  {
    name: 'React Bits',
    url: 'https://reactbits.dev',
    kind: 'Effects',
    note: 'Small animated text and background bits, current and maintained.',
  },
  {
    name: 'Magic UI',
    url: 'https://magicui.design',
    kind: 'Effects',
    note: 'Copy-paste animated components built shadcn-compatible.',
  },
  {
    name: '21st.dev',
    url: 'https://21st.dev',
    kind: 'Hub',
    note: 'Searchable hub of community components. Check each author\'s repo freshness before porting.',
  },
  {
    name: 'Radix Primitives',
    url: 'https://www.radix-ui.com/primitives',
    kind: 'Foundation',
    note: 'Headless behavior - accessibility, focus, keyboard. Skin it yourself.',
  },
  {
    name: 'Motion (Framer)',
    url: 'https://motion.dev',
    kind: 'Foundation',
    note: 'The animation primitive library every spring in this project rides on.',
  },
  {
    name: 'Tailwind Play',
    url: 'https://play.tailwindcss.com',
    kind: 'Tool',
    note: 'Reproduce a pattern in isolation BEFORE it touches your repo.',
  },
  {
    name: 'Baseline (web.dev)',
    url: 'https://web.dev/baseline',
    kind: 'Tool',
    note: 'Is that CSS feature browser-safe NOW or still experimental? Check the year badge.',
  },
]

export interface AliveCheck {
  q: string
  how: string
}

/** How to tell a living library from a dead one - six checks. */
export const ALIVE_CHECKS: AliveCheck[] = [
  {
    q: 'Last commit',
    how: 'Repo header on GitHub. Within ~6 months is alive; over a year is a museum piece.',
  },
  {
    q: 'Issue pulse',
    how: 'Are OPEN issues getting maintainer replies, or piling up? Response time beats issue count.',
  },
  {
    q: 'Release cadence',
    how: 'Steady releases or commits in the last quarter. A single "v1 final" five years ago is not cadence.',
  },
  {
    q: 'Current-version compat',
    how: 'Search the repo issues for "React 19" and "Next 16". If it breaks on the current major, it is dead weight.',
  },
  {
    q: 'The demo site',
    how: 'Load their docs and run a demo. A dead demo site predicts a dead library.',
  },
  {
    q: 'License',
    how: 'MIT or Apache: copy freely. "Custom" or attribution-required licenses need a decision, not a paste.',
  },
]

/** How to verify a pattern still works in 2025 - not 2021. */
export const VERIFY_STEPS: string[] = [
  'Find the ORIGIN - the author\'s post or repo, not an aggregator copy. Aggregators lag and strip context.',
  'Date-check the source: which library versions does it cite? Anything pinned to old defaults needs re-testing.',
  'Search the repo\'s issues for the exact component name plus "broken" or "not working".',
  'Reproduce in a sandbox (Tailwind Play, StackBlitz) before it touches your repo - if it breaks there, you just saved yourself.',
  'Diff the snippet against TODAY\'s docs. Props get renamed; old snippets still compile, then lie.',
]

export const VET_PROMPT = `Vet this GitHub repo for use in a React 19 + Next.js 16 production app:

1) last commit date
2) are open issues getting answered, and how fast
3) release / commit cadence
4) any "React 19" or "Next 16" breakage reports
5) license
6) npm weekly downloads

Verdict on one line: ALIVE / DYING / DEAD - and the single fact that decided it.`
