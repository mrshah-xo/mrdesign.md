'use client'

import { useEffect, useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import {
  CircleCheck,
  FileSearch,
  MonitorSmartphone,
  Palette,
  Sparkles,
  Upload,
  Users,
  X,
} from 'lucide-react'
import { useTheme } from 'next-themes'
import { Theme } from '@astryxdesign/core/theme'
import { themes, defaultThemeSlug } from '@/astryx-themes'
import { Button } from '@astryxdesign/core/Button'
import { Dialog } from '@astryxdesign/core/Dialog'
import { Heading } from '@astryxdesign/core/Heading'
import { IconButton } from '@astryxdesign/core/IconButton'
import { HStack, Stack } from '@astryxdesign/core/Stack'
import { Text } from '@astryxdesign/core/Text'
import { cn } from '@/lib/utils'

/**
 * First-visit welcome guide - the MrDesign.md take on the product-tour
 * popup, built on the Astryx design system (Dialog shell, Theme tokens,
 * Stack layout, Text/Heading type, Button/IconButton controls) with the
 * app's own identity layered on top: the mrdesign theme re-points Astryx's
 * accent at the shared ink fill and the Apple type stack, so Astryx primary
 * buttons read exactly like the app's btn-ink CTAs.
 *
 * Two-page carousel in one rounded card: page 1 announces the product on a
 * full-bleed ink media banner (brand chip, Inter display title, small-caps
 * tagline, quiet orbit motif with one coral satellite); page 2 teaches the
 * flow with a looping product demo video (poster-backed so the media area
 * never renders blank, even before autoplay engages) and three icon-chip
 * steps. Typography keeps the app's Apple tracking curve. Shown once per
 * browser (localStorage), replayable from the footer.
 */

export const WELCOME_SEEN_KEY = 'mrdesign-welcome-seen'

interface WelcomeGuideProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  /** Fired by the page-2 secondary CTA (opens the Templates library). */
  onBrowseTemplates?: () => void
}

const PAGE_COUNT = 2

/** Feature rows for page 1 - the "why" of MrDesign.md. Kept to one line. */
const FEATURES = [
  {
    icon: Palette,
    lead: 'Logo analysis',
    rest: 'Palette, style tags and mood, read from the pixels',
  },
  {
    icon: FileSearch,
    lead: 'Research you approve',
    rest: 'Audience psychology with a review gate',
  },
  {
    icon: MonitorSmartphone,
    lead: 'Live preview & export',
    rest: 'Light and dark, exported as DESIGN.md + tokens',
  },
]

/** Step rows for page 2 - the "how" of MrDesign.md. */
const STEPS = [
  {
    icon: Upload,
    text: 'Drop your logo into the upload card and name the project',
  },
  {
    icon: Users,
    text: 'Describe your audience - category, platform and trust needs',
  },
  {
    icon: CircleCheck,
    text: 'Approve the research, then export the DESIGN.md package',
  },
]

/** Ink-black announcement banner decoration: three quiet concentric rings
    anchored off the banner's right edge, one coral satellite riding the
    middle ring, two faint stars. Nothing floats near the type. */
function BannerOrbit() {
  return (
    <svg
      aria-hidden
      viewBox="0 0 320 236"
      preserveAspectRatio="xMaxYMid slice"
      className="pointer-events-none absolute inset-y-0 right-0 h-full w-[58%]"
    >
      {[84, 126, 170].map((r, i) => (
        <circle
          key={r}
          cx="268"
          cy="128"
          r={r}
          fill="none"
          stroke="white"
          strokeOpacity={0.13 - i * 0.04}
          strokeWidth="1"
        />
      ))}
      {/* satellite on the middle ring (r=126, upper-left of the anchor) */}
      <circle cx="178.5" cy="39.5" r="4.5" fill="#EC3C31" fillOpacity="0.9" />
      <circle cx="300" cy="42" r="1.8" fill="white" fillOpacity="0.5" />
      <circle cx="146" cy="198" r="1.5" fill="white" fillOpacity="0.3" />
    </svg>
  )
}

