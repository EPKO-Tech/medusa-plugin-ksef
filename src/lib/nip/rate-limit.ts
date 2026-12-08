/**
 * A small in-memory limiter for the public store route. The Ministry of
 * Finance white list caps queries per day per server IP, so an open endpoint
 * must not let one visitor burn the whole quota. Per process, which is enough
 * for a single Medusa server; behind several instances use a shared limiter.
 */
const hits = new Map<string, number[]>()

export function allowRequest(key: string, limit = 20, windowMs = 10 * 60 * 1000): boolean {
  const now = Date.now()
  const recent = (hits.get(key) ?? []).filter((t) => now - t < windowMs)
  if (recent.length >= limit) {
    hits.set(key, recent)
    return false
  }
  recent.push(now)
  hits.set(key, recent)
  if (hits.size > 10000) {
    hits.delete(hits.keys().next().value as string)
  }
  return true
}
