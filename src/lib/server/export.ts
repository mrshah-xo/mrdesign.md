// ============================================================
// Export + serialization helpers (server only).
// Row→typed-object parsers shared by API routes, metadata JSON,
// deterministic brand-sheet SVG, the .zip export package and the
// deterministic fallback DESIGN.md template.
// ============================================================

import JSZip from 'jszip';
import type {
  Project,
  AudienceProfile,
  LogoAnalysis,
  ResearchReport,
  DesignSpec,
  DesignTheme,
} from '@prisma/client';
import type {
  AnalysisData,
  AudienceData,
  DesignData,
  LogoFeedback,
  LogoIssue,
  LogoSuggestion,
  ProjectDetail,
  ProjectSummary,
  ResearchData,
  ResearchSection,
  ResearchSections,
  ResearchSource,
  CompetitorBrand,
  DesignTokens,
  PaletteColor,
  ThemeVariant,
} from '@/lib/types';
import type { PaletteStep } from '@/lib/types';
import type { A11yPair, ColorRole, ColorToken, RefineChange } from '@/lib/types';
import { normalizeTokens } from '@/lib/server/ai';
import { parseBackgroundSuggestion } from '@/lib/server/background-suggestion';
import { getCursorPack } from '@/lib/cursor-packs';
import {
  contrastRatio,
  darkenHex,
  hexToRgb,
  lightenHex,
  rgbToHsl,
} from '@/lib/server/logo-image';

// Prisma row aliases.
type ProjectRow = Project;
type AudienceRow = AudienceProfile;
type AnalysisRow = LogoAnalysis;
type ResearchRow = ResearchReport;
type DesignRow = DesignSpec;
type ThemeRow = DesignTheme;

// ---------- generic JSON helpers ----------

export function safeJsonParse<T>(text: string | null | undefined, fallback: T): T {
  if (!text) return fallback;
  try {
    return JSON.parse(text) as T;
  } catch {
    return fallback;
  }
}

