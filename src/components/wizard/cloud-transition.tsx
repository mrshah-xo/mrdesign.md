'use client'

import { useEffect, useMemo, useRef, useState, type CSSProperties } from 'react'
import { motion, useReducedMotion, type Transition } from 'framer-motion'
import { useTheme } from 'next-themes'

/**
 * What triggers a sweep. `id` must be bumped for every new sweep so a
 * request landing mid-scene restarts the machine; `dir` picks the sweep
 * direction: +1 the wall enters from the left and exits right (Studio ->
 * Templates), -1 mirrors it. `label` is the destination page name - it
 * is read live from wherever the user navigated to and spelled out one
 * independently animated letter at a time while the sky holds.
 */
export type CloudRequest = {
  id: number
  dir: 1 | -1
  label: string
}

/**
 * The exact sky palettes the full-bleed landing background uses. Shared
 * from here so the transition wall renders the very same sky the Studio
 * floats on (the background CloudShader itself is untouched).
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

/**
 * The transition's recovered typeface. Before the Astryx font-chain fix
 * resolved var(--font-inter) at :root, the html font-family collapsed to
 * Tailwind's preflight fallback, so this title drew in the OS face -
 * Segoe UI on Windows, SF Pro on macOS, Helvetica/Arial elsewhere - and
 * never Inter. Declared as a constant and applied INLINE on both the
 * eyebrow and the big word: the Astryx stylesheet's
 * `:where(h1..h6) { font-family: var(--font-family-heading) }` rule beats
 * plain inheritance, so the h2 needs an inline declaration of its own.
 * Scoped to the transition only - the rest of the app keeps the Apple
 * stack with the Inter substitute.
 */
const TRANSITION_FONT =
  '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Helvetica Neue", "Noto Sans", Arial, sans-serif'

/**
 * Shared white -> icy gradient clip for the title glyphs. Used by BOTH
 * the animated per-letter spans and the static fallback spans (reduced
 * motion / low-end devices), so every path speaks the same language.
 */
const GLYPH_GRADIENT: CSSProperties = {
  backgroundImage: 'linear-gradient(180deg, #ffffff 4%, #f0f7ff 46%, #c2dcf3 100%)',
  WebkitBackgroundClip: 'text',
  backgroundClip: 'text',
  color: 'transparent',
}

/* ================================================================
   Low-end device probe - resolved ONCE per session.

   The per-letter choreography runs one motion span per glyph, each
   with its own spring, blur filter and rotation. On weak hardware the
   software compositor cannot keep up, so those devices get the title
   scene as plain static glyph spans (same gradient clip) with only
   the prewarmed sky stills - no band drift, no foreground cumulus.

   Detection (both conditions ANDed):
   - hardwareConcurrency <= 4 AND deviceMemory <= 4
   - deviceMemory undefined (Firefox/Safari) means UNKNOWN memory: a
     device only counts as low-end there if hardwareConcurrency <= 2.
   ================================================================ */
let lowEndDevice: boolean | null = null

function isLowEndDevice(): boolean {
  if (lowEndDevice !== null) return lowEndDevice
  if (typeof navigator === 'undefined') {
    lowEndDevice = false
    return lowEndDevice
  }
  const cores = navigator.hardwareConcurrency
  const memory = (navigator as Navigator & { deviceMemory?: number }).deviceMemory
  if (typeof memory === 'number') {
    lowEndDevice = typeof cores === 'number' && cores <= 4 && memory <= 4
  } else {
    // Unknown deviceMemory: only a very weak CPU count marks low-end.
    lowEndDevice = typeof cores === 'number' && cores <= 2
  }
  return lowEndDevice
}

