'use client'

import { useEffect, useState } from 'react'
import { motion, type Transition } from 'framer-motion'
import { useTheme } from 'next-themes'

/**
 * What triggers a sweep. `id` must be bumped for every new sweep so a
 * request landing mid-reveal (rapid toggle) restarts the machine; `dir`
 * picks the sweep direction: +1 the wall enters from the left and exits
 * right (Studio -> Templates), -1 mirrors it (Templates -> Studio).
 */
export type CloudRequest = {
  id: number
  dir: 1 | -1
}

interface CloudTransitionProps {
  request: CloudRequest
  /** The wall fully covers the viewport - safe to swap views underneath. */
  onCovered: () => void
  /** The wall has fully exited the viewport. */
  onCleared: () => void
}

/* Whoosh in (fast, settles into full cover), then a slower glide out. */
const COVER_T: Transition = { duration: 0.55, ease: [0.62, 0.04, 0.3, 1] }
const REVEAL_T: Transition = { duration: 0.62, ease: [0.34, 0.1, 0.24, 1] }
const VEIL_IN_T: Transition = { duration: 0.42, ease: 'easeOut' }
const VEIL_OUT_T: Transition = { duration: 0.55, ease: 'easeOut', delay: 0.05 }

/**
 * The travelling wall is a strip 2.6 viewports wide: a solid cloud band
 * down its middle and a carpet of soft puffs on both edges. Geometry is
 * tuned so that at x = -50% (the covered stop) the SOLID core alone spans
 * the whole viewport - the puffs only ever provide the soft entry/exit
 * silhouette, never the coverage. Core: left 38.5% + width 50% of 260vw
 * = strip coords [100.4vw, 230.4vw], which maps to screen [0, 100vw]
 * exactly at the covered stop.
 */
const CORE_LEFT = '38.5%'
const PUFFS: Array<{ c: number; y: number; w: number; h: number; deep?: boolean; o?: number }> = [
  // trailing (left) carpet - softens the exit frontier
  { c: 3, y: 32, w: 20, h: 56, o: 0.85 },
  { c: 8, y: 74, w: 24, h: 56, o: 0.9 },
  { c: 12, y: 18, w: 22, h: 54, o: 0.88 },
  { c: 19, y: 52, w: 26, h: 74, o: 0.94 },
  { c: 26, y: 86, w: 22, h: 50, o: 0.9 },
  { c: 27, y: 22, w: 24, h: 60 },
  { c: 35, y: 60, w: 28, h: 80, deep: true },
  { c: 41, y: 28, w: 26, h: 64 },
  { c: 47, y: 88, w: 24, h: 52 },
  { c: 51, y: 46, w: 30, h: 84 },
  { c: 59, y: 16, w: 26, h: 58 },
  { c: 62, y: 80, w: 26, h: 58 },
  { c: 70, y: 40, w: 30, h: 86, deep: true },
  { c: 78, y: 72, w: 26, h: 62 },
  { c: 80, y: 20, w: 26, h: 60 },
  { c: 88, y: 48, w: 30, h: 88 },
  { c: 94, y: 74, w: 24, h: 58 },
  { c: 95, y: 26, w: 24, h: 58 },
  { c: 99, y: 50, w: 26, h: 84 },
  // leading (right) carpet - softens the entry frontier
  { c: 161, y: 50, w: 26, h: 84 },
  { c: 165, y: 74, w: 24, h: 58 },
  { c: 166, y: 26, w: 24, h: 58 },
  { c: 172, y: 48, w: 30, h: 88 },
  { c: 180, y: 72, w: 26, h: 62 },
  { c: 182, y: 20, w: 26, h: 60 },
  { c: 190, y: 40, w: 30, h: 86, deep: true },
  { c: 198, y: 16, w: 26, h: 58 },
  { c: 201, y: 80, w: 26, h: 58 },
  { c: 209, y: 46, w: 30, h: 84 },
  { c: 213, y: 88, w: 24, h: 52 },
  { c: 219, y: 28, w: 26, h: 64 },
  { c: 225, y: 60, w: 28, h: 80, deep: true },
  { c: 233, y: 22, w: 24, h: 60 },
  { c: 234, y: 86, w: 22, h: 50, o: 0.9 },
  { c: 241, y: 52, w: 26, h: 74, o: 0.94 },
  { c: 248, y: 18, w: 22, h: 54, o: 0.88 },
  { c: 252, y: 74, w: 24, h: 56, o: 0.9 },
  { c: 257, y: 32, w: 20, h: 56, o: 0.85 },
]

