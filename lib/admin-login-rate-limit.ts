import { createHmac } from 'crypto';
import type { NextRequest } from 'next/server';

import AdminLoginAttempt from '@/models/AdminLoginAttempt';

const WINDOW_MS = 15 * 60 * 1000;
const ACCOUNT_IP_MAX_ATTEMPTS = 8;
const IP_MAX_ATTEMPTS = 30;

export interface LoginRateLimitResult {
  allowed: boolean;
  retryAfterSeconds: number;
}

function getRateLimitSecret(): string {
  const secret = process.env.AUTH_SECRET;

  if (!secret || secret.length < 32) {
    throw new Error('AUTH_SECRET must contain at least 32 characters.');
  }

  return secret;
}

function makeRateLimitKey(value: string): string {
  // HMAC prevents raw IP addresses and email addresses from being stored.
  return createHmac('sha256', getRateLimitSecret())
    .update(value)
    .digest('hex');
}

function getClientIp(request: NextRequest): string | null {
  // In production, the trusted reverse proxy must overwrite these headers.
  // Do not trust caller-supplied forwarding headers when the app is directly exposed.
  const forwardedFor = request.headers.get('x-forwarded-for');
  const forwardedIp = forwardedFor?.split(',')[0]?.trim();

  if (forwardedIp) return forwardedIp.slice(0, 100);

  const realIp = request.headers.get('x-real-ip')?.trim();
  return realIp ? realIp.slice(0, 100) : null;
}

function getWindow(now: Date) {
  const windowStartMs = Math.floor(now.getTime() / WINDOW_MS) * WINDOW_MS;
  const windowStartedAt = new Date(windowStartMs);
  const windowEndsAt = new Date(windowStartMs + WINDOW_MS);

  return { windowStartMs, windowStartedAt, windowEndsAt };
}

/**
 * Increment one counter using a normal MongoDB update document.
 * This deliberately avoids aggregation update pipelines so it works
 * without Mongoose's updatePipeline option.
 */
async function consumeWindow(baseKey: string, now: Date) {
  const { windowStartMs, windowStartedAt, windowEndsAt } = getWindow(now);
  const key = makeRateLimitKey(`${baseKey}:window:${windowStartMs}`);

  try {
    const record = await AdminLoginAttempt.findOneAndUpdate(
      { key },
      {
        $inc: { attempts: 1 },
        $setOnInsert: {
          windowStartedAt,
          windowEndsAt,
        },
      },
      {
        upsert: true,
        returnDocument: 'after',
        setDefaultsOnInsert: false,
      }
    ).lean();

    return {
      attempts: Number(record?.attempts ?? 0),
      windowEndsAt: record?.windowEndsAt
        ? new Date(record.windowEndsAt)
        : windowEndsAt,
    };
  } catch (error) {
    // Two simultaneous first requests can race to upsert the same unique key.
    // If one wins, retry as a regular update of the document it created.
    const mongoError = error as { code?: number };
    if (mongoError.code !== 11000) throw error;

    const record = await AdminLoginAttempt.findOneAndUpdate(
      { key },
      { $inc: { attempts: 1 } },
      { returnDocument: 'after' }
    ).lean();

    if (!record) {
      throw new Error('Unable to update the existing login rate-limit record.');
    }

    return {
      attempts: Number(record.attempts ?? 0),
      windowEndsAt: record.windowEndsAt
        ? new Date(record.windowEndsAt)
        : windowEndsAt,
    };
  }
}

export async function checkAndConsumeAdminLoginAttempt(
  request: NextRequest,
  email: string
): Promise<LoginRateLimitResult> {
  const now = new Date();
  const clientIp = getClientIp(request);
  const normalizedEmail = email.trim().toLowerCase();

  const accountIpKey = `admin-login:account-ip:${clientIp ?? 'unknown'}:${normalizedEmail}`;
  const accountIpWindow = await consumeWindow(accountIpKey, now);

  let blocked = accountIpWindow.attempts > ACCOUNT_IP_MAX_ATTEMPTS;
  let retryAt = accountIpWindow.windowEndsAt;

  // The IP-wide ceiling limits attacks that rotate email addresses.
  // It is skipped when no trusted client IP header is available.
  if (clientIp) {
    const ipWindow = await consumeWindow(`admin-login:ip:${clientIp}`, now);

    if (ipWindow.attempts > IP_MAX_ATTEMPTS) {
      blocked = true;
      if (ipWindow.windowEndsAt > retryAt) {
        retryAt = ipWindow.windowEndsAt;
      }
    }
  }

  return {
    allowed: !blocked,
    retryAfterSeconds: Math.max(
      1,
      Math.ceil((retryAt.getTime() - now.getTime()) / 1000)
    ),
  };
}

export async function clearAdminLoginAttempts(
  request: NextRequest,
  email: string
): Promise<void> {
  const now = new Date();
  const { windowStartMs } = getWindow(now);
  const clientIp = getClientIp(request);
  const normalizedEmail = email.trim().toLowerCase();

  const baseKeys = [
    `admin-login:account-ip:${clientIp ?? 'unknown'}:${normalizedEmail}`,
  ];

  if (clientIp) {
    baseKeys.push(`admin-login:ip:${clientIp}`);
  }

  const keys = baseKeys.map((baseKey) =>
    makeRateLimitKey(`${baseKey}:window:${windowStartMs}`)
  );

  await AdminLoginAttempt.deleteMany({ key: { $in: keys } });
}