/* ================================================================
   Static sky painting - the no-second-WebGL rule

   A second WebGL context spinning up exactly when the sweep starts
   blocks the main thread for one to three seconds (shader compile on
   the software rasterizer) - measured rAF gaps of 1.2-3.5s, frames
   starving mid-animation. So NOTHING in the transition creates a GL
   context. The sky is painted ONCE onto offscreen 2D canvases - same
   palettes, same aesthetic as the background shader (gradient sky,
   horizon haze, sun glow, cirrus, clustered puffy clouds with
   self-shadowing) - cached as image data URLs, and moved exclusively
   with GPU-composited transforms and opacity:

   Layer 1  sky still          - opaque backdrop inside the wall
   Layer 1.5 cloud band still  - transparent mid clouds drifting
                                 slowly INSIDE the wall (parallax)
   Layer 2  page-name letters  - oversized gradient typography
   Layer 3  cumulus still      - the big foreground cloud drifting
                                 IN FRONT of the letters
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
 * One puff of cloud - a radial gradient with a soft skirt, the same
 * envelope every cloud in this project is built from.
 */
function puff(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  r: number,
  col: RGB,
  a: number
) {
  const g = ctx.createRadialGradient(x, y, 0, x, y, r)
  g.addColorStop(0, rgba(col, a))
  g.addColorStop(0.55, rgba(col, a * 0.6))
  g.addColorStop(1, rgba(col, 0))
  ctx.fillStyle = g
  ctx.fillRect(x - r, y - r, r * 2, r * 2)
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

/**
 * A flat-based cumulus cluster: dome of lit puffs above the centerline,
 * self-shadowed waist below it, everything faded by atmospheric
 * distance. Shared by the sky backdrop, the drifting band and the
 * foreground cumulus so the whole sequence speaks one cloud language.
 */
function paintCluster(
  ctx: CanvasRenderingContext2D,
  sky: SkyPalette,
  cx: number,
  cy: number,
  halfW: number,
  halfH: number,
  dist: number,
  seed: number
) {
  const cloud = hexToRgb(sky.cloudColor)
  const skyMid = mixRgb(hexToRgb(sky.skyTopColor), hexToRgb(sky.skyBottomColor), 0.5)
  const dim: RGB = [cloud[0] * 0.62, cloud[1] * 0.62, cloud[2] * 0.62]
  const shade = mixRgb(dim, skyMid, 0.5)
  // Atmospheric perspective: far clouds fade into the sky.
  const col = mixRgb(cloud, skyMid, dist * 0.35)
  const shadeCol = mixRgb(shade, skyMid, dist * 0.35)
  const alphaMul = 1 - dist * 0.2
  const puffR = Math.min(halfW, halfH * 1.7)
  const rand = prng(seed)

  const puffs = 9 + Math.floor(rand() * 5)
  for (let i = 0; i < puffs; i++) {
    const angle = rand() * Math.PI * 2
    const rr = Math.sqrt(rand()) * 0.85
    const ox = Math.cos(angle) * rr * halfW
    const oyRaw = Math.sin(angle) * rr * halfH
    const oy = oyRaw > 0 ? oyRaw * 0.42 : oyRaw
    puff(ctx, cx + ox, cy + oy, puffR * (0.34 + rand() * 0.4), col, 0.85 * alphaMul)
  }

  for (let i = 0; i < 3; i++) {
    puff(
      ctx,
      cx + (rand() * 2 - 1) * halfW * 0.55,
      cy + halfH * (0.16 + rand() * 0.22),
      puffR * (0.28 + rand() * 0.2),
      shadeCol,
      0.32 * alphaMul
    )
  }
}

const skyCache = new Map<string, string>()

/**
 * Paint one still of the background sky (gradient + haze + sun glow +
 * cirrus + the cloud stack) and cache it, keyed by theme and viewport.
 * The left/right cloud-bank feather is BAKED into the alpha channel
 * instead of a CSS mask - masks force the whole slab through an
 * offscreen buffer whose first raster stalls the software compositor.
 * Returns '' when canvas is unavailable - the wall then falls back to
 * the flat gradient veil.
 */
function paintSkyStill(sky: SkyPalette, isDark: boolean, w: number, h: number): string {
  const key = `sky|${isDark ? 'dark' : 'light'}|${w}x${h}`
  const hit = skyCache.get(key)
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
    const cxp = prng(100 + i * 7)() * w
    const cyp = (1 - layer.y) * h
    paintCluster(ctx, sky, cxp, cyp, Math.max(w * 0.08, layer.rx * h), Math.max(h * 0.05, layer.ry * h), layer.dist, 200 + i * 13)
  })

  // 6. Baked cloud-bank feather: erase the left and right frontiers
  // with the same 8vw ramp the CSS mask used to apply.
  const featherW = w * (FEATHER_VW / 100)
  const leftFeather = ctx.createLinearGradient(0, 0, featherW, 0)
  leftFeather.addColorStop(0, 'rgba(0,0,0,0)')
  leftFeather.addColorStop(1, 'rgba(0,0,0,1)')
  ctx.globalCompositeOperation = 'destination-in'
  ctx.fillStyle = leftFeather
  ctx.fillRect(0, 0, featherW, h)
  const rightFeather = ctx.createLinearGradient(w - featherW, 0, w, 0)
  rightFeather.addColorStop(0, 'rgba(0,0,0,1)')
  rightFeather.addColorStop(1, 'rgba(0,0,0,0)')
  ctx.fillStyle = rightFeather
  ctx.fillRect(w - featherW, 0, featherW, h)
  ctx.globalCompositeOperation = 'source-over'

  const url = canvas.toDataURL('image/png')
  if (skyCache.size > 4) {
    const oldest = skyCache.keys().next().value
    if (oldest !== undefined) skyCache.delete(oldest)
  }
  skyCache.set(key, url)
  return url
}

