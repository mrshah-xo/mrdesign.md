'use client'

import { useEffect, useState } from 'react'
import { Star } from 'lucide-react'
import { cn } from '@/lib/utils'

export const GITHUB_REPO_URL = 'https://github.com/mrshah-xo/mrdesign.md'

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
      <Star className="size-3.5" />
      <span className="hidden tabular-nums sm:inline">
        {stars === null ? 'Star' : formatStars(stars)}
      </span>
    </a>
  )
}
