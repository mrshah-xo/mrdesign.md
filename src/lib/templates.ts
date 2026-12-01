// ============================================================
// Template library - normalized DESIGN.md collection.
//
// Source: VoltAgent/awesome-design-md (independent design-system
// analyses of 84 popular brands), converted by
// scripts/build-templates.mjs into:
//   src/data/templates/index.json  - this file's data
//   public/templates/{slug}.md     - the raw DESIGN.md files
//
// The JSON is statically imported, so the gallery renders with zero
// network round-trips; live counters (installs/saves) come from the
// /api/templates route and are merged on top.
// ============================================================

import raw from '@/data/templates/index.json'

export interface TemplateColorSet {
  /** Chosen page canvas (already polarity-corrected for dark-first brands). */
  bg: string;
  /** Chosen text color (max contrast vs bg). */
  fg: string;
  /** CTA / action color (contrast-checked vs bg). */
  primary: string;
  /** Most saturated brand color. */
  accent: string;
  /** Card swatch strip, saturated first. */
  swatches: string[];
}

export interface TemplateDisplayType {
  role: string;
  /** Original family name from the analysis ("Nike Futura ND"). */
  family: string;
  /** CSS font stack approximating the family. */
  stack: string;
  weight: number;
  /** CSS letter-spacing. */
  tracking: string;
  uppercase: boolean;
  size: number;
}

export interface TemplateBodyType {
  role: string;
  family: string;
  stack: string;
  lineHeight: string;
}

export interface TemplateMeta {
  slug: string;
  name: string;
  category: string;
  categoryLabel: string;
  /** One-line tagline from the upstream README ("Athletic retail. Monochrome UI..."). */
  tagline: string;
  description: string;
  /** True when the chosen canvas is dark. */
  dark: boolean;
  colors: TemplateColorSet;
  typography: { display: TemplateDisplayType | null; body: TemplateBodyType | null };
  radius: Record<string, string>;
  /** Official brand mark: monochrome SVG (tintable) or full-color favicon PNG. */
  logo?: string;
  /** "svg" = single-path mark tinted via CSS mask; "png" = official favicon. */
  logoKind?: 'svg' | 'png';
  /** Official brand hex for the svg tint; the UI falls back to fg on low contrast. */
  logoColor?: string;
  /** Canonical upstream DESIGN.md path (the provenance clue agents can follow). */
  sourceUrl?: string;
}

export interface TemplateCategory {
  id: string;
  label: string;
  count: number;
}

export interface TemplateStats {
  installs: number;
  saves: number;
}

export interface TemplateBestFor {
  id: string;
  slugs: string[];
}

export interface TemplateLibrary {
  categories: TemplateCategory[];
  bestFor: Record<string, TemplateBestFor>;
  templates: TemplateMeta[];
  /** License of the upstream corpus ("MIT"). */
  license?: string;
  /** Upstream repository (provenance for agents and humans). */
  repoUrl?: string;
}

const library = raw as unknown as TemplateLibrary

export function getTemplateLibrary(): TemplateLibrary {
  return library
}

export function getTemplate(slug: string): TemplateMeta | undefined {
  return library.templates.find((t) => t.slug === slug)
}

/** Curated "best for" rows, resolved to template metas (skips unknown slugs). */
export function getBestFor(): Array<{ key: string; meta: TemplateBestFor; templates: TemplateMeta[] }> {
  return Object.entries(library.bestFor).map(([key, meta]) => ({
    key,
    meta,
    templates: meta.slugs
      .map((s) => getTemplate(s))
      .filter((t): t is TemplateMeta => !!t),
  }))
}
