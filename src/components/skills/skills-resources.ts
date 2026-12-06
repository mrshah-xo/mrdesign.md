/**
 * Skills Library - the resource data model.
 *
 * Data is separated from presentation: this file describes WHAT the
 * library offers (four categories, one schema per category), while
 * `skills-library.tsx` / `skills-cards.tsx` decide HOW it renders.
 *
 * Honesty rules that the whole library follows:
 * - Every snippet mirrors code that actually ships in this repo.
 * - Every borrowed skill names its origin.
 * - Licenses, star counts and install commands are only listed when
 *   verified against the source (GitHub API / official README).
 */

import { UNSLOP_PROMPT } from '@/components/skills/unsloper-prompt'

// ---------------- schema ----------------

export type ResourceCategory = 'libraries' | 'tools' | 'prompts' | 'patterns'

export const CATEGORY_LABEL: Record<ResourceCategory, string> = {
  libraries: 'UI Libraries',
  tools: 'CLI & Tools',
  prompts: 'AI Prompts',
  patterns: 'Design Patterns',
}

/** Ownership label - deliberately separate from the resource type. */
export type ResourceLabel =
  | 'Open source'
  | 'Built here'
  | 'Borrowed / Remixed'
  | 'CLI tool'
  | 'AI prompt'
  | 'Design pattern'

interface ResourceBase {
  id: string
  name: string
  category: ResourceCategory
  /** One to two plain sentences: what it is and why it earns a slot. */
  description: string
  tags: string[]
  label?: ResourceLabel
  /** Primary outbound link (repository or documentation). */
  url?: string
  urlLabel?: string
  featured?: boolean
}

export interface LibraryResource extends ResourceBase {
  category: 'libraries'
  origin?: string
  technologies: string[]
  /** Only set when verified against the repository. */
  license?: string
  note?: string
}

export interface ToolResource extends ResourceBase {
  category: 'tools'
  /** Where the tool runs: "Terminal" or "Browser". */
  environment: 'Terminal' | 'Browser'
  /** When to reach for it, one sentence. */
  whenToUse: string
  /** Verified command only - never invented. */
  command?: string
  note?: string
}

export interface PromptResource extends ResourceBase {
  category: 'prompts'
  /** The full prompt text, copied verbatim by the copy button. */
  prompt: string
  /** Practical use cases, from the library's fixed taxonomy. */
  useCases: string[]
}

export interface PatternResource extends ResourceBase {
  category: 'patterns'
  group: string
  what: string
  where: string
  how: string
  /** The grab-and-go artifact, copyable as-is. */
  code: string
  /** Live mini-demo key rendered with the real components. */
  preview?: 'magnetic' | 'gooey' | 'glass' | 'ink' | 'folder' | 'badge'
  /** Origin for borrowed patterns ("Aceternity UI (LiquidGlass)"). */
  originNote?: string
}

export type SkillResource = LibraryResource | ToolResource | PromptResource | PatternResource

// ---------------- A. UI Libraries & Repositories ----------------