export function WelcomeGuide({
  open,
  onOpenChange,
  onBrowseTemplates,
}: WelcomeGuideProps) {
  const [page, setPage] = useState(0)
  const [dir, setDir] = useState(1)
  // The Astryx theme reads light-dark() tokens through its own mode state,
  // so it follows the app's class-based dark mode instead of the OS. The
  // mode is gated on mount: next-themes' resolvedTheme is unknown during
  // SSR and hydration, and rendering a different data-theme there would
  // hydration-mismatch the Theme wrapper's attributes.
  const { resolvedTheme } = useTheme()
  const [mounted, setMounted] = useState(false)
  useEffect(() => setMounted(true), [])

  // Reopening always lands on the announcement page.
  useEffect(() => {
    if (open) {
      setPage(0)
      setDir(1)
    }
  }, [open])

  const go = (next: number) => {
    setDir(next > page ? 1 : -1)
    setPage(Math.max(0, Math.min(PAGE_COUNT - 1, next)))
  }

  const finish = () => onOpenChange(false)

  return (
    <Dialog
      isOpen={open}
      onOpenChange={onOpenChange}
      aria-label="Welcome to MrDesign.md"
      width="min(560px, calc(100vw - 2rem))"
      maxHeight="calc(100dvh - 2rem)"
      purpose="info"
      padding={0}
    >
      <Theme
        theme={themes[defaultThemeSlug]}
        mode={mounted && resolvedTheme === 'dark' ? 'dark' : 'light'}
      >
        {/* Shared close control, floating over the media area like the
            product-tour reference. */}
        <IconButton
          label="Close welcome guide"
          icon={<X className="size-4" />}
          variant="secondary"
          onClick={finish}
          className="absolute top-[26px] right-[26px] z-10 rounded-full bg-white/95 text-ink-500 shadow-[0_1px_4px_rgb(0_0_0/0.18)] hover:bg-white hover:text-ink-700"
        />

        <AnimatePresence mode="wait" initial={false} custom={dir}>
          {page === 0 ? (
            <motion.div
              key="page-announce"
              initial={{ opacity: 0, x: 28 * dir }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: -28 * dir }}
              transition={{ duration: 0.24, ease: 'easeOut' }}
            >
              {/* Page 1 - announcement: full-bleed ink media banner. */}
              <div className="relative h-[232px] overflow-hidden rounded-t-[24px] bg-[var(--color-accent)]">
                <BannerOrbit />
                <span className="absolute top-5 left-6 flex size-8 items-center justify-center rounded-[10px] border border-white/15 bg-white/10 text-white">
                  <Sparkles className="size-4" />
                </span>
                <div className="absolute bottom-7 left-6">
                  <p className="text-[36px] leading-[1.05] font-bold tracking-[-0.02em] text-white">
                    MrDesign.md
                  </p>
                  <p className="mt-2 text-[10.5px] font-medium tracking-[0.2em] text-white/55 uppercase">
                    From a logo · to a full design system
                  </p>
                  <p className="mt-1 text-[11px] text-white/35">
                    v0.2 · Templates + Skills now live
                  </p>
                </div>
              </div>

              <Stack direction="vertical" gap={4} className="px-7 pt-5 pb-2">
                <Stack direction="vertical" gap={1.5}>
                  <Heading level={2} className="text-[21px] tracking-[-0.014em] text-foreground">
                    Meet your design system generator
                  </Heading>
                  <Text as="p" size="sm" color="secondary" className="leading-relaxed">
                    Start from the one asset your brand already has, its logo,
                    and get a complete, agent-ready design system.
                  </Text>
                </Stack>

                <Stack direction="vertical" gap={4}>
                  {FEATURES.map(({ icon: Icon, lead, rest }) => (
                    <HStack key={lead} gap={3} vAlign="start">
                      <span className="flex size-9 shrink-0 items-center justify-center rounded-lg border bg-muted/70 text-ink-600 dark:bg-muted/40 dark:text-ink-300">
                        <Icon className="size-4" />
                      </span>
                      <Text as="p" size="sm" className="pt-1.5 leading-relaxed text-foreground/90">
                        <span className="font-semibold">{lead}</span>
                        <span className="text-muted-foreground"> — {rest}</span>
                      </Text>
                    </HStack>
                  ))}
                </Stack>
              </Stack>

              <HStack
                hAlign="between"
                vAlign="center"
                className="px-7 pt-4 pb-6"
              >
                <Dots page={page} onDot={go} />
                <Button
                  label="Next"
                  variant="primary"
                  onClick={() => go(1)}
                  className="h-10 rounded-xl px-5 text-sm font-semibold"
                />
              </HStack>
            </motion.div>
          ) : (
            <motion.div
              key="page-guide"
              initial={{ opacity: 0, x: 28 * dir }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: -28 * dir }}
              transition={{ duration: 0.24, ease: 'easeOut' }}
            >
              {/* Page 2 - guide: looping product demo video. The poster is
                  the demo's own opening frame, and preload=auto pulls the
                  whole clip (151KB) on mount, so the media area paints real
                  content immediately and stays painted even if autoplay is
                  blocked by browser policy. */}
              <div className="overflow-hidden rounded-t-[24px] border-b bg-muted/60">
                <video
                  className="aspect-video w-full"
                  src="/onboarding/welcome-demo.mp4"
                  poster="/onboarding/welcome-demo-poster.jpg"
                  preload="auto"
                  autoPlay
                  muted
                  loop
                  playsInline
                  // autoPlay alone occasionally fails to engage (browser
                  // policy races on freshly mounted elements) - nudge play
                  // once data is ready; muted playback is always allowed.
                  onCanPlay={(e) => {
                    const el = e.currentTarget
                    if (el.paused) el.play().catch(() => {})
                  }}
                  aria-label="MrDesign.md demo: upload a logo, review the palette, export the design package"
                />
              </div>

              <Stack direction="vertical" gap={4} className="px-7 pt-5 pb-2">
                <Stack direction="vertical" gap={1.5}>
                  <Heading level={2} className="text-[21px] tracking-[-0.014em] text-foreground">
                    From a logo to a design system, in minutes
                  </Heading>
                  <Text as="p" size="sm" color="secondary" className="leading-relaxed">
                    Drop in a logo, describe who it is for and approve the
                    research. The palette, typography and components build
                    themselves around it.
                  </Text>
                </Stack>

                <Stack direction="vertical" gap={4}>
                  {STEPS.map(({ icon: Icon, text }) => (
                    <HStack key={text} gap={3} vAlign="start">
                      <span className="flex size-9 shrink-0 items-center justify-center rounded-lg border bg-muted/70 text-ink-600 dark:bg-muted/40 dark:text-ink-300">
                        <Icon className="size-4" />
                      </span>
                      <Text as="p" size="sm" className="pt-1.5 leading-relaxed text-foreground/90">
                        {text}
                      </Text>
                    </HStack>
                  ))}
                </Stack>
              </Stack>

              <HStack
                hAlign="between"
                vAlign="center"
                className="px-7 pt-4 pb-6"
              >
                <Dots page={page} onDot={go} />
                <HStack gap={3} vAlign="center">
                  <Button
                    label="Browse templates"
                    variant="secondary"
                    onClick={() => {
                      finish()
                      onBrowseTemplates?.()
                    }}
                    className="h-10 rounded-xl px-4 text-sm font-medium"
                  />
                  <Button
                    label="Get started"
                    variant="primary"
                    onClick={finish}
                    className="h-10 rounded-xl px-5 text-sm font-semibold"
                  />
                </HStack>
              </HStack>
            </motion.div>
          )}
        </AnimatePresence>
      </Theme>
    </Dialog>
  )
}

/** Carousel indicator: active page is a wide ink pill, others are dots. */
function Dots({
  page,
  onDot,
}: {
  page: number
  onDot: (index: number) => void
}) {
  return (
    <div className="flex items-center gap-2">
      {Array.from({ length: PAGE_COUNT }, (_, i) => (
        <button
          key={i}
          type="button"
          aria-label={`Go to page ${i + 1}`}
          aria-current={page === i}
          onClick={() => onDot(i)}
          className={cn(
            'h-2 rounded-full transition-all duration-300 focus-visible:ring-ring/50 focus-visible:ring-2 focus-visible:outline-none',
            page === i
              ? 'w-6 bg-btn-ink'
              : 'w-2 bg-ink-200 hover:bg-ink-300 dark:bg-ink-700 dark:hover:bg-ink-600'
          )}
        />
      ))}
    </div>
  )
}
