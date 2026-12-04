'use client'

import { useEffect, useState } from 'react'
import { motion, type Transition } from 'framer-motion'
import { useTheme } from 'next-themes'
import { CloudShader } from '@/components/ui/cloud-shader'

/**
 * What triggers a sweep. `id` must be bumped for every new sweep so a
 * request landing mid-reveal restarts the machine; `dir` picks the sweep
 * direction: +1 the wall enters from the left and exits right (Studio ->
 * Templates), -1 mirrors it (Templates -> Studio).
 */
export type CloudRequest = {
  id: number
  dir: 1 | -1
}

/**
 * The exact sky palettes the full-bleed landing background uses. Shared
 * from here so the view-transition wall renders the very same sky the
 * Studio floats on (the background CloudShader itself is untouched).
 */
export const SKY_LIGHT = {
  speed: 0.9,
  count: 5,
  cloudColor: '#fbf8f2',
  skyTopColor: '#3f7fc1',
  skyBottomColor: '#9cc4e7',
} as const

export const SKY_DARK = {
  speed: 0.9,
  count: 5,
  cloudColor: '#b5aeb6',
  skyTopColor: '#0a0a0d',
  skyBottomColor: '#1e1418',
} as const

interface CloudTransitionProps {
  request: CloudRequest
  /** The wall fully covers the viewport - safe to swap views underneath. */
  onCovered: () => void
  /** The wall has fully exited the viewport. */
  onCleared: () => void
}

/* Springs, not duration tweens: framer advances springs by dt each
   frame, so if the view-swap commit briefly stalls the main thread the
   wall HOLDS for a few frames and then glides on - a duration tween
   would skip ahead by the elapsed stall and visibly break. Same feel
   and pace as the original fast tweens (0.42s cover / 0.5s reveal). */
const COVER_T: Transition = { type: 'spring', stiffness: 560, damping: 46, mass: 1 }
const REVEAL_T: Transition = { type: 'spring', stiffness: 380, damping: 40, mass: 1 }
const VEIL_IN_T: Transition = { duration: 0.3, ease: 'easeOut' }
const VEIL_OUT_T: Transition = { duration: 0.42, ease: 'easeOut' }

/**
 * The travelling wall is an exactly-viewport-sized slab of the very sky
 * the landing floats on - the same CloudShader component and palette,
 * with the internal clock sped up so the clouds billow and drift hard
 * during the pass. A mask feathers both frontiers so the wall reads as
 * a rolling cloud bank instead of a sliding rectangle. Keeping the
 * canvas at viewport size (not a wider slab) is deliberate: it matches
 * the background shader's proven per-frame cost, so the sweep never
 * starves the rAF loop the rest of the UI's springs ride on.
 *
 * Coverage is guaranteed by the opaque veil beneath: it reaches full
 * opacity before the wall's center stop, so the view swap - committed
 * exactly at the stop - is never visible, while the feathered cloud
 * edges dissolve into the identical sky gradient.
 */
const FEATHER_VW = 8
const PARKED_X = '-100%' // dir 1: parked fully offscreen left
const COVERED_X = '0%' // dir 1: covering the viewport at the swap
const EXIT_X = '100%' // dir 1: exits fully offscreen right

/**
 * Studio <-> Templates view transition: the animated cloud sky itself
 * sweeps across the viewport (left -> right toward Templates, mirrored
 * back), covering the screen while the two views swap underneath, then
 * glides out to reveal the new section.
 */
export function CloudTransition({ request, onCovered, onCleared }: CloudTransitionProps) {
  const [phase, setPhase] = useState<'cover' | 'reveal'>('cover')
  const { resolvedTheme } = useTheme()
  const isDark = resolvedTheme === 'dark'
  const sky = isDark ? SKY_DARK : SKY_LIGHT

  // A request landing mid-reveal restarts the sweep from wherever the
  // wall currently is - it reverses organically back into full cover.
  useEffect(() => {
    setPhase('cover')
  }, [request.id])

  const stops =
    request.dir === 1
      ? { start: PARKED_X, end: EXIT_X }
      : { start: EXIT_X, end: PARKED_X }

  const maskImage = `linear-gradient(to right, transparent 0%, #000 ${FEATHER_VW}vw, #000 calc(100% - ${FEATHER_VW}vw), transparent 100%)`

  return (
    <div
      aria-hidden
      className="pointer-events-none fixed inset-0 z-[70] overflow-hidden"
    >
      {/* Insurance veil under the wall - a flat version of the same sky
          gradient. Fades in while the wall arrives, out while it departs,
          so even a frame of imperfect alignment never exposes the swap. */}
      <motion.div
        className="absolute inset-0"
        style={{
          background: `linear-gradient(180deg, ${sky.skyTopColor} 0%, ${sky.skyBottomColor} 100%)`,
        }}
        initial={{ opacity: 0 }}
        animate={{ opacity: phase === 'cover' ? 1 : 0 }}
        transition={phase === 'cover' ? VEIL_IN_T : VEIL_OUT_T}
      />

      {/* The travelling sky wall. Transform-only movement; the shader
          canvas inside keeps its own fast-drifting rAF loop. */}
      <motion.div
        className="absolute left-0"
        style={{
          top: '-12vh',
          width: '100vw',
          height: '124vh',
          willChange: 'transform',
          WebkitMaskImage: maskImage,
          maskImage,
        }}
        initial={{ x: stops.start }}
        animate={{ x: phase === 'cover' ? COVERED_X : stops.end }}
        transition={phase === 'cover' ? COVER_T : REVEAL_T}
        onAnimationComplete={(def) => {
          const x = (def as { x?: string } | undefined)?.x
          if (phase === 'cover' && x === COVERED_X) {
            setPhase('reveal')
            onCovered()
          } else if (phase === 'reveal' && x === stops.end) {
            onCleared()
          }
        }}
      >
        <CloudShader
          speed={11}
          count={6}
          cloudColor={sky.cloudColor}
          skyTopColor={sky.skyTopColor}
          skyBottomColor={sky.skyBottomColor}
          className="absolute inset-0 h-full w-full"
        />
      </motion.div>
    </div>
  )
}
