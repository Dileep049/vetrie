import type { Request, Response, NextFunction } from 'express'
import { cacheGet, cacheSet } from '../config/redis.js'
import { env } from '../config/env.js'
import type { AuthRequest } from './auth.js'

export function cacheResponse(ttlSeconds = env.CACHE_TTL_LIST) {
  return async (req: AuthRequest, res: Response, next: NextFunction): Promise<void> => {
    if (req.method !== 'GET') {
      next()
      return
    }

    const scopeKey = `${req.user?.tenantId ?? 'platform'}:${req.user?.schoolId ?? 'all'}`
    const cacheKey = `cache:${req.originalUrl}:${scopeKey}:${req.user?.sub ?? req.ip}`
    const cached = await cacheGet<unknown>(cacheKey)
    if (cached) {
      res.setHeader('X-Cache', 'HIT')
      res.json(cached)
      return
    }

    const originalJson = res.json.bind(res)
    res.json = (body: unknown) => {
      if (res.statusCode >= 200 && res.statusCode < 300) {
        cacheSet(cacheKey, body, ttlSeconds).catch(() => {})
      }
      res.setHeader('X-Cache', 'MISS')
      return originalJson(body)
    }
    next()
  }
}

export function invalidateCache(patterns: string[]) {
  return async (_req: Request, _res: Response, next: NextFunction): Promise<void> => {
  // invalidation handled per-route via cacheDelPattern in crud factory
    next()
  }
}
