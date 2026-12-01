'use client'

// ============================================================
// TemplateBrandMark - the OFFICIAL brand logo for a template,
// rendered attractively on the system's own canvas color.
//
//   svg  - Simple Icons single-path mark, tinted through a CSS mask
//          with the official brand hex; falls back to the canvas
//          foreground color when the brand hex would disappear.
//   png  - official favicon (full color), placed on a contrast chip
//          so it survives dark canvases.
//   none - typographic monogram in the template's display font.
// ============================================================

import type { TemplateMeta } from '@/lib/templates'

interface RGB {
  r: number;
  g: number;
  b: number;
}

function hexToRgb(hex: string): RGB | null {
  const m = /^#?([0-9A-Fa-f]{6})$/.exec(hex)
  if (!m) return null
  const n = parseInt(m[1], 16)
  return { r: (n >> 16) & 255, g: (n >> 8) & 255, b: n & 255 }
}

/** 0 (indistinguishable) - 1 (max contrast) relative luminance distance. */
function contrastDistance(a: string, b: string): number {
  const ca = hexToRgb(a)
  const cb = hexToRgb(b)
  if (!ca || !cb) return 1
  const lum = (c: RGB) => {
    const f = (v: number) => {
      const s = v / 255
      return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4
    }
    return 0.2126 * f(c.r) + 0.7152 * f(c.g) + 0.0722 * f(c.b)
  }
  return Math.abs(lum(ca) - lum(cb))
}

export function TemplateBrandMark({
  template,
  className = 'size-12',
}: {
  template: Pick<TemplateMeta, 'name' | 'logo' | 'logoKind' | 'logoColor' | 'colors' | 'typography'>;
  /** Tailwind size classes; default size-12. */
  className?: string;
}) {
  const { colors } = template

  // Tintable monochrome mark - pick the brand hex unless it would melt
  // into the canvas, then use the canvas foreground instead.
  if (template.logo && template.logoKind === 'svg') {
    const brand = template.logoColor ?? ''
    const tint =
      brand && contrastDistance(brand, colors.bg) > 0.25 ? brand : colors.fg
    return (
      <span
        aria-hidden="true"
        className={className}
        style={{
          backgroundColor: tint,
          maskImage: `url(${template.logo})`,
          maskSize: 'contain',
          maskRepeat: 'no-repeat',
          maskPosition: 'center',
          WebkitMaskImage: `url(${template.logo})`,
          WebkitMaskSize: 'contain',
          WebkitMaskRepeat: 'no-repeat',
          WebkitMaskPosition: 'center',
        }}
      />
    )
  }

  // Full-color official favicon - a neutral chip keeps it visible on
  // dark canvases without altering the mark itself.
  if (template.logo) {
    return (
      <span
        className={`${className} flex items-center justify-center overflow-hidden rounded-xl bg-white/90 shadow-sm ring-1 ring-black/10`}
      >
        <img
          src={template.logo}
          alt=""
          className="h-[72%] w-[72%] object-contain"
          loading="lazy"
        />
      </span>
    )
  }

  // No mark available - typographic monogram in the brand's own type.
  return (
    <span
      aria-hidden="true"
      className={`${className} flex items-center justify-center`}
      style={{
        fontFamily: template.typography.display?.stack,
        fontWeight: template.typography.display?.weight ?? 800,
        color: colors.fg,
      }}
    >
      <span className="translate-y-[-2%] text-[0.55em] leading-none uppercase tracking-wide">
        {template.name.charAt(0)}
      </span>
    </span>
  )
}
