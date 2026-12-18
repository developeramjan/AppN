/**
 * Abuse protection layer: per-IP sliding-window rate limiting (Upstash Redis with
 * automatic in-memory fallback) and hard server-side $5.00/day AI spend cap.
 * @author developeramjan
 */

import { Ratelimit } from '@upstash/ratelimit';
import { Redis } from '@upstash/redis';
import { getDailyAiSpendFromDb, getUtcDateKey, recordDailyAiSpendInDb } from './db.ts';
import { OPTIMIZER_CONSTANTS } from './meta.ts';

export type RateLimitBucket = 'intake' | 'leads' | 'reports';

export interface RateLimitResult {
  allowed: boolean;
  limit: number;
  remaining: number;
  resetAtMs: number;
  backend: 'upstash' | 'memory';
}

interface BucketPolicy {
  maxRequests: number;
  windowSeconds: number;
}

const BUCKET_POLICIES: Record<RateLimitBucket, BucketPolicy> = {
  intake: { maxRequests: 10, windowSeconds: 600 }, // 10 AI intake calls / 10 min / IP
  leads: { maxRequests: 8, windowSeconds: 600 }, // 8 lead submissions / 10 min / IP
  reports: { maxRequests: 30, windowSeconds: 600 }, // 30 report saves / 10 min / IP
};

let redisClient: Redis | null = null;
const upstashLimiters = new Map<RateLimitBucket, Ratelimit>();
const memoryWindows = new Map<string, number[]>();

function getRedisClient(): Redis | null {
  if (redisClient) return redisClient;
  const url = process.env['UPSTASH_REDIS_REST_URL']?.trim();
  const token = process.env['UPSTASH_REDIS_REST_TOKEN']?.trim();
  if (!url || !token) return null;

  redisClient = new Redis({ url, token });
  return redisClient;
}

function getUpstashLimiter(bucket: RateLimitBucket): Ratelimit | null {
  const existing = upstashLimiters.get(bucket);
  if (existing) return existing;

  const redis = getRedisClient();
  if (!redis) return null;

  const policy = BUCKET_POLICIES[bucket];
  const limiter = new Ratelimit({
    redis,
    limiter: Ratelimit.slidingWindow(policy.maxRequests, `${policy.windowSeconds} s`),
    prefix: `burnline:rl:${bucket}`,
  });
  upstashLimiters.set(bucket, limiter);
  return limiter;
}

function checkMemoryRateLimit(bucket: RateLimitBucket, identifier: string): RateLimitResult {
  const policy = BUCKET_POLICIES[bucket];
  const now = Date.now();
  const windowMs = policy.windowSeconds * 1000;
  const key = `${bucket}:${identifier}`;

  const existing = memoryWindows.get(key) ?? [];
  const active = existing.filter((ts) => now - ts < windowMs);

  if (active.length >= policy.maxRequests) {
    memoryWindows.set(key, active);
    const oldest = active[0] ?? now;
    return {
      allowed: false,
      limit: policy.maxRequests,
      remaining: 0,
      resetAtMs: oldest + windowMs,
      backend: 'memory',
    };
  }

  active.push(now);
  memoryWindows.set(key, active);

  // Opportunistic pruning if map grows large
  if (memoryWindows.size > 5000) {
    for (const [k, timestamps] of memoryWindows.entries()) {
      const pruned = timestamps.filter((ts) => now - ts < windowMs);
      if (pruned.length === 0) {
        memoryWindows.delete(k);
      } else {
        memoryWindows.set(k, pruned);
      }
    }
  }

  return {
    allowed: true,
    limit: policy.maxRequests,
    remaining: Math.max(0, policy.maxRequests - active.length),
    resetAtMs: now + windowMs,
    backend: 'memory',
  };
}

export async function checkRateLimit(
  bucket: RateLimitBucket,
  ipAddress: string,
): Promise<RateLimitResult> {
  const safeIp = (ipAddress || 'unknown').slice(0, 64);
  const upstash = getUpstashLimiter(bucket);

  if (upstash) {
    try {
      const result = await upstash.limit(safeIp);
      return {
        allowed: result.success,
        limit: result.limit,
        remaining: result.remaining,
        resetAtMs: result.reset,
        backend: 'upstash',
      };
    } catch (error) {
      console.error('Upstash rate limit error; falling back to in-memory limiter:', error);
    }
  }

  return checkMemoryRateLimit(bucket, safeIp);
}

/**
 * Extracts normalized client IP address from Express headers/socket.
 */
export function extractClientIp(
  forwardedFor: string | string[] | undefined,
  remoteAddress: string | undefined,
): string {
  const raw = Array.isArray(forwardedFor) ? forwardedFor[0] : forwardedFor;
  if (raw) {
    const first = raw.split(',')[0]?.trim();
    if (first) return first;
  }
  return remoteAddress || '127.0.0.1';
}

export function getDailySpendCapUsd(): number {
  const envVal = Number(process.env['DAILY_LLM_SPEND_CAP_USD']);
  if (Number.isFinite(envVal) && envVal > 0) {
    return envVal;
  }
  return OPTIMIZER_CONSTANTS.DAILY_AI_SPEND_CAP_USD;
}

/**
 * Checks whether today's server-side AI intake spend is below the hard $5.00/day cap.
 */
export async function checkDailyAiBudget(): Promise<{
  allowed: boolean;
  spentUsd: number;
  capUsd: number;
}> {
  const capUsd = getDailySpendCapUsd();
  const dateKey = getUtcDateKey();
  const redis = getRedisClient();

  if (redis) {
    try {
      const val = await redis.get<number>(`burnline:ai_spend:${dateKey}`);
      const spentUsd = typeof val === 'number' && Number.isFinite(val) ? val : 0;
      return { allowed: spentUsd < capUsd, spentUsd, capUsd };
    } catch (error) {
      console.error('Upstash budget read failed; falling back to Postgres ledger:', error);
    }
  }

  const spentUsd = await getDailyAiSpendFromDb(dateKey);
  return { allowed: spentUsd < capUsd, spentUsd, capUsd };
}

/**
 * Records an AI intake call's estimated USD cost in Upstash (if present) and Postgres.
 */
export async function recordDailyAiSpend(costUsd: number): Promise<number> {
  const safeCost = Math.max(0.0001, Number.isFinite(costUsd) ? costUsd : 0.002);
  const dateKey = getUtcDateKey();
  const redis = getRedisClient();

  if (redis) {
    try {
      const redisKey = `burnline:ai_spend:${dateKey}`;
      const next = await redis.incrbyfloat(redisKey, safeCost);
      await redis.expire(redisKey, 60 * 60 * 36);
      void recordDailyAiSpendInDb(safeCost, dateKey);
      return Number(next);
    } catch (error) {
      console.error('Upstash spend increment failed; recording in Postgres:', error);
    }
  }

  return recordDailyAiSpendInDb(safeCost, dateKey);
}

/**
 * Test helper to clear in-memory rate limit buckets cleanly.
 */
export function resetMemoryRateLimits(): void {
  memoryWindows.clear();
}
