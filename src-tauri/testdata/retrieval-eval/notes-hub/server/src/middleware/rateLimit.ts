import type { NextFunction, Request, Response } from "express";

interface Bucket {
  tokens: number;
  refilledAt: number;
}

// Token bucket per client IP, kept in memory. Fine for one instance; a second
// instance would need a shared store.
export function rateLimit({ perMinute }: { perMinute: number }) {
  const buckets = new Map<string, Bucket>();
  return (req: Request, res: Response, next: NextFunction) => {
    const ip = req.ip ?? "unknown";
    const now = Date.now();
    const bucket = buckets.get(ip) ?? { tokens: perMinute, refilledAt: now };
    const elapsedMinutes = (now - bucket.refilledAt) / 60_000;
    bucket.tokens = Math.min(perMinute, bucket.tokens + elapsedMinutes * perMinute);
    bucket.refilledAt = now;
    if (bucket.tokens < 1) {
      res.status(429).json({ error: "too many requests, slow down" });
      return;
    }
    bucket.tokens -= 1;
    buckets.set(ip, bucket);
    next();
  };
}