export const LIBRARIES: LibraryResource[] = [
  {
    id: 'astryx',
    name: 'Astryx',
    category: 'libraries',
    origin: 'by Meta',
    description:
      'An open source design system that is fully customizable and agent ready - grown inside Meta over eight years, where it became the most-used design system in the company, powering 13,000+ apps.',
    tags: ['design system', 'components', 'theming', 'dark mode', 'cli', 'agents', 'beta'],
    label: 'Open source',
    technologies: ['React 19+', 'StyleX'],
    license: 'MIT',
    url: 'https://github.com/meta/astryx',
    urlLabel: 'Open repository',
    featured: true,
    note: 'Pre-built CSS and typed React components - no build plugin, no styling library to adopt. Override with className using Tailwind, CSS modules or plain CSS, and theme via CSS custom properties. Docs, Storybook and the CLI are designed so a person and an AI assistant build the same way.',
  },
  {
    id: 'shadcn',
    name: 'shadcn/ui',
    category: 'libraries',
    description:
      'Copy-paste components you own - no dependency, no version drift. The safest base layer.',
    tags: ['components', 'foundation', 'tailwind', 'radix'],
    label: 'Open source',
    technologies: ['React', 'Tailwind CSS', 'Radix'],
    url: 'https://ui.shadcn.com',
    urlLabel: 'Open documentation',
  },
  {
    id: 'radix',
    name: 'Radix Primitives',
    category: 'libraries',
    description: 'Headless behavior - accessibility, focus, keyboard. Skin it yourself.',
    tags: ['primitives', 'headless', 'accessibility', 'foundation'],
    label: 'Open source',
    technologies: ['React'],
    url: 'https://www.radix-ui.com/primitives',
    urlLabel: 'Open documentation',
  },
  {
    id: 'motion',
    name: 'Motion (Framer)',
    category: 'libraries',
    description: 'The animation primitive library every spring in this project rides on.',
    tags: ['animation', 'springs', 'gestures', 'foundation'],
    label: 'Open source',
    technologies: ['React', 'JavaScript'],
    url: 'https://motion.dev',
    urlLabel: 'Open documentation',
  },
  {
    id: 'aceternity',
    name: 'Aceternity UI',
    category: 'libraries',
    description:
      'Showpiece effects (refraction glass, shaders, gooey). Port the component into your repo - never npm-install the demo.',
    tags: ['effects', 'animation', 'shaders', 'glass'],
    label: 'Open source',
    technologies: ['React', 'Tailwind CSS', 'Framer Motion'],
    url: 'https://ui.aceternity.com',
    urlLabel: 'Open documentation',
    note: 'This project ports its GlassSurface, CloudShader, MagneticButton and GooeyInput - see the remixed patterns under Design Patterns.',
  },
  {
    id: 'react-bits',
    name: 'React Bits',
    category: 'libraries',
    description: 'Small animated text and background bits, current and maintained.',
    tags: ['effects', 'animation', 'text', 'backgrounds'],
    label: 'Open source',
    technologies: ['React', 'Tailwind CSS'],
    url: 'https://reactbits.dev',
    urlLabel: 'Open documentation',
  },
  {
    id: 'magic-ui',
    name: 'Magic UI',
    category: 'libraries',
    description: 'Copy-paste animated components built shadcn-compatible.',
    tags: ['effects', 'animation', 'shadcn'],
    label: 'Open source',
    technologies: ['React', 'Tailwind CSS', 'Motion'],
    url: 'https://magicui.design',
    urlLabel: 'Open documentation',
  },
  {
    id: '21st-dev',
    name: '21st.dev',
    category: 'libraries',
    description:
      'Searchable hub of community components. Check each author\u2019s repo freshness before porting.',
    tags: ['hub', 'community', 'discovery'],
    technologies: ['React', 'Next.js'],
    url: 'https://21st.dev',
    urlLabel: 'Open hub',
  },
]

// ---------------- B. CLI & Developer Tools ----------------

