'use client'

interface FooterProps {
  /** Landing view: footer sits transparently on the full-bleed cloud sky. */
  overSky?: boolean
}

export function Footer({ overSky = false }: FooterProps) {
  return (
    <footer
      className={
        'relative mt-auto pb-[env(safe-area-inset-bottom)] ' +
        (overSky ? 'border-t border-transparent' : 'border-t border-border bg-muted/60')
      }
    >
      <div className="mx-auto w-full max-w-7xl px-4 py-4 text-center">
        {/* Wordmark in the identity font - the footer's only brand moment. */}
        <span
          className={
            'font-identity text-lg leading-relaxed ' +
            (overSky
              ? 'text-white/80 [text-shadow:0_1px_2px_rgb(0_0_0/0.18)]'
              : 'text-muted-foreground')
          }
        >
          MrDesign.md
        </span>
      </div>
    </footer>
  )
}
