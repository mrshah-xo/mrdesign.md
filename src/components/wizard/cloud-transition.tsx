'use client'

import { useEffect, useMemo, useState } from 'react'
import { motion, type Transition } from 'framer-motion'
import { useTheme } from 'next-themes'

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

type SkyPalette = (typeof SKY_LIGHT) | (typeof SKY_DARK)

interface CloudTransitionProps {
  request: CloudRequest
  /** The wall fully covers the viewport - safe to swap views underneath. */
  onCovered: () => void
  /** The wall has fully exited the viewport. */
  onCleared: () => void
}

/* ================================================================
   Static sky painting

   The old wall embedded a LIVE CloudShader canvas - a second viewport
   WebGL context spinning up exactly when the sweep started, fighting
   the background shader for every frame, and the reveal ran on a
   duration tween that SKIPS AHEAD after the view-swap commit stalls
   the main thread (that skip is what made the transition break).

   Now the sky is painted ONCE onto an offscreen 2D canvas (same
   palettes, same aesthetic: gradient sky, horizon haze, sun glow,
   cirrus, clustered puffy clouds with self-shadowing) and cached as a
   bitmap. The sweep is a pure transform of that cached image - no
   WebGL init mid-animation, no second rAF loop - and the movement is
   driven by SPRINGS, which advance by dt per frame: a busy main
   thread pauses the wall briefly instead of letting it jump.
   ================================================================ */

type RGB = [number, number, number]

function hexToRgb(hex: string): RGB {
  const v = hex.replace('#', '')
  return [
    parseInt(v.slice(0, 2), 16),
    parseInt(v.slice(2, 4), 16),
    parseInt(v.slice(4, 6), 16),
  ]
}

function mixRgb(a: RGB, b: RGB, t: number): RGB {
  return [
    a[0] + (b[0] - a[0]) * t,
    a[1] + (b[1] - a[1]) * t,
    a[2] + (b[2] - a[2]) * t,
  ]
}

function rgba([r, g, b]: RGB, a: number): string {
  return `rgba(${Math.round(r)},${Math.round(g)},${Math.round(b)},${a.toFixed(3)})`
}