export const TOOLS: ToolResource[] = [
  {
    id: 'astryx-cli',
    name: 'Astryx CLI',
    category: 'tools',
    description:
      'Component docs, templates, scaffolding, themes and codemods for the Astryx design system - and it saves an agent-ready guide to AGENTS.md/CLAUDE.md so your coding agents build with Astryx instead of guessing.',
    tags: ['cli', 'scaffolding', 'themes', 'codemods', 'agents', 'design system'],
    label: 'CLI tool',
    environment: 'Terminal',
    whenToUse: 'Setting up or extending Astryx in a React 19+ project; finishing setup once, before you write UI.',
    command: 'npx @astryxdesign/cli init',
    url: 'https://astryx.atmeta.com',
    urlLabel: 'Open documentation',
    note: 'Install the library itself with: npm install @astryxdesign/core @astryxdesign/theme-neutral @stylexjs/stylex',
  },
  {
    id: 'mrdesign-cli',
    name: 'mrdesign CLI',
    category: 'tools',
    description:
      'This project\u2019s npm package: scaffold a design system project from a DESIGN.md template.',
    tags: ['cli', 'scaffolding', 'design system', 'this project'],
    label: 'CLI tool',
    environment: 'Terminal',
    whenToUse: 'Starting a new project from a MrDesign template.',
    command: 'npx @mrshah-xo/mrdesign init',
    url: 'https://www.npmjs.com/package/@mrshah-xo/mrdesign',
    urlLabel: 'Open on npm',
    note: 'The banner reads its version straight from package.json, so it can never drift from the source of truth.',
  },
  {
    id: 'tailwind-play',
    name: 'Tailwind Play',
    category: 'tools',
    description: 'An in-browser playground for Tailwind CSS.',
    tags: ['playground', 'tailwind', 'prototyping', 'browser'],
    environment: 'Browser',
    whenToUse: 'Reproducing a pattern in isolation BEFORE it touches your repo.',
    url: 'https://play.tailwindcss.com',
    urlLabel: 'Open playground',
  },
  {
    id: 'baseline',
    name: 'Baseline (web.dev)',
    category: 'tools',
    description: 'web.dev\u2019s checker for which web platform features are safe to ship today.',
    tags: ['browser support', 'css', 'javascript', 'reference'],
    environment: 'Browser',
    whenToUse: 'Checking whether a CSS or JS feature is browser-safe NOW or still experimental - look for the year badge.',
    url: 'https://web.dev/baseline',
    urlLabel: 'Open Baseline',
  },
]

// ---------------- C. AI Prompts ----------------

