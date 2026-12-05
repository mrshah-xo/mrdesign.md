'use client'

import { useEffect, useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import {
  CircleCheck,
  FileSearch,
  MonitorSmartphone,
  Palette,
  Upload,
  Users,
  X,
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogDescription,
  DialogPortal,
  DialogTitle,
} from '@/components/ui/dialog'
import * as DialogPrimitive from '@radix-ui/react-dialog'
import { cn } from '@/lib/utils'

/**
 * First-visit welcome guide - the MrDesign.md take on the product-tour
 * popup: a two-page carousel in one rounded card. Page 1 introduces the
 * product on an ink-black media banner (brand moment: Sacramento wordmark,
 * Inter display title, orbit motif); page 2 teaches the flow with a
 * looping product demo video and three icon-chip steps. Typography keeps
 * the app's Apple tracking curve; solid CTAs use the shared btn-ink fill.
 * Shown once per browser (localStorage), replayable from the footer.
 */

export const WELCOME_SEEN_KEY = 'mrdesign-welcome-seen'

interface WelcomeGuideProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  /** Fired by the page-2 secondary CTA (opens the Templates library). */
  onBrowseTemplates?: () => void
}

const PAGE_COUNT = 2

/** Feature rows for page 1 - the "why" of MrDesign.md. */
const FEATURES = [
  {
    icon: Palette,
    lead: 'Logo analysis',
    rest: 'Pixel-extracted palette, style tags and mood - every claim traceable to the pixels.',
  },
  {
    icon: FileSearch,
    lead: 'Research you approve',
    rest: 'Audience psychology with a review gate before anything is generated.',
  },
  {
    icon: MonitorSmartphone,
    lead: 'Live preview & export',
    rest: 'Real components in light and dark, packaged as DESIGN.md + tokens.',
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

/** Ink-black announcement banner decoration: quiet orbit motif. */
function BannerOrbit() {
  return (
    <svg
      aria-hidden
      viewBox="0 0 320 236"
      preserveAspectRatio="xMaxYMid slice"
      className="pointer-events-none absolute inset-y-0 right-0 h-full w-[62%]"
    >
      {[40, 70, 100, 130].map((r, i) => (
        <circle
          key={r}
          cx="250"
          cy="118"
          r={r}
          fill="none"
          stroke="white"
          strokeOpacity={0.11 - i * 0.022}
          strokeWidth="1"
          strokeDasharray={`${r * 3.4} ${r * 1.3}`}
          strokeDashoffset={r * 0.7}
        />
      ))}
      <circle cx="250" cy="18" r="2" fill="white" fillOpacity="0.5" />
      <circle cx="300" cy="68" r="1.5" fill="white" fillOpacity="0.45" />
      <circle cx="150" cy="118" r="1.5" fill="white" fillOpacity="0.32" />
      <circle cx="120" cy="118" r="2" fill="white" fillOpacity="0.24" />
      <circle cx="163" cy="168" r="2.5" fill="#EC3C31" fillOpacity="0.9" />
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

  const isLast = page === PAGE_COUNT - 1

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogPortal>
        <DialogPrimitive.Overlay className="fixed inset-0 z-50 bg-black/45 backdrop-blur-[2px] data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0" />
        <DialogPrimitive.Content
          className="data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0 data-[state=closed]:zoom-out-95 data-[state=open]:zoom-in-95 fixed top-[50%] left-[50%] z-50 max-h-[calc(100vh-2rem)] w-[calc(100%-2rem)] max-w-[560px] translate-x-[-50%] translate-y-[-50%] overflow-y-auto rounded-3xl border bg-card p-0 shadow-[0_24px_70px_rgb(0_0_0/0.35),0_2px_10px_rgb(0_0_0/0.12)] outline-none duration-200"
          aria-label="Welcome to MrDesign.md"
        >
          {/* Accessible dialog name/description - stable across pages. */}
          <DialogTitle className="sr-only">
            Welcome to MrDesign.md
          </DialogTitle>
          <DialogDescription className="sr-only">
            Turn your logo into a complete, agent-ready design system.
          </DialogDescription>

          {/* Shared close control, floating over the media area like the
              product-tour reference. */}
          <DialogPrimitive.Close
            className="absolute top-[26px] right-[26px] z-10 flex size-8 items-center justify-center rounded-full bg-white/95 text-ink-500 shadow-[0_1px_4px_rgb(0_0_0/0.18)] transition-colors hover:bg-white hover:text-ink-700 focus-visible:ring-ring/50 focus-visible:ring-2 focus-visible:outline-none dark:bg-black/50 dark:text-white/85 dark:hover:bg-black/65"
          >
            <X className="size-4" />
            <span className="sr-only">Close welcome guide</span>
          </DialogPrimitive.Close>

          <AnimatePresence mode="wait" initial={false} custom={dir}>
            {page === 0 ? (
              <motion.div
                key="page-announce"
                initial={{ opacity: 0, x: 28 * dir }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: -28 * dir }}
                transition={{ duration: 0.24, ease: 'easeOut' }}
              >
                {/* Page 1 - announcement: ink media banner. */}
                <div className="p-3.5 pb-0">
                  <div className="relative h-[234px] overflow-hidden rounded-2xl bg-[#0d0d0d]">
                    <BannerOrbit />
                    <span className="pointer-events-none absolute top-4 left-5 font-identity text-[22px] leading-none text-white/85">
                      MrDesign.md
                    </span>
                    <div className="absolute bottom-7 left-6">
                      <p className="text-[38px] leading-[1.05] font-bold tracking-[-0.02em] text-white">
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
                </div>

                <div className="px-7 pt-5 pb-2">
                  <h2 className="text-[21px] font-bold tracking-[-0.014em] text-foreground">
                    Meet your design system generator
                  </h2>
                  <p className="mt-1.5 text-[14.5px] leading-relaxed text-muted-foreground">
                    Start from the one asset your brand already has - its
                    logo - and get a complete, agent-ready design system.
                  </p>

                  <ul className="mt-4 space-y-3.5">
                    {FEATURES.map(({ icon: Icon, lead, rest }) => (
                      <li key={lead} className="flex items-start gap-3">
                        <span className="flex size-9 shrink-0 items-center justify-center rounded-lg border bg-muted/70 text-ink-600 dark:bg-muted/40 dark:text-ink-300">
                          <Icon className="size-4" />
                        </span>
                        <p className="pt-1.5 text-sm leading-relaxed text-foreground/90">
                          <span className="font-semibold">{lead}</span>
                          <span className="text-muted-foreground">
                            {' '}
                            — {rest}
                          </span>
                        </p>
                      </li>
                    ))}
                  </ul>
                </div>

                <div className="flex items-center justify-between px-7 pt-4 pb-6">
                  <Dots page={page} onDot={go} />
                  <Button
                    onClick={() => go(1)}
                    className="h-10 rounded-xl px-5 text-sm font-semibold"
                  >
                    Next
                  </Button>
                </div>
              </motion.div>
            ) : (
              <motion.div
                key="page-guide"
                initial={{ opacity: 0, x: 28 * dir }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: -28 * dir }}
                transition={{ duration: 0.24, ease: 'easeOut' }}
              >
                {/* Page 2 - guide: looping product demo video. */}
                <div className="p-3.5 pb-0">
                  <div className="overflow-hidden rounded-2xl border bg-muted/60">
                    <video
                      className="aspect-video w-full"
                      src="/onboarding/welcome-demo.mp4"
                      autoPlay
                      muted
                      loop
                      playsInline
                      preload="metadata"
                      aria-label="MrDesign.md demo: upload a logo, review the palette, export the design package"
                    />
                  </div>
                </div>

                <div className="px-7 pt-5 pb-2">
                  <h2 className="text-[21px] font-bold tracking-[-0.014em] text-foreground">
                    From a logo to a design system, in minutes
                  </h2>
                  <p className="mt-1.5 text-[14.5px] leading-relaxed text-muted-foreground">
                    Drop in a logo, describe who it is for and approve the
                    research - the palette, typography and components build
                    themselves around it.
                  </p>

                  <ul className="mt-4 space-y-3.5">
                    {STEPS.map(({ icon: Icon, text }) => (
                      <li key={text} className="flex items-start gap-3">
                        <span className="flex size-9 shrink-0 items-center justify-center rounded-lg border bg-muted/70 text-ink-600 dark:bg-muted/40 dark:text-ink-300">
                          <Icon className="size-4" />
                        </span>
                        <p className="pt-1.5 text-sm leading-relaxed text-foreground/90">
                          {text}
                        </p>
                      </li>
                    ))}
                  </ul>
                </div>

                <div className="flex items-center justify-between px-7 pt-4 pb-6">
                  <Dots page={page} onDot={go} />
                  <div className="flex items-center gap-2.5">
                    <Button
                      variant="outline"
                      onClick={() => {
                        finish()
                        onBrowseTemplates?.()
                      }}
                      className="h-10 rounded-xl px-4 text-sm font-medium"
                    >
                      Browse templates
                    </Button>
                    <Button
                      onClick={finish}
                      className="h-10 rounded-xl px-5 text-sm font-semibold"
                    >
                      Get started
                    </Button>
                  </div>
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </DialogPrimitive.Content>
      </DialogPortal>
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
