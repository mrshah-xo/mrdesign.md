'use client'

// ============================================================
// TemplateBrandMark - the neutral mark for a template tile:
// a typographic monogram (first letter of the brand name) set in
// the template's own display type and foreground color.
//
// It deliberately does NOT render official brand logos. Real
// trademark marks (Apple, BMW, Ferrari...) in a monetized product's
// gallery are a takedown risk no disclaimer fully covers - the
// analyses stay (independent, MIT-licensed text) but the marks go.
// ============================================================

import type { TemplateMeta } from '@/lib/templates'

export function TemplateBrandMark({
  template,
  className = 'size-12',
}: {
  template: Pick<TemplateMeta, 'name' | 'colors' | 'typography'>;
  /** Tailwind size classes; default size-12. */
  className?: string;
}) {
  return (
    <span
      aria-hidden="true"
      className={`${className} flex items-center justify-center`}
      style={{
        fontFamily: template.typography.display?.stack,
        fontWeight: template.typography.display?.weight ?? 800,
        color: template.colors.fg,
      }}
    >
      <span className="translate-y-[-2%] text-[0.55em] leading-none uppercase tracking-wide">
        {template.name.charAt(0)}
      </span>
    </span>
  )
}
