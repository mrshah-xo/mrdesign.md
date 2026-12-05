'use client'

import { Button } from '@/components/ui/button'
import { GlassSurface } from '@/components/ui/glass-surface'

interface FooterProps {
  /** Landing view: footer sits transparently on the full-bleed cloud sky. */
  overSky?: boolean
  /** Replays the first-visit welcome guide (announcement + video demo). */
  onOpenWelcome?: () => void
}

export function Footer({ overSky = false, onOpenWelcome }: FooterProps) {
  // Over the sky the footer stays clear so the clouds keep flowing; on
  // regular chrome the Glass preset turns the strip into a liquid-glass
  // band, other presets keep the muted strip.
  if (overSky) {
    return (
      <footer className="relative mt-auto pb-[env(safe-area-inset-bottom)]">
        <div className="mx-auto flex w-full max-w-7xl items-center justify-center gap-3 px-4 py-4 text-center">
          <span className="font-identity text-lg leading-relaxed text-white/80 [text-shadow:0_1px_2px_rgb(0_0_0/0.18)]">
            MrDesign.md
          </span>
          {onOpenWelcome && (
            <button
              type="button"
              onClick={onOpenWelcome}
              className="rounded-full border border-white/35 px-3 py-1 text-[11px] font-medium text-white/75 transition-colors hover:bg-white/10 hover:text-white focus-visible:ring-2 focus-visible:ring-white/50 focus-visible:outline-none [text-shadow:0_1px_2px_rgb(0_0_0/0.18)]"
            >
              Welcome guide
            </button>
          )}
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
          {onOpenWelcome && (
            <>
              <span
                aria-hidden
                className="mx-2.5 inline-block h-3 w-px bg-border align-middle"
              />
              <Button
                variant="link"
                onClick={onOpenWelcome}
                className="h-auto p-0 text-xs font-normal text-muted-foreground underline-offset-4 hover:text-foreground hover:underline"
              >
                Welcome guide
              </Button>
            </>
          )}
        </div>
      </GlassSurface>
    </footer>
  )
}