function Puff({ p, rgb }: { p: (typeof PUFFS)[number]; rgb: string }) {
  const solid = `rgba(${rgb},1)`
  return (
    <div
      className="absolute rounded-full"
      style={{
        left: `${p.c}%`,
        top: `${p.y}%`,
        width: `${p.w}%`,
        height: `${p.h}%`,
        transform: 'translate(-50%, -50%)',
        background: `radial-gradient(closest-side, ${solid} 0%, ${solid} 52%, rgba(${rgb},0) 100%)`,
        opacity: p.o ?? 1,
      }}
    />
  )
}

/**
 * Studio <-> Templates view transition: a cloud wall sweeps across the
 * viewport, covering it completely while the two views swap underneath,
 * then glides out to reveal the new section - matching the animated
 * cloud sky the Studio landing already floats on.
 *
 * Two layers carry the effect: an opaque veil (guarantees the swap is
 * never visible, even for a frame) and the travelling puff wall on top
 * (texture + direction). Transform-only animation on the wall; the puffs
 * are static radial gradients, so the sweep stays GPU-cheap.
 */
export function CloudTransition({ request, onCovered, onCleared }: CloudTransitionProps) {
  const [phase, setPhase] = useState<'cover' | 'reveal'>('cover')
  const { resolvedTheme } = useTheme()
  const isDark = resolvedTheme === 'dark'

  // A request landing mid-reveal restarts the sweep from wherever the
  // wall currently is - it reverses organically back into full cover.
  useEffect(() => {
    setPhase('cover')
  }, [request.id])

  const stops =
    request.dir === 1
      ? { start: '-104%', end: '40%' }
      : { start: '40%', end: '-104%' }

  // Light follows the azure sky's warm cloud white; dark lifts the ink
  // night's clouds into a soft mauve so the flash never goes harsh.
  const palette = isDark
    ? { veil: '#e6dfe4', puff: '224,217,221', deep: '198,190,195' }
    : { veil: '#ffffff', puff: '251,248,242', deep: '235,229,218' }

  return (
    <div
      aria-hidden
      className="pointer-events-none fixed inset-0 z-[70] overflow-hidden"
    >
      {/* Opaque veil - the coverage guarantee. Fades in while the wall
          arrives, out while it departs. */}
      <motion.div
        className="absolute inset-0"
        style={{ backgroundColor: palette.veil }}
        initial={{ opacity: 0 }}
        animate={{ opacity: phase === 'cover' ? 1 : 0 }}
        transition={phase === 'cover' ? VEIL_IN_T : VEIL_OUT_T}
      />

      {/* The travelling wall. */}
      <motion.div
        className="absolute left-0"
        style={{
          top: '-15vh',
          width: '260vw',
          height: '130vh',
          willChange: 'transform',
        }}
        initial={{ x: stops.start }}
        animate={{ x: phase === 'cover' ? '-50%' : stops.end }}
        transition={phase === 'cover' ? COVER_T : REVEAL_T}
        onAnimationComplete={(def) => {
          const x = (def as { x?: string } | undefined)?.x
          if (phase === 'cover' && x === '-50%') {
            setPhase('reveal')
            onCovered()
          } else if (phase === 'reveal' && x === stops.end) {
            onCleared()
          }
        }}
      >
        {/* Solid cloud band - alone covers the viewport at the covered
            stop, so the view swap is always hidden. */}
        <div
          className="absolute inset-y-0"
          style={{ left: CORE_LEFT, width: '50%', backgroundColor: `rgb(${palette.puff})` }}
        />
        {PUFFS.map((p, i) => (
          <Puff key={i} p={p} rgb={p.deep ? palette.deep : palette.puff} />
        ))}
      </motion.div>
    </div>
  )
}
