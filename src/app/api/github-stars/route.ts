import { NextResponse } from 'next/server'

const REPO_API = 'https://api.github.com/repos/mrshah-xo/mrdesign.md'
const TTL_MS = 10 * 60 * 1000

/**
 * In-process cache: one upstream GitHub call per 10 minutes per server
 * instance. GitHub's unauthenticated limit is 60 req/h per IP, so a
 * cache is what keeps this endpoint alive under traffic (and Vercel
 * instances share egress IPs).
 */
let cache: { stars: number | null; fetchedAt: number } = {
  stars: null,
  fetchedAt: 0,
}

export async function GET() {
  const now = Date.now()

  if (cache.stars !== null && now - cache.fetchedAt < TTL_MS) {
    return NextResponse.json({ stars: cache.stars })
  }

  try {
    const headers: Record<string, string> = {
      Accept: 'application/vnd.github+json',
      'User-Agent': 'mrdesign-app',
    }
    // Optional token lifts the rate limit from 60 to 5000 req/h.
    if (process.env.GITHUB_TOKEN) {
      headers.Authorization = `Bearer ${process.env.GITHUB_TOKEN}`
    }
    const res = await fetch(REPO_API, {
      headers,
      signal: AbortSignal.timeout(8000),
    })
    if (res.ok) {
      const data = (await res.json()) as { stargazers_count?: number }
      if (typeof data.stargazers_count === 'number') {
        cache = { stars: data.stargazers_count, fetchedAt: now }
      }
    } else if (res.status === 404) {
      // Repo renamed or made private - cache a benign value so the
      // server stops hammering an API that will keep answering 404.
      cache = { stars: 0, fetchedAt: now }
    }
  } catch {
    // Network hiccup or rate limit: fall through and return whatever
    // the cache holds (possibly null). The client renders an
    // icon-only fallback, so a stale or missing count is never a
    // broken UI.
  }

  return NextResponse.json({ stars: cache.stars })
}
