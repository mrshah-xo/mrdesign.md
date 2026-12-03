'use client'

import { GlassSurface } from '@/components/ui/glass-surface'

interface FooterProps {
  /** Landing view: footer sits transparently on the full-bleed cloud sky. */
  overSky?: boolean
}

export function Footer({ overSky = false }: FooterProps) {
  // Over the sky the footer stays clear so the clouds keep flowing; on
  // regular chrome the Glass preset turns the strip into a liquid-glass
  // band, other presets keep the muted strip.
  if (overSky) {
    return (
      <footer className="relative mt-auto pb-[env(safe-area-inset-bottom)]">
        <div className="mx-auto w-full max-w-7xl px-4 py-4 text-center">
          <span className="font-identity text-lg leading-relaxed text-white/80 [text-shadow:0_1px_2px_rgb(0_0_0/0.18)]">
            MrDesign.md
          </span>
        </div>
      </footer>
    )
  }

  return (
    <footer className="relative mt-auto pb-[env(safe-area-inset-bottom)]">
      <GlassSurface
        slot="panel"
        radius={0}
        bevelDepth={0}
        scale={18}
        aberration={1}
        frost={0.5}
        tint={0.08}
        className="border-t"
        glassClassName="border-white/30 shadow-[inset_0_1px_0_rgb(255_255_255/0.35)]"
        fallbackClassName="border-border bg-muted/60"
      >
        <div className="mx-auto w-full max-w-7xl px-4 py-4 text-center">
          {/* Wordmark in the identity font - the footer's only brand moment. */}
          <span className="font-identity text-lg leading-relaxed text-muted-foreground">
            MrDesign.md
          </span>
        </div>
      </GlassSurface>
    </footer>
  )
}
