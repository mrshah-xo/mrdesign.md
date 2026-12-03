'use client'

import { useEffect, useState } from 'react'
import { cn } from '@/lib/utils'

export const GITHUB_REPO_URL = 'https://github.com/mrshah-xo/mrdesign.md'

/** The official GitHub mark (octicon mark-github, 16x16). */
function GitHubMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 16 16" fill="currentColor" aria-hidden="true" className={className}>
      <path d="M8 0C3.58 0 0 3.58 0 8c0 3.54 2.29 6.53 5.47 7.59.4.07.55-.17.55-.38 0-.19-.01-.82-.01-1.49-2.01.37-2.53-.49-2.69-.94-.09-.23-.48-.94-.82-1.13-.28-.15-.68-.52-.01-.53.63-.01 1.08.58 1.23.82.72 1.21 1.87.87 2.33.66.07-.52.28-.87.51-1.07-1.78-.2-3.64-.89-3.64-3.95 0-.87.31-1.59.82-2.15-.08-.2-.36-1.02.08-2.12 0 0 .67-.21 2.2.82.64-.18 1.32-.27 2-.27s1.36.09 2 .27c1.53-1.04 2.2-.82 2.2-.82.44 1.1.16 1.92.08 2.12.51.56.82 1.27.82 2.15 0 3.07-1.87 3.75-3.65 3.95.29.25.54.73.54 1.48 0 1.07-.01 1.93-.01 2.2 0 .21.15.46.55.38A8.01 8.01 0 0 0 16 8c0-4.42-3.58-8-8-8Z" />
    </svg>
  )
}

/** 1287 -> "1.3k", 10432 -> "10.4k". Below 1000 stays exact. */
function formatStars(n: number): string {
  if (n >= 1000) {
    return `${Math.round((n / 1000) * 10) / 10}k`
  }
  return String(n)
}

/**
 * Compact open-source badge: star icon + live count, linking to the
 * GitHub repository. The count comes from /api/github-stars (cached
 * server-side); while it loads or if GitHub is unreachable the pill
 * degrades to an icon-only "Star" affordance instead of an error.
 */
export function GitHubStarButton({ overSky = false }: { overSky?: boolean }) {
  const [stars, setStars] = useState<number | null>(null)

  useEffect(() => {
    let alive = true
    fetch('/api/github-stars')
      .then((res) => (res.ok ? res.json() : null))
      .then((data: { stars?: number | null } | null) => {
        if (alive && data && typeof data.stars === 'number') {
          setStars(data.stars)
        }
      })
      .catch(() => {})
    return () => {
      alive = false
    }
  }, [])

  return (
    <a
      href={GITHUB_REPO_URL}
      target="_blank"
      rel="noopener noreferrer"
      aria-label="Star MrDesign.md on GitHub"
      title="Star MrDesign.md on GitHub"
      className={cn(
        'inline-flex h-9 shrink-0 items-center gap-1.5 rounded-full border px-2 text-xs font-normal transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:px-3',
        overSky
          ? 'border-white/35 text-white/90 hover:border-white/60 hover:bg-white/10 hover:text-white'
          : 'border-border/70 text-muted-foreground hover:border-border hover:bg-muted/60 hover:text-foreground'
      )}
    >
      <GitHubMark className="size-3.5" />
      <span className="hidden tabular-nums sm:inline">
        {stars === null ? 'Star' : formatStars(stars)}
      </span>
    </a>
  )
}
