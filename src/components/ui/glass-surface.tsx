'use client'

import type { ReactNode } from 'react'
import { useTheme } from 'next-themes'
import { cn } from '@/lib/utils'
import { LiquidGlass } from '@/components/ui/liquid-glass'
import { useAppearance } from '@/lib/client/appearance'

type GlassSurfaceProps = {
  children: ReactNode
  /** Classes applied to the surface in both modes (layout, padding). */
  className?: string
  /** Classes applied only when the LiquidGlass lens renders (glass preset). */
  glassClassName?: string
  /** Classes applied only to the plain fallback surface (other presets). */
  fallbackClassName?: string
  contentClassName?: string
  /** data-slot passthrough so preset CSS keeps targeting the surface. */
  slot?: string
  /** LiquidGlass lens tuning (glass preset only). Omitted values fall back
      to theme-aware defaults: dark surfaces stay darker and diffuse more
      so text over bright backdrops keeps its contrast. */
  radius?: number
  bevelDepth?: number
  scale?: number
  aberration?: number
  frost?: number
  tint?: number
}

/**
 * Appearance-aware surface. With the Glass UI preset it renders the
 * Aceternity LiquidGlass lens - a Snell's-law displacement that truly
 * refracts whatever sits behind it. Every other preset (Classic / Brutal /
 * Soft) degrades to a plain div, so those looks stay untouched. Swap is
 * reactive: flipping the preset in the appearance panel re-renders every
 * GlassSurface in the app at once.
 */
export function GlassSurface({
  children,
  className,
  glassClassName,
  fallbackClassName,
  contentClassName,
  slot,
  radius = 999,
  bevelDepth = 12,
  scale = 30,
  aberration = 2,
  frost,
  tint,
}: GlassSurfaceProps) {
  const { uiStyle } = useAppearance()
  const { resolvedTheme } = useTheme()
  const isDark = resolvedTheme === 'dark'

  // Theme-aware lens: in dark mode a milky white body would swallow the
  // text, so the body tint drops and the frost rises (diffuses bright
  // backdrops - clouds, hero art - behind the content).
  const effTint = tint ?? (isDark ? 0.06 : 0.14)
  const effFrost = frost ?? (isDark ? 0.9 : 0.45)

  if (uiStyle === 'glass') {
    return (
      <LiquidGlass
        radius={radius}
        bevelDepth={bevelDepth}
        scale={scale}
        aberration={aberration}
        frost={effFrost}
        tint={effTint}
        className={cn(className, glassClassName)}
        contentClassName={contentClassName}
        data-slot={slot}
      >
        {children}
      </LiquidGlass>
    )
  }

  return (
    <div data-slot={slot} className={cn(className, fallbackClassName)}>
      {children}
    </div>
  )
}
