// ============================================================
// Minimal in-process sliding-window rate limiter.
//
// The review flagged "no rate limiting": anyone could create
// unlimited 5 MB projects and hammer the AI pipelines. This limiter
// gates the expensive endpoints with a simple per-key sliding window
// held in module memory. Keys combine the route name with the
// caller's owner token (or IP when no cookie exists yet).
//
// Single-instance honest limitation: on multi-instance serverless
// each instance keeps its own window, so the effective limit is
// N x instances - still a hard stop against runaway loops, and the
// right next step (Upstash/Redis) is documented in the deployment
// section of the README.
// ============================================================

import type { NextRequest } from 'next/server';
import { ownerFromRequest } from './owner';

const buckets = new Map<string, number[]>();

/** Prune + count timestamps inside the window. True = allowed. */
function tryConsume(key: string, limit: number, windowMs: number): boolean {
  const now = Date.now();
  const stamps = (buckets.get(key) ?? []).filter((t) => now - t < windowMs);
  if (stamps.length >= limit) {
    buckets.set(key, stamps);
    return false;
  }
  stamps.push(now);
  buckets.set(key, stamps);
  // Opportunistic global cleanup so the map cannot grow unbounded.
  if (buckets.size > 5000) {
    for (const [k, v] of buckets) {
      if (v.every((t) => now - t >= windowMs)) buckets.delete(k);
    }
  }
  return true;
}

/**
 * Best stable per-caller key for a route: owner cookie first (survives
 * IP churn behind proxies), falling back to the first hop of
 * x-forwarded-for, then the host. Never throws.
 */
export function callerKey(req: NextRequest): string {
  try {
    const owner = ownerFromRequest(req);
    if (owner) return `owner:${owner}`;
    const xff = req.headers.get('x-forwarded-for');
    if (xff) return `ip:${xff.split(',')[0].trim()}`;
    return `host:${req.headers.get('host') ?? 'unknown'}`;
  } catch {
    return 'unknown';
  }
}

/**
 * Consume one unit for `route`. Returns null when allowed, or a
 * user-safe message when the caller hit the window.
 */
export function rateLimit(
  req: NextRequest,
  route: string,
  limit: number,
  windowMs: number = 60 * 60 * 1000,
): string | null {
  if (tryConsume(`${route}:${callerKey(req)}`, limit, windowMs)) return null;
  const minutes = Math.max(1, Math.round(windowMs / 60000));
  return `Too many requests - try again in a few minutes (limit: ${limit} per ${minutes} min).`;
}