const bandCache = new Map<string, string>()

/**
 * Paint the transparent mid-altitude cloud band that drifts INSIDE the
 * wall while everything else moves - the parallax layer that keeps the
 * sky alive without a second WebGL context. Three clusters at different
 * depths, keyed by theme and viewport.
 */
function paintCloudBandStill(sky: SkyPalette, isDark: boolean, w: number, h: number): string {
  const key = `band|${isDark ? 'dark' : 'light'}|${w}x${h}`
  const hit = bandCache.get(key)
  if (hit !== undefined) return hit

  const dpr = Math.min(window.devicePixelRatio || 1, 2)
  const canvas = document.createElement('canvas')
  canvas.width = Math.max(2, Math.round(w * 1.3 * dpr))
  canvas.height = Math.max(2, Math.round(h * 0.55 * dpr))
  const ctx = canvas.getContext('2d')
  if (!ctx) return ''
  ctx.scale(dpr, dpr)
  const W = w * 1.3
  const H = h * 0.55

  paintCluster(ctx, sky, W * 0.3, H * 0.42, W * 0.11, H * 0.16, 0.55, 301)
  paintCluster(ctx, sky, W * 0.66, H * 0.55, W * 0.13, H * 0.18, 0.4, 313)
  paintCluster(ctx, sky, W * 0.86, H * 0.22, W * 0.065, H * 0.085, 0.8, 327)

  const url = canvas.toDataURL('image/png')
  if (bandCache.size > 4) {
    const oldest = bandCache.keys().next().value
    if (oldest !== undefined) bandCache.delete(oldest)
  }
  bandCache.set(key, url)
  return url
}

const cumulusCache = new Map<string, string>()

/**
 * Paint the big foreground cumulus with a transparent background and
 * cache it per theme. Three lobes (main mass + two shoulders), a dome
 * of lit puffs over a flat self-shadowed base, a warm rim on the
 * sun-facing tops and a soft haze skirt - larger and closer than the
 * band clouds, so it reads as the front-most depth layer.
 */