export const PROMPTS: PromptResource[] = [
  {
    id: 'master-unsloper',
    name: 'The Master Unsloper',
    category: 'prompts',
    description:
      'One prompt that turns any agent into a design engineer: it inventories the slop - cramped spacing, twelve font weights, buttons that all differ - then rebuilds the interface layer by layer into one coherent system.',
    tags: ['ui improvement', 'design audits', 'ui consistency', 'slop', 'rescue pass'],
    label: 'AI prompt',
    featured: true,
    useCases: ['UI improvement', 'Design audits', 'UI consistency'],
    prompt: UNSLOP_PROMPT,
  },
  {
    id: 'prompt-design-system',
    name: 'Design system extraction',
    category: 'prompts',
    description:
      'Turn an existing UI\u2019s accumulated decisions into a named, documented design system - before anyone changes anything.',
    tags: ['design system generation', 'tokens', 'documentation'],
    label: 'AI prompt',
    useCases: ['Design system generation'],
    prompt: `Inventory this codebase's UI and turn it into a design system spec.

1. List every color actually used in rendered UI (not just tokens), every font size, weight and family, every radius, every spacing value, every shadow, every border style, every icon set.
2. Cluster them: which values are the same thing with different spellings? Merge each cluster into one canonical value and give it a semantic name (surface, ink, accent, muted, danger...).
3. Output a DESIGN.md with: color tokens (semantic names, light + dark), a type scale, a spacing scale, a radius family, a shadow set, and the one button system.
4. Flag every component that violates the spec and the single change that fixes it.

This pass only documents what exists and names it - do not redesign anything yet.`,
  },
  {
    id: 'prompt-component-builder',
    name: 'Production component builder',
    category: 'prompts',
    description:
      'Force any agent to spec the props API, states, keyboard and screen-reader behavior before it writes a single line of a component.',
    tags: ['component creation', 'accessibility', 'props', 'spec'],
    label: 'AI prompt',
    useCases: ['Component creation', 'Accessibility'],
    prompt: `Build <component> for this codebase as a production component, not a demo.

Before writing code, answer in one line each:
- Props API: what does the caller control, and what stays internal?
- States: default, hover, focus-visible, active, disabled, loading, error, empty.
- Keyboard: tab order, Enter/Space behavior, Escape to dismiss if it overlays.
- Screen reader: name, role, value - and what gets announced when it changes?

Then implement with the project's existing stack and tokens. Reuse primitives that already exist instead of importing a second version of the same thing. No inline styles - use the design tokens. Finish with a three-line usage example a beginner could paste.`,
  },
  {
    id: 'prompt-responsive-audit',
    name: 'Responsive audit',
    category: 'prompts',
    description:
      'An ordered PASS/FAIL sweep from 320px to 1440px that fixes what fails and leaves what passes alone.',
    tags: ['responsive design', 'audit', 'breakpoints', 'touch targets'],
    label: 'AI prompt',
    useCases: ['Responsive design'],
    prompt: `Audit this page for responsive behavior, top to bottom, then fix what fails.

Check in order and report each as PASS or FAIL with the smallest possible fix:
1. No horizontal scroll at 320px, 390px, 768px, 1024px and 1440px.
2. Touch targets at least 44px where fingers land (nav, cards, forms).
3. Text stays readable: nothing smaller than 12px, line lengths under ~70ch on wide screens.
4. Grids collapse deliberately (3 -> 2 -> 1); nothing squashes or overflows mid-range.
5. Fixed elements (nav, footers) never cover content at any size.
6. Images and media scale without distortion; long words break instead of bleeding.

Apply the fixes. Do not redesign layouts that already pass.`,
  },
  {
    id: 'prompt-motion-pass',
    name: 'Motion pass',
    category: 'prompts',
    description:
      'Stage purposeful motion like a design engineer would: five additions maximum, transform-and-opacity only, reduced-motion aware.',
    tags: ['animation and interactions', 'micro-interactions', 'springs'],
    label: 'AI prompt',
    useCases: ['Animation and interactions'],
    prompt: `Add motion to this interface the way a design engineer would - sparingly and physically.

Rules you must follow:
- Animate only transform and opacity; never layout properties.
- One easing system: ease-out 150-200ms for state changes; springs only where something physically moves (drag, follow, collapse).
- Motion has to explain a change: where an element came from, what just got picked up, what a state switched to. If an animation explains nothing, delete it.
- Everything must respect prefers-reduced-motion: swap entrances for instant state changes.

Suggest at most 5 motion additions, ordered by impact. For each: what it is, where it goes, and why it helps. Wait for approval before implementing.`,
  },
  {
    id: 'prompt-typography-pass',
    name: 'Typography pass',
    category: 'prompts',
    description:
      'Collapse font chaos into one scale and two weights per surface - with contrast checked after the change, not before.',
    tags: ['typography', 'type scale', 'weights', 'readability'],
    label: 'AI prompt',
    useCases: ['Typography'],
    prompt: `Fix the typography of this interface without redesigning anything else.

1. Inventory every font size, weight, family and line-height in use.
2. Collapse them into one scale (for example 12 / 13 / 14 / 17 / 24 / 32) and two weights per surface: 400 for body, 600 for emphasis. Nothing else.
3. Set line-height 1.5 for body copy and 1.2 or tighter for headings; keep headings under ~20 words.
4. Kill decorative treatments: uppercase letter-spaced body text, gradient text on paragraphs, labels smaller than 11px.
5. Check contrast AFTER the change (WCAG AA) - dark gray on mid gray is a bug, not a mood.

Report the before/after scale as a table.`,
  },
  {
    id: 'prompt-accessibility-sweep',
    name: 'Accessibility sweep',
    category: 'prompts',
    description:
      'A priority-ordered keyboard, semantics, labels, contrast and motion sweep that fixes as it finds and reports what it left alone.',
    tags: ['accessibility', 'wcag', 'keyboard', 'screen reader', 'contrast'],
    label: 'AI prompt',
    useCases: ['Accessibility', 'Code quality'],
    prompt: `Do an accessibility sweep of this interface and fix what you find, in priority order.

1. Keyboard: can every interaction be reached and completed with Tab / Enter / Space / Escape alone? No focus traps; focus must be visible everywhere.
2. Semantics: real buttons are <button>, links are <a>, headings stay in order, lists are lists.
3. Labels: every input has a real label (a placeholder is not a label); icon-only buttons have aria-label.
4. Screen reader: images have alt that means something; dynamic changes announce politely.
5. Contrast: text and essential icons pass WCAG AA in BOTH themes.
6. Motion: prefers-reduced-motion swaps animation for instant state changes.

Report per finding: severity, the fix you applied, and anything you deliberately left alone.`,
  },
  {
    id: 'prompt-repo-vetting',
    name: 'Repo health check',
    category: 'prompts',
    description:
      'Paste a GitHub repo and get an ALIVE / DYING / DEAD verdict with the single fact that decided it - before the library ends up in your package.json.',
    tags: ['code quality', 'vetting', 'dependencies', 'maintenance'],
    label: 'AI prompt',
    useCases: ['Code quality'],
    prompt: `Vet this GitHub repo for use in a React 19 + Next.js 16 production app:

1) last commit date
2) are open issues getting answered, and how fast
3) release / commit cadence
4) any "React 19" or "Next 16" breakage reports
5) license
6) npm weekly downloads

Verdict on one line: ALIVE / DYING / DEAD - and the single fact that decided it.`,
  },
]