/** Deterministic PRNG (mulberry32) so a cached sky always paints the same. */
function prng(seed: number) {
  return () => {
    seed |= 0
    seed = (seed + 0x6d2b79f5) | 0
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

/**
 * Cloud depth stack lifted from the background shader's layers: y is the
 * altitude in sky units (1 = top of the viewport), rx/ry the half-size in
 * shader units (1 unit = canvas height), dist drives the atmospheric fade.
 */
const CLOUD_LAYERS = [
  { y: 0.84, rx: 0.2, ry: 0.1, dist: 1 },
  { y: 0.73, rx: 0.24, ry: 0.12, dist: 0.85 },
  { y: 0.6, rx: 0.34, ry: 0.16, dist: 0.55 },
  { y: 0.47, rx: 0.3, ry: 0.15, dist: 0.45 },
  { y: 0.35, rx: 0.46, ry: 0.2, dist: 0.15 },
  { y: 0.2, rx: 0.56, ry: 0.24, dist: 0 },
] as const

function paintCloud(
  ctx: CanvasRenderingContext2D,
  sky: SkyPalette,
  layer: (typeof CLOUD_LAYERS)[number],
  w: number,
  h: number,
  rand: () => number
) {
  const cloud = hexToRgb(sky.cloudColor)
  const skyMid = mixRgb(hexToRgb(sky.skyTopColor), hexToRgb(sky.skyBottomColor), 0.5)
  // Shader shading model, softened for the still: lit = cloud color,
  // shadow = mix(cloud*0.62, sky, 0.5).
  const dim: RGB = [cloud[0] * 0.62, cloud[1] * 0.62, cloud[2] * 0.62]
  const shade = mixRgb(dim, skyMid, 0.5)
  // Atmospheric perspective: far clouds fade into the sky.
  const col = mixRgb(cloud, skyMid, layer.dist * 0.35)
  const shadeCol = mixRgb(shade, skyMid, layer.dist * 0.35)
  const alphaMul = 1 - layer.dist * 0.2

  const cx = rand() * w
  const cy = (1 - layer.y) * h
  const halfW = Math.max(w * 0.08, layer.rx * h)
  const halfH = Math.max(h * 0.05, layer.ry * h)
  const puffR = Math.min(halfW, halfH * 1.7)

  const puff = (ox: number, oy: number, pr: number, color: RGB, alpha: number) => {
    const g = ctx.createRadialGradient(cx + ox, cy + oy, 0, cx + ox, cy + oy, pr)
    g.addColorStop(0, rgba(color, alpha))
    g.addColorStop(0.55, rgba(color, alpha * 0.6))
    g.addColorStop(1, rgba(color, 0))
    ctx.fillStyle = g
    ctx.fillRect(cx + ox - pr, cy + oy - pr, pr * 2, pr * 2)
  }

  // Dome of lit puffs - same envelope as the shader: dome above the
  // center line, flat base below it.
  const puffs = 9 + Math.floor(rand() * 5)
  for (let i = 0; i < puffs; i++) {
    const angle = rand() * Math.PI * 2
    const rr = Math.sqrt(rand()) * 0.85
    const ox = Math.cos(angle) * rr * halfW
    const oyRaw = Math.sin(angle) * rr * halfH
    const oy = oyRaw > 0 ? oyRaw * 0.42 : oyRaw
    puff(ox, oy, puffR * (0.34 + rand() * 0.4), col, 0.85 * alphaMul)
  }

  // Flat-base self-shadowing along the waistline.
  for (let i = 0; i < 3; i++) {
    puff(
      (rand() * 2 - 1) * halfW * 0.55,
      halfH * (0.16 + rand() * 0.22),
      puffR * (0.28 + rand() * 0.2),
      shadeCol,
      0.32 * alphaMul
    )
  }
}

const skyImageCache = new Map<string, string>()

/**
 * Paint one still of the background sky (gradient + haze + sun glow +
 * cirrus + the cloud stack) and cache it as a JPEG data URL keyed by
 * theme and viewport. Returns '' when canvas is unavailable - the wall
 * then falls back to the flat gradient veil.
 */
function paintSkyImage(sky: SkyPalette, isDark: boolean, w: number, h: number): string {
  const key = `${isDark ? 'dark' : 'light'}|${w}x${h}`
  const hit = skyImageCache.get(key)
  if (hit !== undefined) return hit

  const dpr = Math.min(window.devicePixelRatio || 1, 2)
  const canvas = document.createElement('canvas')
  canvas.width = Math.max(2, Math.round(w * dpr))
  canvas.height = Math.max(2, Math.round(h * dpr))
  const ctx = canvas.getContext('2d')
  if (!ctx) return ''
  ctx.scale(dpr, dpr)

  const top = hexToRgb(sky.skyTopColor)
  const bottom = hexToRgb(sky.skyBottomColor)
  const cloud = hexToRgb(sky.cloudColor)

  // 1. The sky gradient itself.
  const skyGrad = ctx.createLinearGradient(0, 0, 0, h)
  skyGrad.addColorStop(0, rgba(top, 1))
  skyGrad.addColorStop(1, rgba(bottom, 1))
  ctx.fillStyle = skyGrad
  ctx.fillRect(0, 0, w, h)

  // 2. Horizon haze band near the bottom.
  const haze = mixRgb(bottom, cloud, 0.12)
  const hazeGrad = ctx.createLinearGradient(0, h * 0.55, 0, h)
  hazeGrad.addColorStop(0, rgba(haze, 0))
  hazeGrad.addColorStop(1, rgba(haze, isDark ? 0.22 : 0.4))
  ctx.fillStyle = hazeGrad
  ctx.fillRect(0, h * 0.55, w, h * 0.45)

  // 3. Soft sun glow, upper right (calmer in dark mode).
  const warm: RGB = [255, 242, 209]
  const sunGrad = ctx.createRadialGradient(w * 0.78, h * 0.1, 0, w * 0.78, h * 0.1, w * 0.32)
  sunGrad.addColorStop(0, rgba(warm, isDark ? 0.1 : 0.26))
  sunGrad.addColorStop(1, rgba(warm, 0))
  ctx.fillStyle = sunGrad
  ctx.fillRect(0, 0, w, h)

  // 4. Thin cirrus wisps, stretched horizontally, high in the sky.
  const cirrusRand = prng(11)
  for (let i = 0; i < 3; i++) {
    const yy = h * (0.08 + cirrusRand() * 0.14)
    const rr = w * (0.4 + cirrusRand() * 0.5)
    ctx.save()
    ctx.translate(w * cirrusRand(), yy)
    ctx.scale(1, 0.045)
    const g = ctx.createRadialGradient(0, 0, 0, 0, 0, rr)
    g.addColorStop(0, rgba(cloud, 0.1))
    g.addColorStop(1, rgba(cloud, 0))
    ctx.fillStyle = g
    ctx.fillRect(-rr, -rr, rr * 2, rr * 2)
    ctx.restore()
  }

  // 5. The cloud stack, far layer first.
  CLOUD_LAYERS.forEach((layer, i) => {
    paintCloud(ctx, sky, layer, w, h, prng(100 + i * 7))
  })

  const url = canvas.toDataURL('image/jpeg', 0.95)
  if (skyImageCache.size > 3) {
    const oldest = skyImageCache.keys().next().value
    if (oldest !== undefined) skyImageCache.delete(oldest)
  }
  skyImageCache.set(key, url)
  return url
}

/* Springs, not duration tweens: framer advances springs by dt each
   frame, so if the view-swap commit briefly stalls the main thread the
   wall HOLDS for a few frames and then glides on - a duration tween
   would skip ahead by the elapsed stall and visibly break. */
const COVER_T: Transition = { type: 'spring', stiffness: 560, damping: 46, mass: 1 }
const REVEAL_T: Transition = { type: 'spring', stiffness: 380, damping: 40, mass: 1 }
const VEIL_IN_T: Transition = { duration: 0.28, ease: 'easeOut' }
const VEIL_OUT_T: Transition = { duration: 0.4, ease: 'easeOut' }

const FEATHER_VW = 8
const PARKED_X = '-100%' // dir 1: parked fully offscreen left
const COVERED_X = '0%' // dir 1: covering the viewport at the swap
const EXIT_X = '100%' // dir 1: exits fully offscreen right

/**
 * Studio <-> Templates view transition: a full-viewport slab of the very
 * sky the landing floats on sweeps across the screen (left -> right
 * toward Templates, mirrored back), fully covering it while the views
 * swap underneath, then glides out to reveal the new section. The slab
 * is a cached still of the background sky, so the pass is transform-only
 * and stays glued to 60fps even while the background shader keeps
 * painting underneath.
 */
export function CloudTransition({ request, onCovered, onCleared }: CloudTransitionProps) {
  const [phase, setPhase] = useState<'cover' | 'reveal'>('cover')
  const { resolvedTheme } = useTheme()
  const isDark = resolvedTheme === 'dark'
  const sky = isDark ? SKY_DARK : SKY_LIGHT

  // The wall mounts only from user interaction (never during SSR), so the
  // viewport is readable synchronously; painting runs once per theme+size
  // and is cached, so sweep frames never wait on anything.
  const skyImage = useMemo(
    () => paintSkyImage(sky, isDark, window.innerWidth, window.innerHeight),
    [sky, isDark]
  )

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

      {/* The travelling sky wall. Transform-only movement of a cached
          bitmap - nothing inside the wall runs its own rAF loop. */}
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
        <div
          className="absolute inset-0"
          style={
            skyImage
              ? {
                  backgroundImage: `url(${skyImage})`,
                  backgroundSize: 'cover',
                  backgroundPosition: 'center',
                }
              : {
                  background: `linear-gradient(180deg, ${sky.skyTopColor} 0%, ${sky.skyBottomColor} 100%)`,
                }
          }
        />
      </motion.div>
    </div>
  )
}
