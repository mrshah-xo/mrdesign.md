// ============================================================
// Refine passes: Unslop and Pro UI
//
// Two design-review passes that run over an existing DesignTokens
// set (+ DESIGN.md) and return updated tokens plus a Before/After/
// Why changelog - the same review protocol the bundled pro-ui agent
// skill uses.
//
//   unslop  - finds the AI-slop tells (glow edges, gradient washes,
//             slop-purple primaries, emoji labels, shouty copy,
//             hype words) and replaces them with quiet, brand-derived
//             choices. Deterministic rules always run; an optional
//             LLM pass rewrites the preview copy in the brand voice
//             when AI credentials are available. Never throws - a
//             keyless run still gets the deterministic fixes.
//
//   pro_ui  - applies the professional interaction-craft spec:
//             tighter display tracking, comfortable body leading,
//             ordered radius scale, soft layered shadows, and the
//             motion/interaction section in DESIGN.md. Fully
//             deterministic by design - it is a codified spec, not
//             a generation.
// ============================================================

import type { DesignTokens, PreviewCopy, RefineChange } from '@/lib/types';

// ---------- small color helpers (local so this module stays self-contained) ----------

function hexToRgb(hex: string): { r: number; g: number; b: number } | null {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex.trim());
  if (!m) return null;
  const n = parseInt(m[1], 16);
  return { r: (n >> 16) & 255, g: (n >> 8) & 255, b: n & 255 };
}

/** Hue 0-360, saturation/brightness 0-100 (HSL). */
export function hexToHsl(hex: string): { h: number; s: number; l: number } {
  const rgb = hexToRgb(hex);
  if (!rgb) return { h: 0, s: 0, l: 0 };
  const r = rgb.r / 255;
  const g = rgb.g / 255;
  const b = rgb.b / 255;
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const l = (max + min) / 2;
  if (max === min) return { h: 0, s: 0, l: l * 100 };
  const d = max - min;
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
  let h = 0;
  if (max === r) h = ((g - b) / d + (g < b ? 6 : 0)) * 60;
  else if (max === g) h = ((b - r) / d + 2) * 60;
  else h = ((r - g) / d + 4) * 60;
  return { h, s: s * 100, l: l * 100 };
}

/**
 * The classic AI-slop primary: saturated purple/indigo in the 250-305 hue
 * band. Anything outside the band (or clearly muted) is a deliberate brand
 * choice and is left alone.
 */
function isSlopPurple(hex: string): boolean {
  const { h, s } = hexToHsl(hex);
  return h >= 250 && h <= 305 && s >= 30;
}

// ---------- text craft rules ----------

/** Words that look shouty but are legitimate acronyms/units. */
const SHOUT_ALLOWLIST = new Set([
  'API', 'APIS', 'SEO', 'CRM', 'SaaS', 'FAQ', 'ROI', 'UI', 'UX', 'AI', 'CSS', 'SVG',
  'PDF', 'JSON', 'CEO', 'CTA', 'OK', 'iOS', 'HTML', 'HTTP', 'HTTPS', 'SQL', 'AWS',
  'GDPR', 'CCPA', 'SLA', 'KPI', 'NPS', 'PSD', 'PNG', 'JPG', 'WEBP', 'GIF', 'USD',
  'EUR', 'GB', 'MB', 'KB', 'TB', 'ETA', 'ID',
]);

type ClicheReplacement = string | ((m: string) => string);

