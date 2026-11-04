import { NextResponse } from 'next/server';

interface RateLimitConfig {
  intervalMs: number; // Time window in milliseconds
  maxTrackedIps?: number; // Maximum distinct IPs tracked in memory
}

export interface RateLimitResult {
  success: boolean;
  limit: number;
  remaining: number;
  resetSeconds: number;
}

export function createRateLimiter(options: RateLimitConfig) {
  const intervalMs = options.intervalMs || 60000;
  const maxTracked = options.maxTrackedIps || 1000;
  const tokenCache = new Map<string, number[]>();

  return {
    check: (identifier: string, limit: number): RateLimitResult => {
      const now = Date.now();
      const windowStart = now - intervalMs;

      // Housekeeping: purge expired tokens if map reaches max tracked capacity
      if (tokenCache.size >= maxTracked) {
        for (const [key, timestamps] of tokenCache.entries()) {
          const valid = timestamps.filter(t => t > windowStart);
          if (valid.length === 0) {
            tokenCache.delete(key);
          } else {
            tokenCache.set(key, valid);
          }
        }
        // If still at capacity after purging expired entries, evict the oldest entry
        if (tokenCache.size >= maxTracked) {
          const oldestKey = tokenCache.keys().next().value;
          if (oldestKey) tokenCache.delete(oldestKey);
        }
      }

      const timestamps = (tokenCache.get(identifier) || []).filter(t => t > windowStart);

      if (timestamps.length >= limit) {
        const oldest = timestamps[0];
        const resetSeconds = Math.ceil((oldest + intervalMs - now) / 1000);
        return {
          success: false,
          limit,
          remaining: 0,
          resetSeconds: Math.max(1, resetSeconds),
        };
      }

      timestamps.push(now);
      tokenCache.set(identifier, timestamps);

      return {
        success: true,
        limit,
        remaining: Math.max(0, limit - timestamps.length),
        resetSeconds: Math.ceil(intervalMs / 1000),
      };
    },
    
    // Helper to generate a standardized 429 response
    rejectResponse: (result: RateLimitResult, message?: string) => {
      return NextResponse.json(
        {
          error: message || 'Too Many Requests',
          message: `Rate limit exceeded. Please wait ${result.resetSeconds}s before retrying.`,
          limit: result.limit,
          retryAfter: result.resetSeconds
        },
        {
          status: 429,
          headers: {
            'X-RateLimit-Limit': String(result.limit),
            'X-RateLimit-Remaining': '0',
            'X-RateLimit-Reset': String(result.resetSeconds),
            'Retry-After': String(result.resetSeconds),
          }
        }
      );
    }
  };
}

// Preset standard rate limiters
// 1. General API: 100 requests per 60 seconds per IP
export const generalApiLimiter = createRateLimiter({ intervalMs: 60 * 1000 });

// 2. Sensitive Actions (e.g. Upload, Auth): 15 requests per 60 seconds per IP
export const sensitiveActionLimiter = createRateLimiter({ intervalMs: 60 * 1000 });