function paintCumulusStill(sky: SkyPalette, isDark: boolean): string {
  const key = isDark ? 'dark' : 'light'
  const hit = cumulusCache.get(key)
  if (hit) return hit

  const W = 760
  const H = 430
  const dpr = Math.min(window.devicePixelRatio || 1, 2)
  const canvas = document.createElement('canvas')
  canvas.width = Math.round(W * dpr)
  canvas.height = Math.round(H * dpr)
  const ctx = canvas.getContext('2d')
  if (!ctx) return ''
  ctx.scale(dpr, dpr)

  const cloud = hexToRgb(sky.cloudColor)
  const skyMid = mixRgb(hexToRgb(sky.skyTopColor), hexToRgb(sky.skyBottomColor), 0.5)
  const shade = mixRgb([cloud[0] * 0.58, cloud[1] * 0.58, cloud[2] * 0.58], skyMid, 0.55)
  const warm: RGB = isDark ? cloud : [255, 248, 231]

  // Atmospheric haze skirt behind the mass.
  const hazeRand = prng(31)
  for (let i = 0; i < 3; i++) {
    puff(
      ctx,
      W * (0.3 + hazeRand() * 0.4),
      H * (0.55 + hazeRand() * 0.2),
      W * (0.22 + hazeRand() * 0.1),
      mixRgb(cloud, skyMid, 0.5),
      isDark ? 0.05 : 0.1
    )
  }

  // Main body + two shoulder lobes - one asymmetric cumulus.
  const lobes = [
    { cx: W * 0.46, cy: H * 0.58, rx: W * 0.33, ry: H * 0.26, puffs: 26, seed: 41 },
    { cx: W * 0.73, cy: H * 0.66, rx: W * 0.19, ry: H * 0.16, puffs: 12, seed: 47 },
    { cx: W * 0.25, cy: H * 0.68, rx: W * 0.16, ry: H * 0.13, puffs: 10, seed: 53 },
  ]

  for (const lobe of lobes) {
    const rand = prng(lobe.seed)
    for (let i = 0; i < lobe.puffs; i++) {
      const angle = rand() * Math.PI * 2
      const rr = Math.sqrt(rand()) * 0.85
      const ox = Math.cos(angle) * rr * lobe.rx
      const oyRaw = Math.sin(angle) * rr * lobe.ry
      // Dome above the centerline, flat base below it.
      const oy = oyRaw > 0 ? oyRaw * 0.42 : oyRaw
      const lit = oy < 0
      // Warm rim where the sun (upper right) hits.
      const sunlit = lit && ox > 0
      const col = sunlit ? mixRgb(cloud, warm, 0.35) : cloud
      puff(ctx, lobe.cx + ox, lobe.cy + oy, lobe.ry * (0.5 + rand() * 0.55), col, lit ? 0.8 : 0.7)
    }
    // Self-shadowed waistline along the flat base.
    for (let i = 0; i < 4; i++) {
      puff(
        ctx,
        lobe.cx + (rand() * 2 - 1) * lobe.rx * 0.6,
        lobe.cy + lobe.ry * (0.12 + rand() * 0.24),
        lobe.ry * (0.3 + rand() * 0.25),
        shade,
        isDark ? 0.4 : 0.34
      )
    }
  }

  // Broad soft shadow under the base so the cloud reads as floating.
  const under = ctx.createRadialGradient(W * 0.48, H * 0.78, 0, W * 0.48, H * 0.78, W * 0.3)
  under.addColorStop(0, rgba(shade, isDark ? 0.3 : 0.24))
  under.addColorStop(1, rgba(shade, 0))
  ctx.fillStyle = under
  ctx.fillRect(0, H * 0.5, W, H * 0.5)

  const url = canvas.toDataURL('image/png')
  cumulusCache.set(key, url)
  return url
}

/**
 * Paint every still the transition will need into the caches AND force
 * their image decode, so the first click sweeps immediately - called
 * from the shell on idle, long before any navigation. Missing caches
 * fall back to paint-on-demand.
 */
export function prewarmCloudStills(isDark: boolean, w: number, h: number) {
  const sky = isDark ? SKY_DARK : SKY_LIGHT
  const urls = [paintSkyStill(sky, isDark, w, h), paintCloudBandStill(sky, isDark, w, h), paintCumulusStill(sky, isDark)]
  for (const url of urls) {
    if (!url) continue
    const img = new Image()
    img.src = url
    img.decode?.().catch(() => {})
  }
}

/* Springs, not duration tweens: framer advances springs by dt each
   frame, so if the view-swap commit briefly stalls the main thread the
   wall HOLDS for a few frames and then glides on - a duration tween
   would skip ahead by the elapsed stall and visibly break. The letters
   run on springs for the same reason: they animate exactly when the
   swap commit lands underneath. */
const COVER_T: Transition = { type: 'spring', stiffness: 560, damping: 46, mass: 1 }
const REVEAL_T: Transition = { type: 'spring', stiffness: 380, damping: 40, mass: 1 }
const VEIL_IN_T: Transition = { duration: 0.3, ease: 'easeOut' }
const VEIL_OUT_T: Transition = { duration: 0.42, ease: 'easeOut' }