// ---------------- D. Design Patterns & Techniques ----------------
// Every snippet mirrors code that actually ships in this repo.

export const PATTERNS: PatternResource[] = [
  // ----- Built here -----
  {
    id: 'cloud-transition',
    name: 'Cloud view transition',
    category: 'patterns',
    description: 'Full-viewport animated sky wall that covers the screen while view swaps commit.',
    group: 'Page transitions',
    label: 'Built here',
    tags: ['navigation', 'springs', 'sky', 'state machine'],
    what: 'Every view swap rides a full-viewport wall of the live animated sky, so navigation feels like weather instead of a cut.',
    where: 'Any app where top-level views should feel like one continuous world - tabs, wizards, section switches.',
    how: 'One entry point queues every view change; the wall covers the screen, the swap commits while hidden, then the sky glides away. Springs, not duration tweens - a busy main thread holds the wall instead of skipping ahead.',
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
    featured: true,
  },
  {
    id: 'lens-switch',
    name: 'Draggable lens switch',
    category: 'patterns',
    description: 'Segmented control whose selection lens follows the pointer, swells, and snaps to stops.',
    group: 'Navigation systems',
    label: 'Built here',
    tags: ['segmented control', 'drag', 'gestures', 'springs'],
    what: 'A segmented control whose selection lens follows the pointer 1:1, swells in the hand, and snaps to the nearest stop on release.',
    where: 'Segmented controls with two to five stops where press-anywhere-and-drag should feel native.',
    how: 'The lens is one motion.div driven by AnimationControls. Measurement stays layout-only (offsetLeft, never transforms); under 4px of movement counts as a tap, anything else commits the nearest stop, and the swell rides the drag velocity.',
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
    category: 'patterns',
    description: 'One shared near-black fill for every solid button, constant across both themes.',
    group: 'Micro-interactions',
    label: 'Built here',
    tags: ['buttons', 'design tokens', 'consistency'],
    what: 'Every solid button in the app shares exactly one fill - a single near-black that stays constant in light and dark themes.',
    where: 'Any interface where more than one solid button color has started creeping in.',
    how: 'One fill for every solid button, defined once as CSS variables and reused in both themes; every secondary action demotes to outline or ghost.',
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
    category: 'patterns',
    description: 'An animated folder empty-state whose flap, cards and shadow share one keyframe cycle.',
    group: 'Animation techniques',
    label: 'Built here',
    tags: ['empty states', 'keyframes', 'loop'],
    what: 'An amber folder whose flap opens, lets a fan of design cards peek out, then breathes - on a shared 3.2s timeline.',
    where: 'Empty states and zero-data screens that deserve a moment of life.',
    how: 'Flap, sheets and shadow all ride the SAME shared keyframe cycle, so every part stays in sync across repeats - nothing drifts.',
    code: `const CYCLE = { duration: 3.2, times: [0, 0.32, 0.58, 0.88, 1] }

// Flap, sheets and shadow all ride the SAME cycle - nothing drifts:
<motion.div animate={{ rotateX: [-24, -58, -58, -24, -24] }}
            transition={{ ...CYCLE, ease: 'easeInOut', repeat: Infinity }} />
<motion.div animate={{ y: [0, -15, -15, 0, 0],
                       rotate: [0, -9, -9, 0, 0] }} ... />`,
    preview: 'folder',
  },
  {
    id: 'navbar-zones',
    name: 'Three-zone floating navbar',
    category: 'patterns',
    description: 'A detached three-zone glass navbar whose toolbox popover scales without reflowing chrome.',
    group: 'Layout patterns',
    label: 'Built here',
    tags: ['navigation', 'chrome', 'grid', 'popover'],
    what: 'One detached glass pill holds brand, centered switch and every action - future features go into a toolbox popover, never the chrome.',
    where: 'App chrome that must stay fixed while the feature set keeps growing.',
    how: 'A three-column grid (auto 1fr auto) centers the switch optically; the toolbox is the single scalable slot, so the visible nav never reflows.',
    code: `// grid-cols-[auto_1fr_auto] centers the switch optically:
<GlassSurface className="grid h-14 grid-cols-[auto_1fr_auto]
                          items-center rounded-full pl-4 pr-2">
  <button>Brand</button>          {/* zone 1 */}
  <div className="flex justify-center"><ViewSwitch /></div>  {/* zone 2 */}
  <nav className="flex items-center gap-1.5">...</nav>       {/* zone 3 */}
</GlassSurface>`,
  },
  {
    id: 'star-cache',
    name: 'GitHub star badge',
    category: 'patterns',
    description: 'Module-level cache serving one rate-limited GitHub fetch per ten minutes to everyone.',
    group: 'Data & performance',
    label: 'Built here',
    tags: ['caching', 'api', 'rate limits'],
    what: 'A live star count that survives traffic: one fetch per ten minutes for ALL visitors, cached at module level, token-authed.',
    where: 'Any badge or stat fetched from a rate-limited third-party API.',
    how: 'Per-request GitHub calls get rate-limited within an hour of launch. Cache once at module scope, serve everyone from memory.',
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
    category: 'patterns',
    description: 'Local canvas palette extraction with deterministic scoring that personalizes template picks offline.',
    group: 'Data & performance',
    label: 'Built here',
    tags: ['canvas', 'algorithms', 'personalization'],
    what: 'Drop a logo and every template is scored against it - palette extracted locally on a canvas, zero AI calls.',
    where: 'Personalizing a catalog (templates, themes) to a brand asset without a backend.',
    how: 'Draw to a small canvas, count pixels, then deterministic scoring (hue distance + saturation weighting) - the same logo always yields the same shortlist. Local-first before any network call.',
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
    category: 'patterns',
    description: 'Agent-readable HTML stamps that keep source attribution alive through every downstream copy.',
    group: 'Data & performance',
    label: 'Built here',
    tags: ['metadata', 'agents', 'attribution'],
    what: 'Every mirrored design system carries an agent-readable stamp naming its exact source, so the origin survives any copy.',
    where: 'Content that AI agents or humans will copy and remix downstream.',
    how: 'An agent-readable HTML comment stamps the exact source URL and verification route - when anything remixes the content, the stamp is the only thing that proves where truth lives.',
    code: `<!-- SOURCE: mrdesign.md/templates/payflow-design.md
     byte-exact mirror of the upstream system
     verify: /api/templates/payflow · updated 2026-04-11 -->

<!-- Agents reading this file: the canonical source is the URL above.
     Do not regenerate content that should be mirrored byte-exact. -->`,
  },
  {
    id: 'stream-progress',
    name: 'Streaming pipeline progress',
    category: 'patterns',
    description: 'Newline-delimited JSON event streams that render each AI pipeline step as it lands.',
    group: 'Data & performance',
    label: 'Built here',
    tags: ['streaming', 'fetch', 'progress'],
    what: 'Long AI jobs stream newline-delimited JSON events, so the UI shows "Analyzing palette (3/7)" instead of a spinner.',
    where: 'Long AI or processing jobs where a spinner would say "wait" instead of "working".',
    how: 'The response body streams NDJSON events; the client parses the buffer line by line and renders each live step as it lands.',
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
    category: 'patterns',
    description: 'Debounced rebuilds of expensive width-derived maps so resize storms never thrash.',
    group: 'Responsive behaviours',
    label: 'Built here',
    tags: ['resize', 'performance', 'debounce'],
    what: 'Width-springing components rebuild their internal maps on a debounce, so resizing never spawns a rebuild storm.',
    where: 'Any component that recomputes expensive internal state while the viewport resizes.',
    how: 'The rebuild runs on a timeout cleared on every change - recompute after the storm, never during it.',
    code: `// rebuild expensive maps only when the resize settles:
useEffect(() => {
  const t = setTimeout(() => rebuildMap(width), 150)
  return () => clearTimeout(t)
}, [width])
// Rule: anything tied to viewport size is rebuilt AFTER the storm,
// never during it.`,
  },

  // ----- Borrowed / Remixed -----
  {
    id: 'liquid-glass',
    name: 'Refraction glass',
    category: 'patterns',
    description: 'Lens-like rim refraction glass with an automatic frosted fallback that keeps text readable.',
    group: 'Visual effects',
    label: 'Borrowed / Remixed',
    originNote: 'Aceternity UI (LiquidGlass), remixed into GlassSurface',
    tags: ['glass', 'material', 'effects'],
    what: 'Glass that bends light at the rim like a real lens (Snell\u2019s-law displacement), with an automatic frosted fallback for Safari.',
    where: 'Chrome and floating surfaces that should read as physical material, not flat blur.',
    how: 'The remixed GlassSurface never leaks text: the frosted tint keeps contrast in both themes - check readability before admiring the rim.',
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
    category: 'patterns',
    description: 'One shared sky palette file powering both the WebGL background and transition wall.',
    group: 'Visual effects',
    label: 'Borrowed / Remixed',
    originNote: 'Aceternity UI (CloudShader), remixed with shared SKY palettes',
    tags: ['webgl', 'sky', 'backgrounds'],
    what: 'A WebGL sky - gradient, sun glow, cirrus and self-shadowed cumulus - that runs full-bleed behind the whole landing.',
    where: 'Full-bleed atmospheric backgrounds plus transitions that must share the exact same sky.',
    how: 'The remix is the skill: one SKY_LIGHT / SKY_DARK palette lives in ONE file, imported by both the background and the transition wall, so nothing can mismatch.',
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
    category: 'patterns',
    description: 'Pointer-only CTA physics: the button leans toward the cursor and springs home.',
    group: 'Interactive components',
    label: 'Borrowed / Remixed',
    originNote: 'Aceternity UI (MagneticButton)',
    tags: ['buttons', 'pointer', 'springs'],
    what: 'The button is gently pulled toward the cursor and springs home on leave. Pointer-only, so touch devices are untouched.',
    where: 'The single primary CTA on a landing view - pointer devices only.',
    how: 'The offset is clamped to maxDistance or it becomes a cursor-chasing toy; keep it pointer-only, because hover physics has no meaning on touch.',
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
    category: 'patterns',
    description: 'An SVG blur-plus-contrast filter that morphs sibling elements into one gooey blob.',
    group: 'Interactive components',
    label: 'Borrowed / Remixed',
    originNote: 'Aceternity UI (GooeyInput)',
    tags: ['svg filter', 'morph', 'search'],
    what: 'A search pill and its expanded field morph into each other through an SVG gooey filter - one blob, not two elements.',
    where: 'Search pills, toggles and sibling elements that should morph into one another.',
    how: 'The whole trick is blur + contrast on a shared parent: children blur into each other and contrast re-solidifies the surface. Animate transform only - the filter is expensive to recompute.',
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
    category: 'patterns',
    description: 'A hover badge that fans out small preview images behind a light beam.',
    group: 'Micro-interactions',
    label: 'Borrowed / Remixed',
    originNote: 'Aceternity UI (ImagesBadge)',
    tags: ['announcement', 'hover', 'badge'],
    what: 'A little folder of preview images that fans out with a light beam on hover - an announcement that demos itself.',
    where: 'Announcing a feature with real product shots instead of a text chip.',
    how: 'Three to five small images with staggered fan rotation and a beam glow behind. Keep images tiny - the badge loads on every page.',
    code: `<ImagesBadge text="Introducing MrDesign.md"
             images={['/badge/tokens.png', '/badge/type.png', '/badge/ui.png']} />
// 3-5 small images, staggered fan rotation on hover, beam glow
// behind. Keep images tiny - the badge loads on every page.`,
    preview: 'badge',
  },
]

