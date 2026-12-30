import rateLimit, { type RateLimitRequestHandler } from 'express-rate-limit'
import { RedisStore } from 'rate-limit-redis'
import { getRedis, isRedisReady } from '../config/redis.js'
import { env } from '../config/env.js'

function createStore(prefix: string) {
  if (!isRedisReady()) return undefined

  return new RedisStore({
    sendCommand: (command: string, ...args: (string | number)[]) =>
      getRedis().call(command, ...args) as Promise<number>,
    prefix: `rl:${prefix}:`,
  })
}

let _globalLimiter: RateLimitRequestHandler | null = null
let _authLimiter: RateLimitRequestHandler | null = null
let _apiLimiter: RateLimitRequestHandler | null = null
let _publicEnquiryLimiter: RateLimitRequestHandler | null = null
let _publicApplicationLimiter: RateLimitRequestHandler | null = null

export function getGlobalLimiter(): RateLimitRequestHandler {
  if (!_globalLimiter) {
    _globalLimiter = rateLimit({
      windowMs: env.RATE_LIMIT_WINDOW_MS,
      max: env.RATE_LIMIT_MAX,
      standardHeaders: true,
      legacyHeaders: false,
      store: createStore('global'),
      message: { success: false, data: null, message: 'Too many requests. Please try again later.' },
    })
  }
  return _globalLimiter
}

export function getAuthLimiter(): RateLimitRequestHandler {
  if (!_authLimiter) {
    _authLimiter = rateLimit({
      windowMs: env.RATE_LIMIT_WINDOW_MS,
      max: env.NODE_ENV === 'production' ? env.AUTH_RATE_LIMIT_MAX : Math.max(env.AUTH_RATE_LIMIT_MAX, 500),
      skipSuccessfulRequests: true,
      standardHeaders: true,
      legacyHeaders: false,
      store: createStore('auth'),
      message: { success: false, data: null, message: 'Too many login attempts. Please try again later.' },
    })
  }
  return _authLimiter
}

let _refreshLimiter: RateLimitRequestHandler | null = null

export function getRefreshLimiter(): RateLimitRequestHandler {
  if (!_refreshLimiter) {
    _refreshLimiter = rateLimit({
      windowMs: env.RATE_LIMIT_WINDOW_MS,
      max: Math.max(env.AUTH_RATE_LIMIT_MAX * 6, 120),
      standardHeaders: true,
      legacyHeaders: false,
      store: createStore('auth-refresh'),
      message: { success: false, data: null, message: 'Too many session refresh requests. Please try again later.' },
    })
  }
  return _refreshLimiter
}

export function getApiLimiter(): RateLimitRequestHandler {
  if (!_apiLimiter) {
    _apiLimiter = rateLimit({
      windowMs: 60_000,
      max: 300,
      standardHeaders: true,
      legacyHeaders: false,
      store: createStore('api'),
      keyGenerator: (req) => {
        const auth = req.headers.authorization
        if (auth) return auth.slice(0, 32)
        return req.ip ?? 'unknown'
      },
      message: { success: false, data: null, message: 'Rate limit exceeded.' },
    })
  }
  return _apiLimiter
}

export function getPublicEnquiryLimiter(): RateLimitRequestHandler {
  if (!_publicEnquiryLimiter) {
    _publicEnquiryLimiter = rateLimit({
      windowMs: env.RATE_LIMIT_WINDOW_MS,
      max: 10,
      standardHeaders: true,
      legacyHeaders: false,
      store: createStore('public-enquiry'),
      keyGenerator: (req) => {
        const key = typeof req.body?.embedPublicKey === 'string'
          ? req.body.embedPublicKey
          : typeof req.headers['x-embed-key'] === 'string'
            ? req.headers['x-embed-key']
            : 'unknown'
        return `${req.ip ?? 'ip'}:${key}`
      },
      message: { success: false, data: null, message: 'Too many enquiry submissions. Please try again later.' },
    })
  }
  return _publicEnquiryLimiter
}

export function getPublicApplicationLimiter(): RateLimitRequestHandler {
  if (!_publicApplicationLimiter) {
    _publicApplicationLimiter = rateLimit({
      windowMs: env.RATE_LIMIT_WINDOW_MS,
      max: 60,
      standardHeaders: true,
      legacyHeaders: false,
      store: createStore('public-application'),
      keyGenerator: (req) => {
        const token = typeof req.params?.token === 'string' && req.params.token
          ? req.params.token
          : 'no-token'
        return `${req.ip ?? 'ip'}:${token}`
      },
      message: { success: false, data: null, message: 'Too many application requests. Please wait a moment and try again.' },
    })
  }
  return _publicApplicationLimiter
}

/** @deprecated Use getGlobalLimiter() — kept for any direct imports */
export const globalLimiter = ((req, res, next) => getGlobalLimiter()(req, res, next)) as RateLimitRequestHandler
export const authLimiter = ((req, res, next) => getAuthLimiter()(req, res, next)) as RateLimitRequestHandler
export const refreshLimiter = ((req, res, next) => getRefreshLimiter()(req, res, next)) as RateLimitRequestHandler
export const apiLimiter = ((req, res, next) => getApiLimiter()(req, res, next)) as RateLimitRequestHandler