const CLICHE_PHRASES: Array<[RegExp, ClicheReplacement]> = [
  [/\bin today'?s fast-paced (world|digital landscape)\b/gi, 'today'],
  [/\bthe (ultimate|perfect) (solution|choice) for\b/gi, 'a practical choice for'],
  [/\bblazing(ly)? fast\b/gi, 'fast'],
  [/\b10x (your|the)\b/gi, 'improve'],
  [/\btake (your|it) to the next level\b/gi, 'get more done'],
  [/\bharness the power of\b/gi, 'use'],
  [/\bunlock(ing)? the (full )?potential of\b/gi, 'get more from'],
  [/\bseamlessly integrate\b/gi, 'connect'],
  [/\bsay goodbye to\b/gi, 'stop dealing with'],
  [/\blook no further\b/gi, ''],
  [/\ball-in-one\b/gi, 'one'],
  [/\bstate-of-the-art\b/gi, 'modern'],
  [/\bnext(-|\s)?gen(erational)?\b/gi, 'modern'],
  [/\bcutting-edge\b/gi, 'modern'],
  [/\bleverag(e|ing)\b/gi, 'use'],
  [/\bsupercharg(e|es|ed|ing)\b/gi, 'speed up'],
  [/\bunleash(es|ed|ing)?\b/gi, 'put to work'],
  [/\brevolutionar(y|ize|izing)\b/gi, 'new'],
  [/\bgame[-\s]?chang(er|ing)\b/gi, 'a real improvement'],
  [/\bseamless(ly)?\b/gi, (m) => (m.toLowerCase() === 'seamlessly' ? 'smoothly' : 'smooth')],
  [/\beffortless(ly)?\b/gi, (m) => (m.toLowerCase() === 'effortlessly' ? 'easily' : 'easy')],
  [/\bdelv(e|ing)\b/gi, (m) => (m.toLowerCase().startsWith('delving') ? 'looking' : 'look')],
  [/\bempower(s|ed|ing)?\b/gi, (m) => (m.toLowerCase() === 'empower' ? 'help' : 'helps')],
  [/\belevat(e|es|ed|ing)\b/gi, (m) => (m.toLowerCase() === 'elevated' ? 'improved' : 'improve')],
  [/\brobust(ness)?\b/gi, (m) => (m.toLowerCase() === 'robustness' ? 'solidness' : 'solid')],
];

/** Emoji + decorative symbols (sparkles, rockets, checkmarks-as-decor). */
const EMOJI_RE =
  /[\p{Extended_Pictographic}\u{1F000}-\u{1FAFF}\u{2600}-\u{27BF}\u{FE0F}\u{200D}\u{2192}\u{2B50}\u{3030}\u{303D}]/gu;

export interface CleanedText {
  text: string;
  hitEmoji: boolean;
  hitShout: boolean;
  hitCliche: boolean;
}

/** Strip emoji, de-shout and de-cliche one string. Records what hit. */
export function cleanCopyText(input: string): CleanedText {
  let text = input;
  let hitEmoji = false;
  let hitShout = false;
  let hitCliche = false;

  const afterEmoji = text.replace(EMOJI_RE, '').replace(/\s{2,}/g, ' ').replace(/\s+([,.!?:;])/g, '$1').trim();
  if (afterEmoji !== text) {
    hitEmoji = true;
    text = afterEmoji;
  }

  // Fully-shouted strings ("GET STARTED", "SEAMLESSLY UNLEASH ...") become
  // sentence case, keeping allowlisted acronyms intact.
  const isAllCapsPhrase = /^[^a-z\u{1F000}-\u{1FAFF}]*$/u.test(text) && /[A-Z]{3,}/.test(text);
  if (isAllCapsPhrase) {
    hitShout = true;
    text = text
      .replace(/\b[A-Z][A-Z0-9&'-]*\b/g, (w) => (SHOUT_ALLOWLIST.has(w) ? `\u0000${w}\u0000` : w))
      .toLowerCase();
    text = text.replace(/^(\W*)([a-z])/, (m, p, c) => p + c.toUpperCase());
    text = text.replace(/\u0000([A-Z0-9&'-]+)\u0000/g, '$1');
  }

  // De-shout: 4+ letter ALL-CAPS words -> capitalized, unless allowlisted.
  text = text.replace(/\b[A-Z]{4,}\b/g, (word) => {
    if (SHOUT_ALLOWLIST.has(word)) return word;
    hitShout = true;
    return word.charAt(0) + word.slice(1).toLowerCase();
  });

  // Cliche swaps: phrase rules first, then single words.
  const before = text;
  for (const [re, replacement] of CLICHE_PHRASES) {
    text = typeof replacement === 'function' ? text.replace(re, replacement) : text.replace(re, replacement);
  }
  if (text !== before) hitCliche = true;
  // Re-capitalize the sentence start when a swap landed at position 0.
  text = text.replace(/^([a-z])/, (m) => m.toUpperCase());
  text = text.replace(/\s{2,}/g, ' ').replace(/\s+([,.!?:;])/g, '$1').trim();

  return { text, hitEmoji, hitShout, hitCliche };
}

function cleanCopyList(values: string[]): { values: string[]; changed: boolean } {
  let changed = false;
  const out = values.map((v) => {
    const { text } = cleanCopyText(v);
    if (text !== v) changed = true;
    return text;
  });
  return { values: out, changed };
}

function cleanCopyFields(copy: PreviewCopy): { copy: PreviewCopy; changed: boolean } {
  let changed = false;

  const navLinks = cleanCopyList(copy.navLinks);
  changed ||= navLinks.changed;
  const pricing = cleanCopyList(copy.pricing.features);
  changed ||= pricing.changed;

  const scalars: Array<[keyof PreviewCopy, string]> = [
    ['navCta', copy.navCta as string],
    ['heroHeadline', copy.heroHeadline as string],
    ['heroSubhead', copy.heroSubhead as string],
    ['primaryCta', copy.primaryCta as string],
    ['secondaryCta', copy.secondaryCta as string],
  ];
  const cleanedScalars = new Map<keyof PreviewCopy, string>();
  for (const [key, value] of scalars) {
    const { text } = cleanCopyText(value);
    if (text !== value) changed = true;
    cleanedScalars.set(key, text);
  }

  const featureCards = copy.featureCards.map((card) => {
    const title = cleanCopyText(card.title).text;
    const text = cleanCopyText(card.text).text;
    if (title !== card.title || text !== card.text) changed = true;
    return { ...card, title, text };
  });

  const testimonial = { ...copy.testimonial };
  {
    const quote = cleanCopyText(testimonial.quote).text;
    const author = cleanCopyText(testimonial.author).text;
    const role = cleanCopyText(testimonial.role).text;
    if (quote !== testimonial.quote || author !== testimonial.author || role !== testimonial.role) changed = true;
    testimonial.quote = quote;
    testimonial.author = author;
    testimonial.role = role;
  }

  const alerts = Object.fromEntries(
    Object.entries(copy.alerts).map(([key, alert]) => {
      const title = cleanCopyText(alert.title).text;
      const text = cleanCopyText(alert.text).text;
      if (title !== alert.title || text !== alert.text) changed = true;
      return [key, { title, text }];
    }),
  ) as PreviewCopy['alerts'];

  return {
    changed,
    copy: {
      ...copy,
      navLinks: navLinks.values,
      navCta: cleanedScalars.get('navCta') ?? copy.navCta,
      heroHeadline: cleanedScalars.get('heroHeadline') ?? copy.heroHeadline,
      heroSubhead: cleanedScalars.get('heroSubhead') ?? copy.heroSubhead,
      primaryCta: cleanedScalars.get('primaryCta') ?? copy.primaryCta,
      secondaryCta: cleanedScalars.get('secondaryCta') ?? copy.secondaryCta,
      featureCards,
      pricing: { features: pricing.values },
      testimonial,
      alerts,
    },
  };
}

// ---------- markdown section merge ----------

/** Replace-or-append a `## heading` section, keeping all other content intact. */
export function mergeMarkdownSection(markdown: string, heading: string, sectionBody: string): string {
  const lines = markdown.split('\n');
  const start = lines.findIndex((l) => l.trim() === heading);
  const section = ['', heading, '', ...sectionBody.split('\n')];
  if (start === -1) {
    const trimmed = markdown.trimEnd();
    return (trimmed ? trimmed + '\n' : '') + section.join('\n').replace(/^\n/, '') + '\n';
  }
  let end = lines.length;
  for (let i = start + 1; i < lines.length; i++) {
    if (/^##\s+/.test(lines[i])) {
      end = i;
      break;
    }
  }
  return [...lines.slice(0, start), ...section.slice(1), ...lines.slice(end)].join('\n');
}

// ---------- Unslop pass ----------

/**
 * Deterministic unslop rules over the tokens: strip slop style flags,
 * swap the slop-purple primary for the brand color, clean every copy
 * surface. Returns the mutated tokens and the changelog rows.
 */
export function unslopTokens(tokens: DesignTokens, brandHex?: string, brandName = ''): { tokens: DesignTokens; changes: RefineChange[] } {
  const changes: RefineChange[] = [];
  const next: DesignTokens = {
    ...tokens,
    style: { ...tokens.style },
    previewCopy: { ...tokens.previewCopy },
  };

  // 1. Slop style flags - the classic tells.
  if (next.style?.glow) {
    next.style.glow = false;
    changes.push({
      area: 'Style',
      before: 'RGB glow edge on selected components',
      after: 'Quiet focus ring in the brand color',
      why: 'Glowing edges on chrome are the loudest AI-slop tell - selected states should read at a glance, not glow.',
    });
  }
  if (next.style?.gradientHero) {
    next.style.gradientHero = false;
    changes.push({
      area: 'Style',
      before: 'Tinted gradient wash behind the hero',
      after: 'Calm brand surface behind the hero',
      why: 'Richness belongs in content, not chrome. The hero earns attention with the headline and one bright element, not a background wash.',
    });
  }

  // 2. Slop-purple primary -> the color your logo actually carries.
  const primary = next.colors.primary;
  if (isSlopPurple(primary.hex) && brandHex && !isSlopPurple(brandHex) && brandHex.toLowerCase() !== primary.hex.toLowerCase()) {
    changes.push({
      area: 'Color',
      before: `Primary ${primary.hex} (${primary.name})`,
      after: `Primary ${brandHex.toUpperCase()} - pulled from the logo palette`,
      why: 'Saturated AI-purple is the default hue of generated UI. Your logo already owns a color; the system should inherit it.',
    });
    next.colors = { ...next.colors, primary: { ...primary, hex: brandHex.toUpperCase() } };
    // Force the palette scale to regenerate from the new primary at save time.
    next.paletteScale = [];
  }

  // 3. Copy surfaces - emoji, shouting, hype words.
  const beforeCopySample = next.previewCopy.heroHeadline;
  const copy = cleanCopyFields(next.previewCopy);
  if (copy.changed) {
    changes.push({
      area: 'Copy',
      before: `"${beforeCopySample}" and the rest of the preview copy`,
      after: `"${copy.copy.heroHeadline}" - same intent, plain and specific`,
      why: 'Emoji labels, ALL-CAPS shouting and hype words ("seamless", "unleash", "10x") read as generated. Plain, specific copy reads as designed.',
    });
    next.previewCopy = copy.copy;
  }

  const voice = cleanCopyText(next.brand.voice);
  if (voice.text !== next.brand.voice) {
    changes.push({
      area: 'Copy',
      before: `Voice: "${next.brand.voice}"`,
      after: `Voice: "${voice.text}"`,
      why: 'The brand voice should describe how the product talks, not perform at it.',
    });
    next.brand = { ...next.brand, voice: voice.text };
  }

  const trust = cleanCopyList(next.trustPatterns);
  if (trust.changed) {
    changes.push({
      area: 'Copy',
      before: 'Trust patterns contained emoji or hype wording',
      after: 'Trust patterns restated plainly',
      why: 'Trust signals work when they are concrete and calm.',
    });
    next.trustPatterns = trust.values;
  }

  if (brandName && next.brand.name !== brandName && !next.brand.name.trim()) {
    next.brand = { ...next.brand, name: brandName };
  }

  return { tokens: next, changes };
}

// ---------- Pro UI pass ----------

function cssLenToPx(value: string): number | null {
  const rem = /^(-?[\d.]+)rem$/.exec(value.trim());
  if (rem) return parseFloat(rem[1]) * 16;
  const px = /^(-?[\d.]+)px$/.exec(value.trim());
  if (px) return parseFloat(px[1]);
  return null;
}

/** Harsh-shadow heuristic: any single layer at 0.2+ alpha (comma or space syntax). */
function isHarshShadow(value: string): boolean {
  return /rgba?\(\s*0[,\s]+0[,\s]+0\s*[,/]\s*(0\.[2-9]|1(\.0)?)\s*\)/i.test(value) || /rgba?\(\s*\d+[,\s]+\d+[,\s]+\d+\s*[,/]\s*(0\.[2-9]|1)\s*\)/i.test(value);
}

export function proUiTokens(tokens: DesignTokens): { tokens: DesignTokens; changes: RefineChange[] } {
  const changes: RefineChange[] = [];
  const next: DesignTokens = { ...tokens };

  // 1. Display tracking: large headings read tighter.
  const h1Px = cssLenToPx(next.typography.scale.h1) ?? 40;
  const tracking = next.typography.heading.letterSpacing.trim();
  const trackingPx = cssLenToPx(tracking.replace('em', 'rem').replace(/^(-?[\d.]+)rem$/, (m) => `${parseFloat(m) * 16}px`)) ?? cssLenToPx(tracking);
  const trackingEm = tracking.endsWith('em') ? parseFloat(tracking) : null;
  const isLooseTracking = tracking === '' || tracking === 'normal' || tracking === '0' || (trackingEm !== null && trackingEm > -0.02) || (trackingPx !== null && trackingPx >= 0 && h1Px >= 24);
  if (h1Px >= 24 && isLooseTracking) {
    changes.push({
      area: 'Type',
      before: `Heading tracking ${tracking || 'normal'} at h1 ${next.typography.scale.h1}`,
      after: `Heading tracking -0.02em`,
      why: 'Large headings look off with default tracking - tighter letter spacing is the professional display setting.',
    });
    next.typography = { ...next.typography, heading: { ...next.typography.heading, letterSpacing: '-0.02em' } };
  }

  // 2. Body leading: comfortable measure beats cramped defaults.
  const lineHeight = parseFloat(next.typography.body.lineHeight);
  if (Number.isFinite(lineHeight) && lineHeight < 1.55) {
    changes.push({
      area: 'Type',
      before: `Body line-height ${next.typography.body.lineHeight}`,
      after: 'Body line-height 1.6',
      why: 'Body text reads awkwardly below ~1.55 leading; 1.6 is the comfortable reading default.',
    });
    next.typography = { ...next.typography, body: { ...next.typography.body, lineHeight: '1.6' } };
  }

  // 3. Radius scale ordering: sm <= md <= lg.
  const sm = cssLenToPx(next.radius.sm);
  const md = cssLenToPx(next.radius.md);
  const lg = cssLenToPx(next.radius.lg);
  if (sm !== null && md !== null && lg !== null && !(sm <= md && md <= lg)) {
    changes.push({
      area: 'Shape',
      before: `Radius ${next.radius.sm} / ${next.radius.md} / ${next.radius.lg}`,
      after: 'Radius 0.375rem / 0.5rem / 1rem',
      why: 'A radius scale must increase with element size; out-of-order corners read as arbitrary.',
    });
    next.radius = { ...next.radius, sm: '0.375rem', md: '0.5rem', lg: '1rem' };
  }

  // 4. Depth: soften harsh single-layer shadows into layered ones.
  if (isHarshShadow(next.shadows.md) || isHarshShadow(next.shadows.lg)) {
    changes.push({
      area: 'Depth',
      before: 'Harsh high-alpha shadows',
      after: 'Layered low-alpha shadows (sm/md/lg)',
      why: 'Real-world shadows are soft and layered; single high-opacity layers look stamped on.',
    });
    next.shadows = {
      sm: '0 1px 2px 0 rgb(0 0 0 / 0.05)',
      md: '0 4px 6px -1px rgb(0 0 0 / 0.1), 0 2px 4px -2px rgb(0 0 0 / 0.1)',
      lg: '0 10px 15px -3px rgb(0 0 0 / 0.1), 0 4px 6px -4px rgb(0 0 0 / 0.1)',
    };
  }

  return { tokens: next, changes };
}

// ---------- DESIGN.md sections ----------

export function unslopAuditSection(changes: RefineChange[]): string {
  if (changes.length === 0) {
    return [
      'No slop tells found - the design already keeps its chrome quiet, uses brand-derived color,',
      'and talks in plain copy. Nothing was changed.',
    ].join('\n');
  }
  const rows = changes.map((c) => `| ${c.area} | ${c.before.replace(/\|/g, '\\|')} | ${c.after.replace(/\|/g, '\\|')} | ${c.why.replace(/\|/g, '\\|')} |`).join('\n');
  return [
    'The unslop pass found and fixed the AI-slop tells below. The features, content and structure stay;',
    'every fix makes one existing choice deliberate instead of generated.',
    '',
    '| Area | Before | After | Why |',
    '| --- | --- | --- | --- |',
    rows,
  ].join('\n');
}

export function proUiSpecSection(): string {
  return [
    'The interaction spec this design ships with. Values are the codified craft defaults -',
    'use them everywhere; consistency is the polish.',
    '',
    '### Easing tokens',
    '',
    '```css',
    '--ease-out: cubic-bezier(0.23, 1, 0.32, 1);      /* enter/exit - starts fast, feels responsive */',
    '--ease-in-out: cubic-bezier(0.77, 0, 0.175, 1);  /* on-screen movement and morphs */',
    '--ease-drawer: cubic-bezier(0.32, 0.72, 0, 1);   /* drawers and sheets */',
    '```',
    '',
    '### Durations',
    '',
    '| Element | Duration |',
    '| --- | --- |',
    '| Button press feedback | 100-160ms |',
    '| Tooltips, small popovers | 125-200ms |',
    '| Dropdowns, selects | 150-250ms |',
    '| Modals, drawers, sheets | 200-500ms |',
    '',
    'UI stays under 300ms. Exits are faster than enters (e.g. enter 250ms, exit 200ms).',
    'Never `ease-in` for UI - it delays the movement the user is watching most closely.',
    '',
    '### Interaction rules',
    '',
    '- Every pressable element gets `transform: scale(0.97)` on `:active` with a 160ms `--ease-out` transition.',
    '- Entrances start at `scale(0.95)` + `opacity: 0` - never `scale(0)`; nothing appears from nothing.',
    '- Popovers animate from their trigger (`transform-origin` at the anchor); modals stay centered.',
    '- First tooltip delays ~300ms; adjacent tooltips open instantly with no animation.',
    '- Use CSS transitions (not keyframes) for anything triggered rapidly - transitions retarget mid-flight.',
    '- Stagger group entrances 30-80ms between items, non-uniform, never blocking interaction.',
    '',
    '### Motion accessibility',
    '',
    '- `prefers-reduced-motion: reduce` means fewer and gentler animations, not zero: keep opacity and',
    '  color transitions, remove movement.',
    '- Gate hover animations behind `@media (hover: hover) and (pointer: fine)` - touch devices fire hover on tap.',
    '',
    '### Text craft',
    '',
    '- Numeric UI text uses `font-variant-numeric: tabular-nums` so values do not jitter as they change.',
    '- Body copy caps at ~65 characters per line (`max-width: 65ch`).',
    '- Animate `transform` and `opacity` only; never `transition: all`.',
  ].join('\n');
}

// ---------- LLM assist (optional) ----------

const UNSLOP_COPY_SYSTEM = `You are a senior product copywriter doing an "unslop" pass on generated UI copy.

Rewrite the given preview copy JSON so it reads like a real product wrote it:
- Keep every key and the JSON shape exactly the same (navLinks, navCta, heroHeadline, heroSubhead, primaryCta, secondaryCta, featureCards[{icon,title,text}], pricing.features[], testimonial{quote,author,role}, alerts{success,warning,danger}{title,text}).
- Keep icon enum values unchanged (sparkles | shield | zap | check).
- Plain, specific, honest. Short sentences. Concrete nouns over abstract claims.
- No emoji anywhere. No ALL-CAPS words except real acronyms (API, SEO...). No hype words: seamless, unleash, supercharge, revolutionary, game-changer, cutting-edge, effortless, elevate, 10x, next-gen, state-of-the-art.
- Keep the brand voice described in the prompt, and keep meanings - this is a rewrite, not a rebrand.
- Keep lengths close to the originals so layouts do not break (headline under 60 chars, subhead under 140).

Return ONLY the JSON object.`;

/**
 * Optional AI rewrite of the preview copy. Returns null when AI is
 * unavailable or fails - the deterministic pass already ran, so the
 * caller simply keeps its result. Never throws.
 */
export async function llmUnslopCopy(
  copy: PreviewCopy,
  voice: string,
  industry: string,
  userKey: string | null,
  onProgress?: (message: string) => void,
): Promise<PreviewCopy | null> {
  try {
    const { llmJson } = await import('@/lib/server/ai');
    onProgress?.('Rewriting the copy in your brand voice…');
    const raw = await llmJson<Record<string, unknown>>(
      UNSLOP_COPY_SYSTEM,
      [
        `Brand voice: ${voice || 'professional, calm, specific'}.`,
        `Industry: ${industry || 'general'}.`,
        '',
        'Current copy JSON:',
        JSON.stringify(copy, null, 2),
      ].join('\n'),
      2,
      4000,
      userKey,
    );
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
    // Round-trip through the normalizer so the shape is guaranteed valid.
    const { normalizeTokens } = await import('@/lib/server/ai');
    const probe: DesignTokens = {
      brand: { name: '', personality: [], voice: '' },
      colors: {} as DesignTokens['colors'],
      paletteScale: [],
      typography: {
        heading: { family: 'Inter', weights: [700], letterSpacing: '0em' },
        body: { family: 'Inter', weights: [400], lineHeight: '1.6' },
        scale: { h1: '2.5rem', h2: '2rem', h3: '1.5rem', h4: '1.25rem', body: '1rem', small: '0.875rem', caption: '0.75rem' },
      },
      radius: { sm: '0.375rem', md: '0.5rem', lg: '1rem', full: '9999px' },
      shadows: { sm: '', md: '', lg: '' },
      buttons: { primary: '', secondary: '', shape: '' },
      trustPatterns: [],
      previewCopy: copy,
    };
    const rewritten = raw.previewCopy ?? raw;
    const check = normalizeTokens({ ...probe, previewCopy: rewritten });
    // Accept only when the rewrite actually differs (guards against echo).
    const before = JSON.stringify(copy);
    const after = JSON.stringify(check.previewCopy);
    return before === after ? null : check.previewCopy;
  } catch {
    return null;
  }
}
