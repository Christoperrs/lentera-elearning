interface WindowBucket {
  hits: number[];
}

const globalLimiter = globalThis as typeof globalThis & {
  __lenteraRateLimit?: Map<string, WindowBucket>;
  __lenteraRateLastClean?: number;
};

function getBuckets(): Map<string, WindowBucket> {
  if (!globalLimiter.__lenteraRateLimit) {
    globalLimiter.__lenteraRateLimit = new Map();
  }
  return globalLimiter.__lenteraRateLimit;
}

export interface RateLimitResult {
  allowed: boolean;
  remaining: number;
  retryAfterSeconds: number;
}

export function rateLimit(key: string, limit: number, windowMs: number): RateLimitResult {
  const now = Date.now();
  const store = getBuckets();

  // Periodic stale cleanup
  if (!globalLimiter.__lenteraRateLastClean || now - globalLimiter.__lenteraRateLastClean > 60_000) {
    globalLimiter.__lenteraRateLastClean = now;
    for (const [k, v] of store.entries()) {
      v.hits = v.hits.filter((ts) => now - ts < windowMs * 2);
      if (v.hits.length === 0) store.delete(k);
    }
  }

  let bucket = store.get(key);
  if (!bucket) {
    bucket = { hits: [] };
    store.set(key, bucket);
  }

  bucket.hits = bucket.hits.filter((ts) => now - ts < windowMs);
  if (bucket.hits.length >= limit) {
    const oldest = bucket.hits[0];
    const retryAfterSeconds = Math.max(1, Math.ceil((oldest + windowMs - now) / 1000));
    return { allowed: false, remaining: 0, retryAfterSeconds };
  }

  bucket.hits.push(now);
  return {
    allowed: true,
    remaining: Math.max(0, limit - bucket.hits.length),
    retryAfterSeconds: 0,
  };
}
