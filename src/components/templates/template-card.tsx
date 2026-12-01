'use client'

// ============================================================
// TemplateCard - gallery card for a prebuilt DESIGN.md template.
// Shows the system's palette, type flavor and stats; clicking
// opens the detail overlay.
// ============================================================

import { Bookmark, Download } from 'lucide-react'

import type { TemplateMeta } from '@/lib/templates'

export interface TemplateCardData extends TemplateMeta {
  installs: number;
  saves: number;
}

export function TemplateCard({
  template,
  reason,
  onOpen,
}: {
  template: TemplateCardData;
  /** Optional recommendation reason chip ("primary hue sits next to your logo"). */
  reason?: string;
  onOpen: () => void;
}) {
  const c = template.colors
  const swatches = c.swatches.slice(0, 5)

  return (
    <button
      type="button"
      onClick={onOpen}
      className="group flex flex-col overflow-hidden rounded-lg border border-border bg-card text-left shadow-sm transition-shadow duration-200 hover:shadow-md focus-visible:ring-2 focus-visible:ring-primary focus-visible:outline-none"
      aria-label={`Open the ${template.name} template`}
    >
      {/* Palette canvas - a mini abstract of the system's surfaces */}
      <div
        className="relative flex h-28 flex-col justify-between p-4"
        style={{ backgroundColor: c.bg, color: c.fg }}
      >
        <span
          className="max-w-full truncate pr-20 text-[13px] font-bold uppercase tracking-wide"
          style={{
            fontFamily: template.typography.display?.stack,
            fontWeight: template.typography.display?.weight ?? 800,
            letterSpacing: template.typography.display?.tracking ?? '0',
          }}
        >
          {template.name}
        </span>
        <div className="flex items-center gap-1.5">
          {swatches.map((hex) => (
            <span
              key={hex}
              className="size-4 rounded-full border border-black/10"
              style={{ backgroundColor: hex }}
            />
          ))}
        </div>
        {/* CTA pill preview */}
        <span
          className="absolute top-4 right-4 rounded-full px-3 py-1 text-[11px] font-semibold"
          style={{
            backgroundColor: c.primary,
            color: c.primary.toLowerCase() === c.bg.toLowerCase() ? c.fg : '#ffffff',
          }}
        >
          Get started
        </span>
      </div>

      <div className="flex flex-1 flex-col gap-2 p-4">
        <div className="flex items-center gap-2">
          <h3 className="text-sm font-semibold text-gray-900 dark:text-gray-50">{template.name}</h3>
          {template.dark && (
            <span className="rounded-full border border-border px-1.5 py-0.5 text-[10px] font-medium text-muted-foreground">
              dark
            </span>
          )}
        </div>
        <p className="line-clamp-2 text-xs leading-relaxed text-muted-foreground">{template.tagline}</p>
        {reason && (
          <p className="text-[11px] font-medium text-primary">{reason}</p>
        )}
        <div className="mt-auto flex items-center gap-3 pt-1 text-[11px] text-muted-foreground">
          <span className="inline-flex items-center gap-1">
            <Download className="size-3" />
            {(template.installs ?? 0).toLocaleString()}
          </span>
          <span className="inline-flex items-center gap-1">
            <Bookmark className="size-3" />
            {(template.saves ?? 0).toLocaleString()}
          </span>
          <span className="ml-auto text-[11px] text-muted-foreground/80">{template.categoryLabel}</span>
        </div>
      </div>
    </button>
  )
}