/* Title-scene choreography. The wall parks covering the screen, the
   destination name flies in one letter at a time, the foreground
   cumulus drifts across the typography, then the word dissolves
   upward as the wall sweeps out to reveal the new page. */
const LETTER_STAGGER_S = 0.045
const TITLE_HOLD_MS = 1350
const BAND_DRIFT_S = 2.6

const FEATHER_VW = 8
const PARKED_X = '-100%' // dir 1: parked fully offscreen left
const COVERED_X = '0%' // dir 1: covering the viewport at the swap
const EXIT_X = '100%' // dir 1: exits fully offscreen right

type Phase = 'cover' | 'title' | 'reveal'

/**
 * Studio <-> Templates <-> Skills view transition, in three scenes:
 * 1. COVER - the painted sky wall sweeps across the viewport.
 * 2. TITLE - parked on the sky, the destination page name appears as
 *    individually animated letters (each with its own direction,
 *    rotation, blur and spring) while a large foreground cumulus
 *    drifts across the typography, in front of it, and the mid cloud
 *    band keeps parallax-drifting inside the wall.
 * 3. REVEAL - the word dissolves upward and the sky glides away,
 *    uncovering the new section.
 */
export function CloudTransition({ request, onCovered, onCleared }: CloudTransitionProps) {
  const [phase, setPhaseState] = useState<Phase>('cover')
  const phaseRef = useRef<Phase>('cover')
  const setPhase = (p: Phase) => {
    phaseRef.current = p
    setPhaseState(p)
  }
  const { resolvedTheme } = useTheme()
  const isDark = resolvedTheme === 'dark'
  const sky = isDark ? SKY_DARK : SKY_LIGHT

  // Graceful-degradation paths. Reduced motion keeps the sequence but
  // strips every flight: the wall covers instantly, the title word
  // crossfades as ONE element and the wall fades away. Low-end devices
  // (resolved once, see isLowEndDevice) keep the sweeping wall but drop
  // the per-letter motion spans, the band drift and the foreground
  // cumulus - gradient glyphs and the ENTERING eyebrow stay, so the
  // scene still reads on-brand.
  const prefersReducedMotion = useReducedMotion() === true
  const lowEnd = useMemo(() => isLowEndDevice(), [])
  const staticWord = prefersReducedMotion || lowEnd
  const stillLayersOnly = prefersReducedMotion || lowEnd

  const vw = typeof window !== 'undefined' ? window.innerWidth : 1440
  const vh = typeof window !== 'undefined' ? window.innerHeight : 900

  const letters = useMemo(() => request.label.split(''), [request.label])
  const skyStill = useMemo(() => paintSkyStill(sky, isDark, vw, vh), [sky, isDark, vw, vh])
  const bandStill = useMemo(() => paintCloudBandStill(sky, isDark, vw, vh), [sky, isDark, vw, vh])
  const cloudStill = useMemo(() => paintCumulusStill(sky, isDark), [sky, isDark])

  // A request landing mid-reveal reverses the sweep back into cover;
  // a request landing while parked on the title scene skips the sweep
  // entirely (the wall already covers everything) and just recommits
  // the pending view, restarting the title choreography.
  useEffect(() => {
    if (phaseRef.current === 'title') {
      onCovered()
      return
    }
    setPhase('cover')
  }, [request.id])

  // Reduced motion has no cover sweep: the wall renders already covering
  // the viewport, so the swap commits immediately and the word crossfades
  // in. Also self-heals if reduced motion flips on mid-sequence.
  useEffect(() => {
    if (!prefersReducedMotion) return
    if (phaseRef.current === 'cover') {
      setPhase('title')
      onCovered()
    }
  }, [request.id, prefersReducedMotion])

  // Title hold: the word lives for a beat, then dissolves as the
  // wall starts gliding away.
  useEffect(() => {
    if (phase !== 'title') return
    const t = setTimeout(() => setPhase('reveal'), TITLE_HOLD_MS)
    return () => clearTimeout(t)
  }, [phase, request.id])

  const stops =
    request.dir === 1
      ? { start: PARKED_X, end: EXIT_X }
      : { start: EXIT_X, end: PARKED_X }

  // Deterministic per-letter choreography: a hash of the letter index
  // and the request id - every transition spells its word with a fresh
  // (but stable within the request) motion path. Four movement classes
  // rotate by position: rise from below, horizontal glide, drop from
  // above, diagonal drift.
  const h = (n: number) => {
    const x = Math.sin(n * 127.1 + request.id * 0.618) * 43758.5453
    return x - Math.floor(x)
  }

  // dir +1: the atmosphere flows left -> right, and so does the cloud.
  const drift = request.dir === 1 ? { from: '-88vw', to: '118vw' } : { from: '118vw', to: '-88vw' }
  const bandDrift = request.dir === 1 ? { from: '-4%', to: '3%' } : { from: '3%', to: '-4%' }

  const wordSize = `clamp(28px, ${(126 / Math.max(letters.length, 1)).toFixed(2)}vw, 200px)`
  const wordGlow = isDark
    ? 'drop-shadow(0 10px 34px rgba(0,0,0,0.45))'
    : 'drop-shadow(0 10px 34px rgba(20,50,90,0.28))'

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
        animate={{ opacity: phase === 'reveal' ? 0 : 1 }}
        transition={phase === 'reveal' ? VEIL_OUT_T : VEIL_IN_T}
      />

      {/* The travelling sky wall: the painted still (its cloud-bank
          feather is baked into the alpha channel) + the drifting
          mid-altitude band, moved exclusively by transforms. The slab
          is exactly viewport-sized - the overscan the live shader
          needed against edge bleed does not apply to a painted still. */}
      <motion.div
        className="absolute left-0"
        style={{
          top: 0,
          width: '100vw',
          height: '100vh',
          willChange: 'transform',
        }}
        initial={prefersReducedMotion ? { x: COVERED_X, opacity: 1 } : { x: stops.start }}
        animate={
          prefersReducedMotion
            ? // No sweep: the wall sits covering the viewport and fades
              // out at the end instead of gliding away.
              { x: COVERED_X, opacity: phase === 'reveal' ? 0 : 1 }
            : { x: phase === 'reveal' ? stops.end : COVERED_X }
        }
        transition={
          prefersReducedMotion
            ? { duration: 0.3, ease: 'easeOut' }
            : phase === 'cover'
              ? COVER_T
              : REVEAL_T
        }
        onAnimationComplete={(def) => {
          const d = def as { x?: string; opacity?: number } | undefined
          if (prefersReducedMotion) {
            // The reduced wall never travels - it clears when its exit
            // fade lands.
            if (phaseRef.current === 'reveal' && d?.opacity === 0) onCleared()
            return
          }
          const x = (d as { x?: string } | undefined)?.x
          if (phaseRef.current === 'cover' && x === COVERED_X) {
            setPhase('title')
            onCovered()
          } else if (phaseRef.current === 'reveal' && x === stops.end) {
            onCleared()
          }
        }}
      >
        {skyStill ? (
          <img
            src={skyStill}
            alt=""
            draggable={false}
            className="absolute inset-0 h-full w-full"
            style={{ objectFit: 'cover' }}
          />
        ) : (
          <div
            className="absolute inset-0"
            style={{
              background: `linear-gradient(180deg, ${sky.skyTopColor} 0%, ${sky.skyBottomColor} 100%)`,
            }}
          />
        )}
        {bandStill &&
          (stillLayersOnly ? (
            // Static path: the band still renders as a plain image - no
            // drift animation to pay for.
            <img
              src={bandStill}
              alt=""
              draggable={false}
              className="absolute left-0 w-[130%]"
              style={{ top: '26%', opacity: isDark ? 0.75 : 0.9 }}
            />
          ) : (
            <motion.img
              src={bandStill}
              alt=""
              draggable={false}
              className="absolute left-0 w-[130%]"
              style={{ top: '26%', opacity: isDark ? 0.75 : 0.9, willChange: 'transform' }}
              initial={{ x: bandDrift.from }}
              animate={{ x: bandDrift.to }}
              transition={{ duration: BAND_DRIFT_S, ease: 'easeInOut' }}
            />
          ))}
      </motion.div>

      {/* Scene two: the destination name + the foreground cloud.
          Keyed by request id so a retarget restarts the choreography. */}
      {phase !== 'cover' && (
        <div key={request.id} className="absolute inset-0">
          {staticWord ? (
            /* Static path - reduced motion or low-end device. NO per-letter
               motion spans: plain spans carry the same gradient clip and
               the ENTERING eyebrow keeps its quiet small-caps styling.
               ONE container crossfade handles the in/out - no glyph flight,
               rotation or blur. Low-end devices appear instantly (no
               entrance fade at all); reduced motion crossfades in. */
            <motion.div
              className="absolute inset-0 flex flex-col items-center justify-center"
              style={{
                transform: 'translateY(-3vh)',
                fontFamily: TRANSITION_FONT,
              }}
              initial={lowEnd ? { opacity: 1 } : { opacity: 0 }}
              animate={{ opacity: phase === 'reveal' ? 0 : 1 }}
              transition={{ duration: phase === 'reveal' ? 0.28 : 0.4, ease: 'easeOut' }}
            >
              <p
                className="mb-[2.5vh] text-[11px] font-medium uppercase"
                style={{
                  letterSpacing: '0.42em',
                  textIndent: '0.42em',
                  color: isDark ? 'rgba(255,255,255,0.58)' : 'rgba(255,255,255,0.85)',
                  textShadow: '0 1px 14px rgba(20,50,90,0.35)',
                }}
              >
                entering
              </p>
              <h2
                className="flex select-none"
                style={{
                  fontSize: wordSize,
                  fontWeight: 700,
                  letterSpacing: '0.055em',
                  lineHeight: 1,
                  transform: 'scaleY(1.05)',
                  filter: wordGlow,
                  // Inline so it beats the Astryx heading rule.
                  fontFamily: TRANSITION_FONT,
                }}
              >
                {letters.map((ch, i) => (
                  <span key={i} className="inline-block" style={GLYPH_GRADIENT}>
                    {ch === ' ' ? '\u00A0' : ch}
                  </span>
                ))}
              </h2>
            </motion.div>
          ) : (
            /* Layer 2 - oversized gradient typography, one letter per
                motion span. Each letter self-carries the white -> icy
                gradient (background-clip travels with its own glyph) and
                gets its own direction, rotation, blur and spring. */
            <div
              className="absolute inset-0 flex flex-col items-center justify-center"
            style={{
              transform: 'translateY(-3vh)',
              // Covers the ENTERING eyebrow (a <p>, plain inheritance).
              fontFamily: TRANSITION_FONT,
            }}
          >
            <motion.p
              className="mb-[2.5vh] text-[11px] font-medium uppercase"
              style={{
                letterSpacing: '0.42em',
                textIndent: '0.42em',
                color: isDark ? 'rgba(255,255,255,0.58)' : 'rgba(255,255,255,0.85)',
                textShadow: '0 1px 14px rgba(20,50,90,0.35)',
              }}
              initial={{ opacity: 0, y: 14, filter: 'blur(4px)' }}
              animate={
                phase === 'title'
                  ? { opacity: 1, y: 0, filter: 'blur(0px)', transition: { duration: 0.5, delay: 0.12, ease: 'easeOut' } }
                  : { opacity: 0, transition: { duration: 0.24 } }
              }
            >
              entering
            </motion.p>
            <h2
              className="flex select-none"
              style={{
                fontSize: wordSize,
                fontWeight: 700,
                letterSpacing: '0.055em',
                lineHeight: 1,
                transform: 'scaleY(1.05)',
                filter: wordGlow,
                // Inline so it beats the Astryx heading rule
                // (:where(h1..h6) { font-family: var(--font-family-heading) }).
                fontFamily: TRANSITION_FONT,
              }}
            >
              {letters.map((ch, i) => {
                const cls = i % 4
                const sx = h(i * 3 + 1) > 0.5 ? 1 : -1
                const sy = h(i * 5 + 2) > 0.5 ? 1 : -1
                let x0 = 0
                let y0 = 0
                if (cls === 0) {
                  // Rises from below - vertical travel.
                  x0 = sx * (12 + h(i * 7 + 3) * 26)
                  y0 = 110 + h(i * 11 + 4) * 70
                } else if (cls === 1) {
                  // Glides horizontally across the atmosphere.
                  x0 = sx * (90 + h(i * 7 + 3) * 70)
                  y0 = sy * (16 + h(i * 11 + 4) * 28)
                } else if (cls === 2) {
                  // Drops in from above.
                  x0 = sx * (12 + h(i * 7 + 3) * 26)
                  y0 = -(110 + h(i * 11 + 4) * 70)
                } else {
                  // Diagonal drift.
                  x0 = sx * (55 + h(i * 7 + 3) * 45)
                  y0 = -sy * (60 + h(i * 11 + 4) * 55)
                }
                const rot = (h(i * 13 + 5) * 2 - 1) * 6.5
                const blur = 6 + h(i * 17 + 6) * 8
                const scale = 0.88 + h(i * 19 + 7) * 0.24
                const delay = i * LETTER_STAGGER_S + h(i * 23 + 8) * 0.04
                return (
                  <motion.span
                    key={i}
                    className="inline-block"
                    style={{
                      ...GLYPH_GRADIENT,
                      willChange: 'transform, opacity, filter',
                    }}
                    initial={{
                      opacity: 0,
                      x: x0,
                      y: y0,
                      rotate: rot,
                      scale,
                      filter: `blur(${blur.toFixed(1)}px)`,
                    }}
                    animate={
                      phase === 'title'
                        ? {
                            opacity: 1,
                            x: 0,
                            y: 0,
                            rotate: 0,
                            scale: 1,
                            filter: 'blur(0px)',
                            transition: {
                              type: 'spring',
                              stiffness: 170 + h(i * 29 + 9) * 110,
                              damping: 17 + h(i * 31 + 10) * 8,
                              mass: 1,
                              delay,
                            },
                          }
                        : phase === 'reveal'
                          ? {
                              opacity: 0,
                              y: -(70 + h(i * 37 + 12) * 80),
                              x: (h(i * 41 + 13) * 2 - 1) * 30,
                              rotate: (h(i * 43 + 14) * 2 - 1) * 5,
                              filter: 'blur(11px)',
                              transition: { duration: 0.34, ease: 'easeIn', delay: i * 0.022 },
                            }
                          : { opacity: 0, transition: { duration: 0.15 } }
                    }
                  >
                    {ch === ' ' ? '\u00A0' : ch}
                  </motion.span>
                )
              })}
            </h2>
            </div>
          )}

          {/* Layer 3 - the foreground cumulus, in front of the type. It
              crosses the lower half of the word, partially covering the
              letter bottoms as it passes, on a slow overdamped spring
              so a busy thread holds it instead of letting it jump.
              Pure motion layer - static paths (reduced motion / low-end)
              skip it entirely so the word stays readable. */}
          {!stillLayersOnly && cloudStill && (
            <motion.div
              className="absolute left-0"
              style={{
                top: '40vh',
                width: 'clamp(300px, 62vw, 620px)',
                willChange: 'transform, opacity',
              }}
              initial={{ x: drift.from, y: '1.2vh', opacity: 0.97 }}
              animate={
                phase === 'title'
                  ? { x: drift.to, y: ['1.2vh', '-0.6vh', '0.9vh'], opacity: 0.97 }
                  : { opacity: 0 }
              }
              transition={{
                x: { type: 'spring', stiffness: 22, damping: 26, mass: 1.2 },
                y: { duration: 1.7, times: [0, 0.5, 1], ease: 'easeInOut' },
                opacity: phase === 'title'
                  ? { duration: 0.4, ease: 'easeOut' }
                  : { duration: 0.45, ease: 'easeOut' },
              }}
            >
              <img
                src={cloudStill}
                alt=""
                className="h-auto w-full"
                style={{
                  filter: isDark
                    ? 'blur(1.2px) drop-shadow(0 16px 30px rgba(0,0,0,0.35))'
                    : 'blur(1.2px) drop-shadow(0 16px 30px rgba(40,70,110,0.22))',
                  opacity: 0.97,
                }}
              />
            </motion.div>
          )}
        </div>
      )}
    </div>
  )
}