function isPlainObject(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

function stringList(v: unknown, cap: number): string[] {
  if (!Array.isArray(v)) return [];
  return v
    .filter((s): s is string => typeof s === 'string' && s.trim().length > 0)
    .map((s) => s.trim())
    .slice(0, cap);
}

// ---------- research normalization (shared with the research route) ----------

function normalizeSection(raw: unknown, fallbackTitle: string): ResearchSection {
  const r = isPlainObject(raw) ? raw : {};
  const bullets = (Array.isArray(r.bullets) ? r.bullets : [])
    .filter((b): b is string => typeof b === 'string' && b.trim().length > 0)
    .map((b) => b.trim())
    .slice(0, 12);
  return {
    title: typeof r.title === 'string' && r.title.trim() ? r.title.trim() : fallbackTitle,
    body: typeof r.body === 'string' ? r.body : '',
    bullets,
  };
}

function normalizeCompetitors(raw: unknown): {
  title: string;
  body: string;
  brands: CompetitorBrand[];
} {
  const r = isPlainObject(raw) ? raw : {};
  const brands = (Array.isArray(r.brands) ? r.brands : [])
    .map((b) => {
      const o = isPlainObject(b) ? b : {};
      return {
        name: typeof o.name === 'string' ? o.name.trim() : '',
        colors: typeof o.colors === 'string' ? o.colors.trim() : '',
        approach: typeof o.approach === 'string' ? o.approach.trim() : '',
      };
    })
    .filter((b) => b.name.length > 0)
    .slice(0, 8);
  return {
    title: typeof r.title === 'string' && r.title.trim() ? r.title.trim() : 'Competitor logos',
    body: typeof r.body === 'string' ? r.body : '',
    brands,
  };
}

/** Fill every missing/garbage research section with a safe fallback object. */
export function normalizeResearchSections(raw: unknown): ResearchSections {
  const r = isPlainObject(raw) ? raw : {};
  return {
    audiencePsychology: normalizeSection(r.audiencePsychology, 'Audience psychology'),
    trustFactors: normalizeSection(r.trustFactors, 'Trust factors'),
    successfulPatterns: normalizeSection(r.successfulPatterns, 'Successful patterns'),
    competitorLogos: normalizeCompetitors(r.competitorLogos),
    colorTheory: normalizeSection(r.colorTheory, 'Color theory'),
    commonMistakes: normalizeSection(r.commonMistakes, 'Common mistakes'),
  };
}

export function normalizeSources(raw: unknown): ResearchSource[] {
  const list = Array.isArray(raw) ? raw : [];
  return list
    .map((s) => {
      const o = isPlainObject(s) ? s : {};
      return {
        name: typeof o.name === 'string' ? o.name.trim() : '',
        url: typeof o.url === 'string' ? o.url.trim() : '',
        note: typeof o.note === 'string' ? o.note.trim() : '',
      };
    })
    .filter((s) => s.name.length > 0 || s.url.length > 0)
    .slice(0, 12);
}

export function normalizeLogoFeedback(raw: unknown): LogoFeedback {
  const r = isPlainObject(raw) ? raw : {};
  const severities = ['high', 'medium', 'low'];
  const issues: LogoIssue[] = (Array.isArray(r.issues) ? r.issues : [])
    .map((i) => {
      const o = isPlainObject(i) ? i : {};
      return {
        severity: severities.includes(o.severity as string)
          ? (o.severity as LogoIssue['severity'])
          : 'medium',
        title: typeof o.title === 'string' ? o.title.trim() : '',
        detail: typeof o.detail === 'string' ? o.detail.trim() : '',
      };
    })
    .filter((i) => i.title.length > 0 || i.detail.length > 0)
    .slice(0, 5);
  const suggestions: LogoSuggestion[] = (Array.isArray(r.suggestions) ? r.suggestions : [])
    .map((s) => {
      const o = isPlainObject(s) ? s : {};
      return {
        title: typeof o.title === 'string' ? o.title.trim() : '',
        detail: typeof o.detail === 'string' ? o.detail.trim() : '',
      };
    })
    .filter((s) => s.title.length > 0 || s.detail.length > 0)
    .slice(0, 6);
  return {
    verdict: typeof r.verdict === 'string' ? r.verdict : '',
    issues,
    suggestions,
  };
}

// ---------- row → typed-object parsers ----------

export function parseAnalysisRow(row: AnalysisRow | null): AnalysisData | null {
  if (!row) return null;
  const palette = (safeJsonParse<unknown>(row.palette, []) as unknown[]).filter(
    (c): c is PaletteColor => isPlainObject(c) && typeof c.hex === 'string' && /^#[0-9A-Fa-f]{6}$/.test(c.hex),
  );
  const background = parseBackgroundSuggestion(row.backgroundSuggestion);
  return {
    palette,
    styleTags: stringList(safeJsonParse<unknown>(row.styleTags, []), 8),
    mood: row.mood ?? '',
    temperature: row.temperature ?? 'neutral',
    industry: row.industry ?? '',
    audienceGuess: row.audienceGuess ?? '',
    trustSignals: stringList(safeJsonParse<unknown>(row.trustSignals, []), 6),
    description: row.description ?? '',
    ...(background ? { background } : {}),
  };
}

export function parseAudienceRow(row: AudienceRow | null): AudienceData | null {
  if (!row) return null;
  return {
    category: row.category as AudienceData['category'],
    categoryLabel: row.categoryLabel,
    audienceDesc: row.audienceDesc,
    platform: row.platform,
    monetization: row.monetization,
    trustNeed: row.trustNeed,
    notes: row.notes ?? '',
  };
}

export function parseResearchRow(row: ResearchRow | null): ResearchData | null {
  if (!row) return null;
  return {
    status: row.status,
    sections: normalizeResearchSections(safeJsonParse<unknown>(row.sections, {})),
    sources: normalizeSources(safeJsonParse<unknown>(row.sources, [])),
    reviewedAt: row.reviewedAt ? row.reviewedAt.toISOString() : null,
  };
}

/**
 * Design payload for public read-only surfaces (the share page + share API):
 * tokens + markdown + match score + the last refine changelog. Deliberately
 * excludes logoFeedback - the share package stays lightweight and safe.
 */
export function parseShareDesign(
  row: DesignRow | null,
): {
  tokens: DesignTokens;
  markdown: string;
  matchScore: number;
  changes: RefineChange[] | null;
} | null {
  if (!row) return null;
  const tokens = normalizeTokens(safeJsonParse<unknown>(row.tokens, {}));
  const changes = safeJsonParse<unknown>(row.changes, null);
  return {
    tokens,
    markdown: row.markdown ?? '',
    matchScore: row.matchScore,
    changes: Array.isArray(changes) ? (changes as RefineChange[]) : null,
  };
}

export function parseDesignRow(row: DesignRow | null): DesignData | null {
  if (!row) return null;
  // Re-normalize so the stored spec is always a complete DesignTokens object.
  const tokens = normalizeTokens(safeJsonParse<unknown>(row.tokens, {}));
  return {
    tokens,
    markdown: row.markdown ?? '',
    matchScore: row.matchScore,
    logoFeedback: normalizeLogoFeedback(safeJsonParse<unknown>(row.logoFeedback, {})),
  };
}

/** DB theme row → wire ThemeVariant (tokens re-normalized for safety). */
export function parseThemeRow(row: ThemeRow): ThemeVariant {
  return {
    id: row.id,
    name: row.name,
    reason: row.reason,
    score: row.score,
    tokens: normalizeTokens(safeJsonParse<unknown>(row.tokens, {})),
  };
}

export function toProjectSummary(
  project: ProjectRow,
  // List responses pass a 96px thumbnail here so N full-size base64
  // logos never leave the server; detail responses omit the option and
  // ship the real logo.
  opts?: { thumbnailUrl?: string },
): ProjectSummary {
  return {
    id: project.id,
    name: project.name,
    description: project.description ?? '',
    status: project.status,
    logoDataUrl: opts?.thumbnailUrl ?? project.logoData,
    createdAt: project.createdAt.toISOString(),
    updatedAt: project.updatedAt.toISOString(),
  };
}

export function toProjectDetail(
  project: ProjectRow & {
    analysis: AnalysisRow | null;
    audience: AudienceRow | null;
    research: ResearchRow | null;
    design: DesignRow | null;
    themes?: ThemeRow[];
  },
): ProjectDetail {
  return {
    ...toProjectSummary(project),
    analysis: parseAnalysisRow(project.analysis),
    audience: parseAudienceRow(project.audience),
    research: parseResearchRow(project.research),
    design: parseDesignRow(project.design),
    themes: (project.themes ?? []).map(parseThemeRow),
  };
}

// ---------- export artifacts ----------

export const LOGO_EXT_BY_MIME: Record<string, string> = {
  'image/png': 'png',
  'image/jpeg': 'jpg',
  'image/webp': 'webp',
  'image/gif': 'gif',
  'image/svg+xml': 'svg',
};

/** Pure base64 payload of a data URL (no "data:...;base64," prefix). */
export function logoBase64(dataUrl: string): string {
  const idx = (dataUrl ?? '').indexOf(',');
  return idx >= 0 ? dataUrl.slice(idx + 1) : dataUrl ?? '';
}

export function slugifyProjectName(name: string): string {
  const slug = (name ?? '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60);
  return slug || 'mrdesign-project';
}

export function buildMetadataJson(
  project: ProjectRow,
  audience: AudienceRow | null,
  analysis: AnalysisRow | null,
  research: ResearchRow | null,
  design: DesignRow,
): Record<string, unknown> {
  const analysisData = parseAnalysisRow(analysis);
  const researchData = parseResearchRow(research);
  return {
    tool: 'MrDesign.md',
    version: '1.0.0',
    generatedAt: new Date().toISOString(),
    projectName: project.name,
    projectDescription: project.description ?? '',
    category: audience?.category ?? null,
    categoryLabel: audience?.categoryLabel ?? null,
    audienceDesc: audience?.audienceDesc ?? null,
    platform: audience?.platform ?? null,
    monetization: audience?.monetization ?? null,
    trustNeed: audience?.trustNeed ?? null,
    matchScore: design.matchScore,
    logoStyleTags: analysisData?.styleTags ?? [],
    logoMood: analysisData?.mood ?? null,
    researchStatus: researchData?.status ?? null,
    sourcesCount: researchData?.sources.length ?? 0,
  };
}

// ---------- brand sheet SVG ----------

function escapeXml(s: string): string {
  return (s ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function fontStack(family: string): string {
  const serif = ['Playfair Display', 'DM Serif Display', 'Lora', 'Merriweather'];
  if (family === 'JetBrains Mono') return `${family}, monospace`;
  if (serif.includes(family)) return `${family}, serif`;
  return `${family}, sans-serif`;
}

function radiusToPx(value: string, cap = 28): number {
  const match = /([\d.]+)\s*(rem|px)?/.exec(value ?? '');
  if (!match) return 8;
  const n = parseFloat(match[1]);
  if (!Number.isFinite(n)) return 8;
  const px = match[2] === 'rem' ? n * 16 : n;
  return Math.max(0, Math.min(cap, px));
}

const ROLE_ORDER: Array<keyof DesignTokens['colors']> = [
  'primary',
  'primaryForeground',
  'secondary',
  'accent',
  'background',
  'foreground',
  'muted',
  'mutedForeground',
  'border',
  'success',
  'warning',
  'danger',
];

/**
 * Deterministic ~1200x860 SVG brand sheet: header band, 12 role swatches,
 * palette scale strip, typography samples and radius/shadow demo boxes.
 */
export function buildBrandSheetSvg(tokens: DesignTokens): string {
  const { colors, brand, paletteScale, typography, radius } = tokens;
  const primary = colors.primary.hex;
  const onPrimary = colors.primaryForeground.hex;
  const heading = fontStack(typography.heading.family);
  const body = fontStack(typography.body.family);
  const brandName = brand.name || 'Untitled Brand';

  const parts: string[] = [];
  parts.push(
    '<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="880" viewBox="0 0 1200 880">',
  );
  parts.push('<defs>');
  parts.push(
    '<filter id="dfShadowSm" x="-50%" y="-50%" width="200%" height="200%"><feDropShadow dx="0" dy="1" stdDeviation="1" flood-color="#000000" flood-opacity="0.10"/></filter>',
  );
  parts.push(
    '<filter id="dfShadowMd" x="-50%" y="-50%" width="200%" height="200%"><feDropShadow dx="0" dy="2" stdDeviation="2.5" flood-color="#000000" flood-opacity="0.14"/></filter>',
  );
  parts.push(
    '<filter id="dfShadowLg" x="-50%" y="-50%" width="200%" height="200%"><feDropShadow dx="0" dy="5" stdDeviation="5" flood-color="#000000" flood-opacity="0.18"/></filter>',
  );
  parts.push('</defs>');
  parts.push('<rect width="1200" height="880" fill="#FFFFFF"/>');

  // ---- header band ----
  parts.push('<rect width="1200" height="130" fill="' + primary + '"/>');
  parts.push(
    '<text x="48" y="66" font-family="' + heading + '" font-size="44" font-weight="700" fill="' + onPrimary + '">' +
      escapeXml(brandName) +
      '</text>',
  );
  // personality chips
  let chipX = 48;
  for (const p of brand.personality.slice(0, 6)) {
    const label = escapeXml(p);
    const w = Math.round(p.length * 6.8 + 26);
    parts.push(
      '<rect x="' + chipX + '" y="82" width="' + w + '" height="26" rx="13" fill="none" stroke="' + onPrimary + '" stroke-opacity="0.55"/>',
    );
    parts.push(
      '<text x="' + (chipX + w / 2) + '" y="99" text-anchor="middle" font-family="' + body + '" font-size="11" fill="' + onPrimary + '">' +
        label +
        '</text>',
    );
    chipX += w + 10;
  }
  if (brand.voice) {
    parts.push(
      '<text x="1152" y="99" text-anchor="end" font-family="' + body + '" font-size="12" font-style="italic" fill="' + onPrimary + '" fill-opacity="0.85">' +
        escapeXml(brand.voice.slice(0, 60)) +
        '</text>',
    );
  }

  // section label helper
  const sectionLabel = (y: number, text: string) => {
    parts.push(
      '<text x="48" y="' + y + '" font-family="' + body + '" font-size="12" font-weight="600" letter-spacing="2.5" fill="#71717A">' +
        escapeXml(text.toUpperCase()) +
        '</text>',
    );
  };

  // ---- 12 role swatches ----
  sectionLabel(176, 'Color roles');
  const colW = 258;
  const colGap = 24;
  const rows = [192, 318, 444];
  ROLE_ORDER.forEach((role, i) => {
    const token = colors[role];
    const x = 48 + (i % 4) * (colW + colGap);
    const y = rows[Math.floor(i / 4)];
    parts.push(
      '<rect x="' + x + '" y="' + y + '" width="' + colW + '" height="72" rx="10" fill="' + token.hex + '" stroke="#E4E4E7"/>',
    );
    parts.push(
      '<text x="' + x + '" y="' + (y + 92) + '" font-family="' + body + '" font-size="12.5" font-weight="600" fill="#18181B">' +
        escapeXml(role) +
        '</text>',
    );
    parts.push(
      '<text x="' + x + '" y="' + (y + 110) + '" font-family="' + body + '" font-size="11.5" fill="#71717A">' +
        escapeXml(token.hex + ' · ' + token.name) +
        '</text>',
    );
  });

  // ---- palette scale strip ----
  sectionLabel(604, 'Palette scale');
  paletteScale.slice(0, 12).forEach((step: PaletteStep, i: number) => {
    const x = 48 + i * 111;
    parts.push(
      '<rect x="' + x + '" y="618" width="103" height="44" rx="6" fill="' + step.hex + '" stroke="#E4E4E7"/>',
    );
    parts.push(
      '<text x="' + (x + 51.5) + '" y="680" text-anchor="middle" font-family="' + body + '" font-size="11" fill="#71717A">' +
        escapeXml(step.step) +
        '</text>',
    );
  });

  // ---- typography + radius/shadow demos ----
  sectionLabel(712, 'Typography · radius · shadows');
  parts.push(
    '<text x="48" y="796" font-family="' + heading + '" font-size="64" font-weight="700" fill="' + primary + '">Aa</text>',
  );
  parts.push(
    '<text x="190" y="756" font-family="' + heading + '" font-size="20" font-weight="600" fill="#18181B">' +
      escapeXml('The quick brown fox jumps over the lazy dog') +
      '</text>',
  );
  parts.push(
    '<text x="190" y="782" font-family="' + body + '" font-size="15" fill="#52525B">' +
      escapeXml(
        'Body text set in ' + typography.body.family + ' at ' + typography.scale.body + ' - clear, readable and trustworthy.',
      ) +
      '</text>',
  );
  parts.push(
    '<text x="190" y="804" font-family="' + body + '" font-size="11" fill="#71717A">' +
      escapeXml(
        'h1 ' +
          typography.scale.h1 +
          ' · h2 ' +
          typography.scale.h2 +
          ' · h3 ' +
          typography.scale.h3 +
          ' · h4 ' +
          typography.scale.h4 +
          ' · body ' +
          typography.scale.body +
          ' · small ' +
          typography.scale.small +
          ' · caption ' +
          typography.scale.caption,
      ) +
      '</text>',
  );

  const demoBoxes: Array<{ label: string; rx: number; filter: string }> = [
    { label: 'sm · ' + radius.sm, rx: radiusToPx(radius.sm), filter: 'dfShadowSm' },
    { label: 'md · ' + radius.md, rx: radiusToPx(radius.md), filter: 'dfShadowMd' },
    { label: 'lg · ' + radius.lg, rx: radiusToPx(radius.lg), filter: 'dfShadowLg' },
  ];
  demoBoxes.forEach((box, i) => {
    const x = 620 + i * 150;
    parts.push(
      '<rect x="' + x + '" y="736" width="110" height="56" rx="' + box.rx + '" fill="' + colors.background.hex + '" stroke="' + colors.border.hex + '" filter="url(#' + box.filter + ')"/>',
    );
    parts.push(
      '<text x="' + (x + 55) + '" y="812" text-anchor="middle" font-family="' + body + '" font-size="10.5" fill="#71717A">' +
        escapeXml(box.label) +
        '</text>',
    );
  });

  // ---- footer ----
  parts.push(
    '<text x="48" y="850" font-family="' + body + '" font-size="10.5" fill="#A1A1AA">Generated by MrDesign.md · ' +
      escapeXml(new Date().toISOString().slice(0, 10)) +
      '</text>',
  );
  parts.push('</svg>');
  return parts.join('\n');
}

// ---------- .zip export package ----------

export async function buildExportZip(
  project: ProjectRow,
  design: DesignRow,
  audience: AudienceRow | null,
  analysis: AnalysisRow | null,
  research: ResearchRow | null,
): Promise<Buffer> {
  const tokens = parseDesignRow(design)?.tokens ?? normalizeTokens(null);
  const zip = new JSZip();
  // DESIGN.md carries the WCAG contrast appendix (skipped when the
  // markdown already contains it, e.g. the fallback template).
  zip.file('DESIGN.md', appendA11ySection(design.markdown ?? '', tokens));
  zip.file('tokens.json', JSON.stringify(tokens, null, 2));
  zip.file(
    'metadata.json',
    JSON.stringify(buildMetadataJson(project, audience, analysis, research, design), null, 2),
  );
  const ext = LOGO_EXT_BY_MIME[project.logoMime] ?? 'png';
  zip.file(`logo.${ext}`, Buffer.from(logoBase64(project.logoData), 'base64'));
  zip.file('brand-sheet.svg', buildBrandSheetSvg(tokens));
  // Framework + design-tool artifacts (additive since the share/a11y pass).
  zip.file('tailwind.config.ts', tailwindConfig(tokens));
  zip.file('shadcn-theme.css', shadcnThemeCss(tokens));
  zip.file('tokens.css', tokensCss(tokens));
  zip.file('figma-tokens.json', figmaTokensJson(tokens));
  zip.file('a11y-report.md', buildA11yReport(tokens).markdown);
  return zip.generateAsync({ type: 'nodebuffer', compression: 'DEFLATE' });
}

// ---------- shareable config artifacts + WCAG contrast report ----------
//
// Pure functions over normalized DesignTokens. They power the extra export
// artifacts (tailwind.config.ts, shadcn-theme.css, tokens.css,
// figma-tokens.json, a11y-report.md) and the public share payload. No
// dependencies beyond the color primitives in logo-image.ts.

/** shadcn/ui convention: bare HSL triplets without the hsl() wrapper. */
export function hexToHslParts(hex: string): string {
  const { r, g, b } = hexToRgb(hex);
  const { h, s, l } = rgbToHsl(r, g, b);
  return `${Math.round(h)} ${Math.round(s)}% ${Math.round(l)}%`;
}

/** Every surface the derived dark theme needs (superset of ColorRole). */
interface ThemeSurfaces {
  background: string;
  foreground: string;
  card: string;
  popover: string;
  primary: string;
  primaryForeground: string;
  secondary: string;
  muted: string;
  mutedForeground: string;
  accent: string;
  border: string;
  input: string;
  ring: string;
  success: string;
  warning: string;
  danger: string;
}

/** Light-theme surfaces straight from the token roles (card == background). */
function lightSurfaces(tokens: DesignTokens): ThemeSurfaces {
  const c = tokens.colors;
  return {
    background: c.background.hex,
    foreground: c.foreground.hex,
    card: c.background.hex,
    popover: c.background.hex,
    primary: c.primary.hex,
    primaryForeground: c.primaryForeground.hex,
    secondary: c.secondary.hex,
    muted: c.muted.hex,
    mutedForeground: c.mutedForeground.hex,
    accent: c.accent.hex,
    border: c.border.hex,
    input: c.border.hex,
    ring: c.primary.hex,
    success: c.success.hex,
    warning: c.warning.hex,
    danger: c.danger.hex,
  };
}

/**
 * Deterministic dark theme derived from the light tokens: the ink hue flips
 * to the canvas while the primary stays recognizable. The token schema only
 * carries a light theme, so this derivation is the single source for every
 * dark artifact (CSS variables, Figma tokens, contrast measurements).
 */
function deriveDarkColors(colors: DesignTokens['colors']): ThemeSurfaces {
  const background = darkenHex(colors.foreground.hex, 0.82);
  const card = lightenHex(background, 0.06);
  return {
    background,
    foreground: lightenHex(colors.background.hex, 0.9),
    card,
    popover: lightenHex(background, 0.04),
    primary: colors.primary.hex,
    primaryForeground: colors.primaryForeground.hex,
    secondary: darkenHex(colors.secondary.hex, 0.82),
    muted: darkenHex(colors.muted.hex, 0.82),
    mutedForeground: lightenHex(colors.mutedForeground.hex, 0.3),
    accent: darkenHex(colors.accent.hex, 0.78),
    border: lightenHex(background, 0.14),
    input: lightenHex(background, 0.14),
    ring: lightenHex(colors.primary.hex, 0.2),
    success: lightenHex(colors.success.hex, 0.15),
    warning: lightenHex(colors.warning.hex, 0.15),
    danger: lightenHex(colors.danger.hex, 0.15),
  };
}

function fontArrayLiteral(family: string): string {
  return `[${fontStack(family)
    .split(', ')
    .map((part) => JSON.stringify(part))
    .join(', ')}]`;
}

/** Drop-in `tailwind.config.ts` (theme.extend only) from the light tokens. */
export function tailwindConfig(tokens: DesignTokens): string {
  const q = (v: string) => JSON.stringify(v);
  const c = tokens.colors;
  const { typography, radius, shadows } = tokens;
  return `// tailwind.config.ts - generated by MrDesign.md from the "${tokens.brand.name || 'Untitled Brand'}" design tokens.
// theme.extend only, so it merges cleanly into an existing config.
const config = {
  content: ['./src/**/*.{ts,tsx,mdx}'],
  darkMode: 'class',
  theme: {
    extend: {
      colors: {
        background: ${q(c.background.hex)},
        foreground: ${q(c.foreground.hex)},
        card: { DEFAULT: ${q(c.background.hex)}, foreground: ${q(c.foreground.hex)} },
        popover: { DEFAULT: ${q(c.background.hex)}, foreground: ${q(c.foreground.hex)} },
        primary: { DEFAULT: ${q(c.primary.hex)}, foreground: ${q(c.primaryForeground.hex)} },
        secondary: { DEFAULT: ${q(c.secondary.hex)} },
        muted: { DEFAULT: ${q(c.muted.hex)}, foreground: ${q(c.mutedForeground.hex)} },
        accent: { DEFAULT: ${q(c.accent.hex)} },
        border: ${q(c.border.hex)},
        input: ${q(c.border.hex)},
        ring: ${q(c.primary.hex)},
        success: ${q(c.success.hex)},
        warning: ${q(c.warning.hex)},
        danger: ${q(c.danger.hex)},
      },
      fontFamily: {
        heading: ${fontArrayLiteral(typography.heading.family)},
        body: ${fontArrayLiteral(typography.body.family)},
      },
      borderRadius: {
        sm: ${q(radius.sm)},
        md: ${q(radius.md)},
        lg: ${q(radius.lg)},
        full: ${q(radius.full)},
      },
      boxShadow: {
        sm: ${q(shadows.sm)},
        md: ${q(shadows.md)},
        lg: ${q(shadows.lg)},
      },
    },
  },
};

export default config;
`;
}

/** shadcn/ui CSS variables (`:root` + `.dark`), HSL triplets per convention. */
export function shadcnThemeCss(tokens: DesignTokens): string {
  const light = lightSurfaces(tokens);
  const dark = deriveDarkColors(tokens.colors);
  const h = (hex: string) => hexToHslParts(hex);
  const block = (selector: string, s: ThemeSurfaces) =>
    `${selector} {
  --background: ${h(s.background)};
  --foreground: ${h(s.foreground)};
  --card: ${h(s.card)};
  --popover: ${h(s.popover)};
  --primary: ${h(s.primary)};
  --primary-foreground: ${h(s.primaryForeground)};
  --secondary: ${h(s.secondary)};
  --muted: ${h(s.muted)};
  --accent: ${h(s.accent)};
  --border: ${h(s.border)};
  --input: ${h(s.input)};
  --ring: ${h(s.ring)};
  --radius: ${tokens.radius.md};
}`;
  return `/* shadcn-theme.css - generated by MrDesign.md from the "${
    tokens.brand.name || 'Untitled Brand'
  }" design tokens.
   Paste into globals.css and map these variables in your Tailwind config. */

${block(':root', light)}

${block('.dark', dark)}
`;
}

/** Plain CSS custom properties (hex values) for light and dark. */
export function tokensCss(tokens: DesignTokens): string {
  const c = tokens.colors;
  const dark = deriveDarkColors(c);
  const { typography, radius, shadows } = tokens;
  const colorBlock = (s: ThemeSurfaces) =>
    [
      '  /* Color roles */',
      `  --color-primary: ${s.primary};`,
      `  --color-primary-foreground: ${s.primaryForeground};`,
      `  --color-secondary: ${s.secondary};`,
      `  --color-accent: ${s.accent};`,
      `  --color-background: ${s.background};`,
      `  --color-foreground: ${s.foreground};`,
      `  --color-card: ${s.card};`,
      `  --color-muted: ${s.muted};`,
      `  --color-muted-foreground: ${s.mutedForeground};`,
      `  --color-border: ${s.border};`,
      `  --color-input: ${s.input};`,
      `  --color-ring: ${s.ring};`,
      `  --color-success: ${s.success};`,
      `  --color-warning: ${s.warning};`,
      `  --color-danger: ${s.danger};`,
    ].join('\n');
  return `/* ============================================================
   tokens.css - design tokens as CSS custom properties
   Generated by MrDesign.md - brand: ${tokens.brand.name || 'Untitled Brand'}
   Light theme is the default; the dark theme is derived from it.
   ============================================================ */

:root {
${colorBlock(lightSurfaces(tokens))}

  /* Typography */
  --font-heading: ${fontStack(typography.heading.family)};
  --font-body: ${fontStack(typography.body.family)};
  --leading-body: ${typography.body.lineHeight};
  --tracking-heading: ${typography.heading.letterSpacing};

  /* Type scale */
  --text-h1: ${typography.scale.h1};
  --text-h2: ${typography.scale.h2};
  --text-h3: ${typography.scale.h3};
  --text-h4: ${typography.scale.h4};
  --text-body: ${typography.scale.body};
  --text-small: ${typography.scale.small};
  --text-caption: ${typography.scale.caption};

  /* Radius */
  --radius-sm: ${radius.sm};
  --radius-md: ${radius.md};
  --radius-lg: ${radius.lg};
  --radius-full: ${radius.full};

  /* Shadows */
  --shadow-sm: ${shadows.sm};
  --shadow-md: ${shadows.md};
  --shadow-lg: ${shadows.lg};
}

/* ---------- Dark theme (derived from the light tokens) ---------- */

.dark {
${colorBlock(dark)}
}
`;
}

/** Tokens Studio (Figma) JSON export with light and dark theme sets. */
export function figmaTokensJson(tokens: DesignTokens): string {
  const typography = tokens.typography;
  const buildTheme = (s: ThemeSurfaces) => ({
    colors: {
      'bg.default': { value: s.background, type: 'color' },
      'fg.default': { value: s.foreground, type: 'color' },
      'surface.card': { value: s.card, type: 'color' },
      'surface.muted': { value: s.muted, type: 'color' },
      'fg.muted': { value: s.mutedForeground, type: 'color' },
      'action.primary': { value: s.primary, type: 'color' },
      'action.primaryForeground': { value: s.primaryForeground, type: 'color' },
      'action.secondary': { value: s.secondary, type: 'color' },
      'action.accent': { value: s.accent, type: 'color' },
      'stroke.border': { value: s.border, type: 'color' },
      'state.success': { value: s.success, type: 'color' },
      'state.warning': { value: s.warning, type: 'color' },
      'state.danger': { value: s.danger, type: 'color' },
    },
    typography: {
      heading: {
        value: {
          fontFamily: typography.heading.family,
          fontWeight: typography.heading.weights[0] ?? 600,
          letterSpacing: typography.heading.letterSpacing,
        },
        type: 'typography',
      },
      body: {
        value: {
          fontFamily: typography.body.family,
          fontWeight: typography.body.weights[0] ?? 400,
          lineHeight: typography.body.lineHeight,
        },
        type: 'typography',
      },
      'size.h1': { value: typography.scale.h1, type: 'fontSizes' },
      'size.h2': { value: typography.scale.h2, type: 'fontSizes' },
      'size.h3': { value: typography.scale.h3, type: 'fontSizes' },
      'size.h4': { value: typography.scale.h4, type: 'fontSizes' },
      'size.body': { value: typography.scale.body, type: 'fontSizes' },
      'size.small': { value: typography.scale.small, type: 'fontSizes' },
      'size.caption': { value: typography.scale.caption, type: 'fontSizes' },
    },
    radius: {
      sm: { value: tokens.radius.sm, type: 'borderRadius' },
      md: { value: tokens.radius.md, type: 'borderRadius' },
      lg: { value: tokens.radius.lg, type: 'borderRadius' },
      full: { value: tokens.radius.full, type: 'borderRadius' },
    },
    shadow: {
      sm: { value: tokens.shadows.sm, type: 'boxShadow' },
      md: { value: tokens.shadows.md, type: 'boxShadow' },
      lg: { value: tokens.shadows.lg, type: 'boxShadow' },
    },
  });

  return JSON.stringify(
    { light: buildTheme(lightSurfaces(tokens)), dark: buildTheme(deriveDarkColors(tokens.colors)) },
    null,
    2,
  );
}

/** Marker used to detect whether DESIGN.md already carries the appendix. */
export const A11Y_SECTION_HEADER = '### Accessibility (WCAG 2.1 contrast)';

function a11yPairFrom(name: string, fg: string, bg: string, theme: 'light' | 'dark'): A11yPair {
  const ratio = Math.round(contrastRatio(fg, bg) * 100) / 100;
  return {
    name,
    fg,
    bg,
    ratio,
    aa: ratio >= 4.5,
    aaa: ratio >= 7,
    largeTextAa: ratio >= 3,
    theme,
  };
}

/**
 * WCAG 2.1 contrast report over the token color pairs, in BOTH themes.
 * The dark theme is the deterministic derivation from deriveDarkColors, so
 * every measurement is reproducible from tokens.json alone.
 */
export function buildA11yReport(tokens: DesignTokens): { pairs: A11yPair[]; markdown: string } {
  const c = tokens.colors;
  const light = lightSurfaces(tokens);
  const dark = deriveDarkColors(c);
  // secondaryForeground is not part of the declared ColorRole set - measure
  // it only when a token normalization left one behind.
  const maybeSecondaryFg = (c as unknown as Record<string, ColorToken | undefined>)
    .secondaryForeground;
  const secondaryFgHex =
    maybeSecondaryFg && typeof maybeSecondaryFg.hex === 'string' ? maybeSecondaryFg.hex : null;

  const pairs: A11yPair[] = [
    a11yPairFrom('foreground on background (body text)', light.foreground, light.background, 'light'),
    a11yPairFrom('foreground on card (surface text)', light.foreground, light.card, 'light'),
    a11yPairFrom('primaryForeground on primary (button label)', light.primaryForeground, light.primary, 'light'),
    a11yPairFrom('mutedForeground on background (secondary text)', light.mutedForeground, light.background, 'light'),
    a11yPairFrom('accent on background (accent surface)', light.accent, light.background, 'light'),
    a11yPairFrom('primary on background (CTA on page)', light.primary, light.background, 'light'),
    a11yPairFrom('foreground on background (body text)', dark.foreground, dark.background, 'dark'),
    a11yPairFrom('foreground on card (surface text)', dark.foreground, dark.card, 'dark'),
    a11yPairFrom('primaryForeground on primary (button label)', dark.primaryForeground, dark.primary, 'dark'),
    a11yPairFrom('foreground on secondary (secondary button label)', dark.foreground, dark.secondary, 'dark'),
    a11yPairFrom('mutedForeground on background (secondary text)', dark.mutedForeground, dark.background, 'dark'),
    a11yPairFrom('accent on background (accent surface)', dark.accent, dark.background, 'dark'),
    a11yPairFrom('primary on background (CTA on page)', dark.primary, dark.background, 'dark'),
  ];
  if (secondaryFgHex) {
    pairs.splice(
      4,
      0,
      a11yPairFrom('secondaryForeground on secondary (secondary button label)', secondaryFgHex, light.secondary, 'light'),
    );
  }

  const mark = (pass: boolean) => (pass ? 'Pass' : 'Fail');
  const row = (p: A11yPair) =>
    `| ${p.name} | \`${p.fg}\` | \`${p.bg}\` | ${p.ratio.toFixed(2)} | ${mark(p.aa)} | ${mark(p.aaa)} | ${mark(p.largeTextAa)} |`;
  const themeTable = (theme: 'light' | 'dark', title: string) => {
    const rows = pairs.filter((p) => p.theme === theme);
    return [
      `#### ${title}`,
      '',
      '| Pair | Foreground | Background | Ratio | AA >= 4.5 | AAA >= 7 | AA large >= 3 |',
      '| --- | --- | --- | --- | --- | --- | --- |',
      ...rows.map(row),
    ].join('\n');
  };

  const aaCount = pairs.filter((p) => p.aa).length;
  const aaaCount = pairs.filter((p) => p.aaa).length;
  const fails = pairs.length - aaCount;
  let summary = `${aaCount} of ${pairs.length} measured color pairs pass WCAG AA for body text (>= 4.5:1); ${aaaCount} also reach AAA (>= 7:1).`;
  if (fails > 0) {
    summary += ` ${fails} pair${fails === 1 ? ' falls' : 's fall'} below AA - avoid body copy in ${
      fails === 1 ? 'that combination' : 'those combinations'
    } or adjust the colors until they pass.`;
  }

  const markdown = [
    A11Y_SECTION_HEADER,
    '',
    summary,
    '',
    themeTable('light', 'Light theme'),
    '',
    themeTable('dark', 'Dark theme'),
    '',
  ].join('\n');

  return { pairs, markdown };
}

/**
 * Append the measured WCAG contrast appendix to DESIGN.md content.
 * Idempotent: a no-op when the section header is already present, and a
 * no-op when tokens are missing (early states must never crash exports).
 */
export function appendA11ySection(markdown: string, tokens: DesignTokens | null): string {
  const md = markdown ?? '';
  if (!tokens?.colors) return md;
  if (md.includes(A11Y_SECTION_HEADER)) return md;
  const sep = md.trim().length ? '\n\n' : '';
  return `${md.replace(/\s+$/, '')}${sep}${buildA11yReport(tokens).markdown}\n`;
}

// ---------- deterministic fallback DESIGN.md ----------

function googleFontsImport(tokens: DesignTokens): string {
  const fam = (f: string, weights: number[]) =>
    `family=${f.replace(/ /g, '+')}:wght@${[...new Set(weights)].sort((a, b) => a - b).join(';')}`;
  return `@import url('https://fonts.googleapis.com/css2?${fam(
    tokens.typography.heading.family,
    tokens.typography.heading.weights,
  )}&${fam(tokens.typography.body.family, tokens.typography.body.weights)}&display=swap');`;
}

/**
 * Deterministic DESIGN.md template used when the markdown LLM call fails -
 * the design request must never fail because of the markdown step.
 * Structure mirrors the exemplar-trained corpus categories (Overview /
 * Colors / Typography / Layout & Responsive / Elevation & Depth / Shapes /
 * Components / Voice, Motion & Imagery / Logo Usage / Do's and Don'ts /
 * Accessibility).
 */
export function buildFallbackMarkdown(
  project: { name: string; description?: string | null },
  audience: AudienceData | null,
  analysis: AnalysisData | null,
  research: ResearchData | null,
  tokens: DesignTokens,
  matchScore: number,
): string {
  const { colors, brand, typography, radius, shadows } = tokens;
  const trustBullets = research?.sections.trustFactors.bullets.slice(0, 6) ?? [];
  const psychBullets = research?.sections.audiencePsychology.bullets.slice(0, 6) ?? [];
  const trustLines = trustBullets.length
    ? trustBullets.map((b) => `- ${b}`)
    : [
        `- Lead with the strongest trust signal above the fold (audience trust need: ${audience?.trustNeed ?? 'medium'}).`,
        '- Use concrete, specific microcopy instead of vague claims.',
        '- Show real social proof near decision points.',
      ];
  const psychLines = psychBullets.length
    ? psychBullets.map((b) => `- ${b}`)
    : [`- Audience: ${audience?.audienceDesc ?? 'general users'} on ${audience?.platform ?? 'web'} platforms.`];

  const contrast = contrastRatio(colors.primary.hex, colors.primaryForeground.hex).toFixed(2);
  const c = (label: string, hex: string) => `${label} \`${hex}\``;

  // Cursor pack flag (Cursor styles feature) - describes the cursor system in DESIGN.md.
  const cursorPack = getCursorPack(tokens.style?.cursorPack);
  const cursorLines = cursorPack
    ? [
      `- Pack: **${cursorPack.label}** - a full custom cursor set replaces the system cursor across every surface.`,
      '- Mouse state: base cursor on plain surfaces; Link state: pointer cursor on links, buttons and other click targets; Text state: beam cursor inside inputs, textareas and editable regions.',
      '- Implementation: embed the pack as SVG data-URI cursors (`cursor: url(...) x y, fallback`), scoped with `!important` so native cursors never leak through; keep the native keyword fallback for accessibility.',
    ].join('\n')
    : [
      '- System cursors everywhere: `cursor: pointer` on links and buttons, `cursor: text` inside fields, `cursor: not-allowed` on disabled controls.',
      '- Do not hide or replace the system cursor unless a dedicated custom-cursor pack (Windows / macOS / dot / crosshair) is enabled for the whole surface.',
    ].join('\n');

  // Layout redesign flag - describes the whole-page arrangement in DESIGN.md.
  const layoutRedesign = tokens.style?.layoutRedesign;
  const layoutLines =
    layoutRedesign === 'bento'
      ? [
        '- Arrangement: **Bento mosaic** - components compose into an asymmetric card grid on one centered content column (max-width ~1000px).',
        '- Hero stays centered and compact; foundations (buttons + badges) share one row; feature cards form a bento mosaic (first card spans 2 columns, last card spans the full row as a horizontal card).',
        '- Pricing and the testimonial sit side by side in a two-column band of equal height; stats become three tiles; alerts flow into a compact 3-column grid; forms widen to a centered two-column card.',
        '- Alignment rule: every section aligns to the same content column with a consistent 36px vertical rhythm; keep gaps uniform (12-16px) so the mosaic reads as one system.',
      ].join('\n')
      : layoutRedesign === 'split'
        ? [
          '- Arrangement: **Split** - left-aligned hero paired with a product visual card on the right (two columns, ~1.1fr / 0.9fr on a ~1000px content column).',
          '- The hero card reuses brand tokens: mini stat tiles, a trust alert strip and a full-width primary CTA - a believable product surface, not decoration.',
          '- Feature cards become horizontal rows (icon left, text right); pricing and the testimonial sit side by side; stats become three tiles; alerts flow into a compact grid.',
          '- Alignment rule: all section content starts on the same left edge as the hero copy; consistent 36px section rhythm; CTAs left-aligned with the headline.',
        ].join('\n')
        : layoutRedesign === 'editorial'
          ? [
            '- Arrangement: **Editorial** - magazine-style left-aligned layout: oversized headline (~44px, tight -0.03em tracking), small uppercase brand kicker with an accent rule above it.',
            '- Hero copy occupies a ~760px column; CTAs and trust chips left-aligned under the headline; generous top whitespace.',
            '- Feature cards become horizontal rows; pricing and the testimonial sit side by side; the rest of the page aligns to one content column with a consistent 36px rhythm.',
            '- Alignment rule: strong left edge for every section - no centered blocks below the hero; keep line lengths under ~70 characters for readability.',
          ].join('\n')
          : [
            '- Default gallery flow: sections stack vertically in component order; center the hero, keep each section full-width with 24px padding.',
          ];

  const groupedColors = (roles: Array<keyof DesignTokens['colors']>) =>
    roles
      .map((role) => {
        const t = colors[role];
        return `- **${t.name || role}** (\`{colors.${role}}\` - ${t.hex}): ${t.usage}`;
      })
      .join('\n');

  const scaleRow = (
    token: keyof DesignTokens['typography']['scale'],
    weight: number,
    lh: string,
    use: string,
  ) => `| ${token} | ${typography.scale[token]} | ${weight} | ${lh} | ${typography.heading.letterSpacing} | ${use} |`;

  // The template is assigned first so the measured WCAG contrast appendix
  // can be appended below (the fallback path ships it too).
  const template = `# DESIGN.md - ${project.name}

> Agent-ready design system specification generated by MrDesign.md. Paste this file into Cursor, v0, Lovable, Claude Code, or any AI builder to produce consistent, on-brand UI.

## Overview

${brand.name || project.name} serves ${audience?.audienceDesc ?? 'a general audience'} on ${audience?.platform ?? 'web'} platforms. The system is built around one idea: ${brand.voice || 'clear, confident and human communication'} - carried by ${c(colors.primary.name, colors.primary.hex)} as the single accent on a neutral ${c('canvas', colors.background.hex)} / ${c('ink', colors.foreground.hex)} ladder. Logo fit score: ${matchScore}/100.

**Key Characteristics:**

- One accent discipline: ${colors.primary.hex} carries every primary action; ${colors.secondary.hex} is the only secondary signal.
- ${typography.heading.family} headings at weights ${typography.heading.weights.join(', ')} with ${typography.heading.letterSpacing} tracking; ${typography.body.family} body at line-height ${typography.body.lineHeight}.
- Radius language: ${radius.sm} controls → ${radius.md} inputs → ${radius.lg} cards → ${radius.full} pills.
- Depth without heaviness: 1px ${c('border', colors.border.hex)} hairlines plus ${shadows.sm} shadow; nothing floats without need.
- Audience psychology: ${psychLines[0]?.replace(/^- /, '') ?? 'trust-first communication.'}

### Trust strategy (research findings)

${trustLines.join('\n')}

## Colors

### Brand & Accent

${groupedColors(['primary', 'primaryForeground', 'secondary', 'accent'])}

### Surface

${groupedColors(['background', 'muted'])}

### Text

${groupedColors(['foreground', 'mutedForeground'])}

### Semantic & Borders

${groupedColors(['success', 'warning', 'danger', 'border'])}

| Token | Hex | Usage |
| --- | --- | --- |
${ROLE_ORDER.map((role) => `| ${role} | ${colors[role].hex} | ${colors[role].usage} |`).join('\n')}

Palette scale:

| Step | Hex |
| --- | --- |
${tokens.paletteScale.map((s) => `| ${s.step} | ${s.hex} |`).join('\n')}

> Primary on primaryForeground contrast ratio: **${contrast}:1** (WCAG AA target ≥ 4.5:1).

## Typography

\`\`css
${googleFontsImport(tokens)}
\`\`

### Font Family

- **Headings:** ${typography.heading.family} - weights ${typography.heading.weights.join(', ')}, letter-spacing ${typography.heading.letterSpacing}.
- **Body:** ${typography.body.family} - weights ${typography.body.weights.join(', ')}, line-height ${typography.body.lineHeight}.

### Hierarchy

| Token | Size | Weight | Line Height | Letter Spacing | Use |
| --- | --- | --- | --- | --- | --- |
${scaleRow('h1', typography.heading.weights[0] ?? 600, '1.15', 'Page hero - one per view')}
${scaleRow('h2', typography.heading.weights[0] ?? 600, '1.2', 'Major section headings')}
${scaleRow('h3', typography.heading.weights[0] ?? 600, '1.3', 'Card and sub-section titles')}
${scaleRow('h4', typography.heading.weights[1] ?? typography.heading.weights[0] ?? 600, '1.35', 'Inline headings, list titles')}
${scaleRow('body', typography.body.weights[0] ?? 400, typography.body.lineHeight, 'Default body copy')}
${scaleRow('small', typography.body.weights[0] ?? 400, typography.body.lineHeight, 'Secondary body, meta text')}
${scaleRow('caption', typography.body.weights[0] ?? 400, '1.4', 'Badges, chips, fine print')}

### Principles

- One H1 per view; headings stay in the heading family only.
- Body text never below ${typography.scale.small}; captions use ${c('mutedForeground', colors.mutedForeground.hex)}.
- Weight, not size alone, builds hierarchy - stay inside the declared weight set.

### Note on Font Substitutes

If ${typography.heading.family} is unavailable, substitute the closest open-source face (e.g. Inter for geometric sans, JetBrains Mono for code) and preserve the declared weights and tracking.

## Layout & Responsive

### Spacing System

- Base unit: 4px. Scale: 4 / 8 / 12 / 16 / 24 / 32 / 48 / 64 / 96.
- Controls run 12px vertical padding; card interiors 24px; section rhythm 96px desktop / 64px mobile.

### Grid & Container

- 12-column grid, 24px gutters.
- Containers: max-width 1200px, side padding 24px; forms 480px; reading content 720px.

### Whitespace Philosophy

Whitespace is structural: generous section padding does the separating work, hairline borders group content, and no decorative dividers are added.

### Responsive Strategy

#### Breakpoints

| Name | Width | Key Changes |
| --- | --- | --- |
| Mobile | < 768px | Single-column stacks, nav collapses to menu trigger, buttons go full-width |
| Tablet | 768-1023px | 2-up card grids, condensed nav |
| Desktop | ≥ 1024px | Full nav row, 3-up grids, centered 1200px container |

#### Touch Targets

Interactive elements clear 44×44px minimum; the primary button is the largest, highest-priority tap surface.

#### Collapsing Strategy

Nav collapses behind a menu trigger first; card grids reflow 3-up → 2-up → 1-up; the primary CTA never enters the menu.

#### Image Behavior

Imagery runs ${radius.md} rounding, natural light, no heavy filters; below-fold images lazy-load on ${c('muted', colors.muted.hex)} placeholders.

## Elevation & Depth

| Level | Treatment | Use |
| --- | --- | --- |
| 0 - Flat | 1px ${c('border', colors.border.hex)} border, no shadow | Cards, inputs, dividers |
| 1 - Raised | ${shadows.sm} | Hovered / featured cards |
| 2 - Floating | ${shadows.lg} | Modals, dropdowns, toasts |

### Decorative Depth

Depth comes from the ${c('border', colors.border.hex)} hairline plus the ${c('background', colors.background.hex)} → ${c('muted', colors.muted.hex)} surface step; shadow is the last resort, never the default.

## Shapes

### Border Radius Scale

| Token | Value | Use |
| --- | --- | --- |
| sm | ${radius.sm} | Inputs, small controls |
| md | ${radius.md} | Buttons, alerts |
| lg | ${radius.lg} | Cards, modals, panels |
| full | ${radius.full} | Pills, badges, avatars |

### Photography Geometry

Photos sit inside ${radius.lg} corners, edge-to-edge; product imagery is 1:1 or 4:3 on ${c('muted', colors.muted.hex)} wells.

## Components

### Buttons

**\`button-primary\`** - the main action.
- Background \`{colors.primary}\` (${colors.primary.hex}), text \`{colors.primaryForeground}\` (${colors.primaryForeground.hex}), padding 12px 20px, rounded ${radius.md}, font ${typography.scale.small}/${typography.body.family}. Hover: darken background 8%; focus: 2px ${colors.accent.hex} outline offset 2px.

**\`button-secondary\`** (${tokens.buttons.secondary}) - the alternative action.
- Background \`{colors.secondary}\` (${colors.secondary.hex}), text ${colors.primary.hex}, same metrics as primary.

**\`button-outline\`** - low-emphasis bordered action.
- Transparent background, 1px ${colors.border.hex} border, text ${colors.foreground.hex}; hover: background ${colors.muted.hex}.

**\`button-ghost\`** - text-only tertiary action.
- Transparent background and border, text ${colors.primary.hex}; hover: background ${colors.muted.hex}.

**\`button-disabled\`** - non-interactive twin.
- Background ${colors.muted.hex}, text ${colors.mutedForeground.hex}, cursor not-allowed, no hover state.

### Navigation

**\`navbar\`** - height 64px, background ${colors.background.hex}, bottom border ${colors.border.hex}; logo left, links ${colors.foreground.hex}, CTA right (primary button).

### Page layout

${layoutLines}

### Cursor

${cursorLines}

### Inputs & Forms

**\`text-input\`** - 1px border ${colors.border.hex}, rounded ${radius.sm}, padding 10px 12px, background ${colors.background.hex}; focus: border ${colors.primary.hex} + 3px ring ${lightenHex(colors.primary.hex, 0.75)}; error: border ${colors.danger.hex}.

### Pills & Badges

**\`badge\`** - rounded ${radius.full}, padding 4px 10px, font ${typography.scale.caption}; success/warning/danger variants at 12% tint backgrounds.

### Cards & Containers

**\`card\`** - background ${colors.background.hex}, 1px border ${colors.border.hex}, rounded ${radius.lg}, shadow ${shadows.sm}, padding 24px.

**\`alert\`** - rounded ${radius.md}, padding 16px, left accent bar 4px (success ${colors.success.hex} / warning ${colors.warning.hex} / danger ${colors.danger.hex}), background 8% tint of the accent.

**\`modal\`** - overlay rgb(0 0 0 / 0.5), panel rounded ${radius.lg}, shadow ${shadows.lg}, padding 24px, max-width 560px.

**\`pricing-card\`** - card base + highlighted plan border ${colors.primary.hex}, price in ${typography.heading.family} ${typography.scale.h2}, full-width primary CTA.

**\`testimonial\`** - card base, quote in ${typography.body.family} ${typography.scale.body}, author in ${typography.scale.caption} ${colors.mutedForeground.hex}, avatar 40px circle.

### Footer

**\`footer\`** - background ${colors.muted.hex}, text ${colors.mutedForeground.hex}, padding 48px 24px, 12px link spacing.

## Voice, Motion & Imagery

- Tone: ${brand.voice || 'clear, confident and human'}.
- CTA style: specific verbs with outcomes. Examples: "${tokens.previewCopy.heroHeadline}", "${tokens.previewCopy.primaryCta}", "${tokens.previewCopy.secondaryCta}".
- Error tone: plain, blame-free, actionable - "That email doesn't look right - try name@company.com".
- Motion: 150-300ms; entrances 250ms ease-out, exits 150ms ease-in; only opacity, transform and color animate; respect \`prefers-reduced-motion\`.
- Icons: outline style, 1.5-2px stroke, corners matching ${radius.md}. Photos: natural light, subtle ${radius.md} rounding, duotone overlay with ${colors.primary.hex} at 10% for brand moments.

## Logo Usage

- Clear space: padding equal to 50% of the logo height on all sides.
- Minimum sizes: 24px icon height, 96px full-logo width.
- Approved backgrounds: ${analysis?.palette.map((p) => p.hex).slice(0, 4).join(', ') || colors.background.hex} and ${colors.primary.hex}.
- Do: use the logo on white or ${colors.primary.hex}; keep the original aspect ratio.
- Don't: recolor, rotate, stretch or place on busy imagery.
${analysis && matchScore < 70 ? '- Note: check the logo fit report for suggested usage adjustments before launch.' : ''}

## Do's and Don'ts

### Do

- Reserve ${colors.primary.hex} for primary actions only - it is the system's center of gravity.
- Keep the 4px spacing rhythm across controls and cards.
- Show trust signals near money and data moments.
- Set headings in ${typography.heading.family} and body in ${typography.body.family} - two families, no more.
- Bind every component to the tokens above; no ad-hoc values.

### Don't

- Don't use ${colors.primary.hex} for body text or large decorative surfaces.
- Don't mix arbitrary margins (13px, 27px) - stay on the scale.
- Don't hide security or pricing details behind vague copy.
- Don't exceed the declared weight set or add a third font family.
- Don't rely on color alone to convey state; pair it with icon or text.

## Accessibility

- Body text ≥ 4.5:1 contrast; large text and UI edges ≥ 3:1 (WCAG AA minimums). Primary pairing measures ${contrast}:1.
- Focus ring: 2px ${colors.primary.hex} outline with 2px offset, visible on all interactive elements.
- Touch targets ≥ 44×44px; never rely on color alone to convey state.
`;

  // The fallback path also ships the measured WCAG contrast appendix
  // (appendA11ySection is a no-op when the header is already present).
  return appendA11ySection(template, tokens);
}
