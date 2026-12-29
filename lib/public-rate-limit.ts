import { createHash } from 'node:crypto';

import dbConnect from '@/lib/mongodb';
import PublicRateLimit from '@/models/PublicRateLimit';

export interface PublicRateLimitResult {
  allowed: boolean;
  remaining: number;
  retryAfterSeconds: number;
}

function sha256(value: string): string {
  return createHash('sha256').update(value).digest('hex');
}

/**
 * Reads the client address supplied by the hosting reverse proxy.
 * Prefer X-Real-IP when available. X-Forwarded-For is a fallback;
 * the last value is the address added by the nearest proxy.
 * In local development, this may fall back to "unknown".
 */
export function getRequestClientAddress(request: Request): string {
  const realIp = request.headers.get('x-real-ip')?.trim();
  if (realIp) return realIp.slice(0, 100);

  const forwarded = request.headers
    .get('x-forwarded-for')
    ?.split(',')
    .map((part) => part.trim())
    .filter(Boolean);

  if (forwarded?.length) {
    return forwarded[forwarded.length - 1].slice(0, 100);
  }

  return 'unknown';
}

/**
 * Fixed-window MongoDB rate limiter.
 * Uses a normal $inc update (not an aggregation update pipeline),
 * so it is compatible with the project's Mongoose configuration.
 */
export async function consumePublicRateLimit(options: {
  scope: string;
  identity: string;
  limit: number;
  windowMs: number;
}): Promise<PublicRateLimitResult> {
  const { scope, identity, limit, windowMs } = options;

  if (
    !scope.trim() ||
    !identity.trim() ||
    !Number.isInteger(limit) || limit < 1 ||
    !Number.isFinite(windowMs) || windowMs < 1
  ) {
    throw new Error('Invalid public rate-limit configuration.');
  }

  await dbConnect();

  const now = Date.now();
  const windowStart = Math.floor(now / windowMs) * windowMs;
  const windowEnd = windowStart + windowMs;
  const bucketKey = sha256(`${scope}:${identity}:${windowStart}`);
  // Keep the bucket a little longer than its active window to allow
  // the TTL monitor to clean it up without affecting the next bucket.
  const expiresAt = new Date(windowEnd + 10 * 60 * 1000);

  let record;

  try {
    record = await PublicRateLimit.findOneAndUpdate(
      { key: bucketKey },
      {
        $inc: { count: 1 },
        $setOnInsert: { expiresAt },
      },
      {
        new: true,
        upsert: true,
        setDefaultsOnInsert: true,
      }
    ).select('count').lean();
  } catch (error) {
    // Concurrent first requests can race to create the same unique key.
    // If another request won that insert, increment the existing bucket.
    const mongoError = error as { code?: number };
    if (mongoError.code !== 11000) throw error;

    record = await PublicRateLimit.findOneAndUpdate(
      { key: bucketKey },
      { $inc: { count: 1 } },
      { new: true }
    ).select('count').lean();
  }

  const count = record?.count ?? 1;
  const retryAfterSeconds = Math.max(
    1,
    Math.ceil((windowEnd - now) / 1000)
  );

  return {
    allowed: count <= limit,
    remaining: Math.max(0, limit - count),
    retryAfterSeconds,
  };
}