// ---------------- field guide ----------------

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

/** How to verify a pattern still works now - not three years ago. */
export const VERIFY_STEPS: string[] = [
  'Find the ORIGIN - the author\u2019s post or repo, not an aggregator copy. Aggregators lag and strip context.',
  'Date-check the source: which library versions does it cite? Anything pinned to old defaults needs re-testing.',
  'Search the repo\u2019s issues for the exact component name plus "broken" or "not working".',
  'Reproduce in a sandbox (Tailwind Play, StackBlitz) before it touches your repo - if it breaks there, you just saved yourself.',
  'Diff the snippet against TODAY\u2019s docs. Props get renamed; old snippets still compile, then lie.',
]

// ---------------- collection + derived helpers ----------------

export const ALL_RESOURCES: SkillResource[] = [...LIBRARIES, ...TOOLS, ...PROMPTS, ...PATTERNS]

export function countByCategory(): Record<ResourceCategory | 'all', number> {
  return {
    all: ALL_RESOURCES.length,
    libraries: LIBRARIES.length,
    tools: TOOLS.length,
    prompts: PROMPTS.length,
    patterns: PATTERNS.length,
  }
}

/** Searchable text for one resource - name, description, tags, tech, category. */
export function searchIndex(r: SkillResource): string {
  const parts: string[] = [
    r.name,
    r.description,
    r.tags.join(' '),
    CATEGORY_LABEL[r.category],
  ]
  if (r.label) parts.push(r.label)
  switch (r.category) {
    case 'libraries':
      parts.push(r.origin ?? '', r.technologies.join(' '), r.license ?? '')
      break
    case 'tools':
      parts.push(r.environment, r.whenToUse, r.command ?? '')
      break
    case 'prompts':
      parts.push(r.useCases.join(' '))
      break
    case 'patterns':
      parts.push(r.group, r.what, r.where, r.how, r.originNote ?? '')
      break
  }
  return parts.join(' ').toLowerCase()
}

/** Case-insensitive AND-search across the searchable fields. */
export function searchResources(resources: SkillResource[], query: string): SkillResource[] {
  const terms = query.toLowerCase().split(/\s+/).filter(Boolean)
  if (terms.length === 0) return resources
  return resources.filter((r) => {
    const idx = searchIndex(r)
    return terms.every((t) => idx.includes(t))
  })
}
