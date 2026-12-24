import { Redis } from 'ioredis'
import { env } from './env.js'
import { logger } from './logger.js'

let redis: Redis | null = null
let redisReady = false

/** In-memory fallback when Redis is unavailable (local dev). */
const memoryStore = new Map<string, { value: string; expiresAt: number }>()

function memoryGet(key: string): string | null {
  const entry = memoryStore.get(key)
  if (!entry) return null
  if (Date.now() > entry.expiresAt) {
    memoryStore.delete(key)
    return null
  }
  return entry.value
}

function memorySet(key: string, value: string, ttlSeconds: number): void {
  memoryStore.set(key, { value, expiresAt: Date.now() + ttlSeconds * 1000 })
}

function memoryDel(key: string): void {
  memoryStore.delete(key)
}

function memoryKeys(pattern: string): string[] {
  const regex = new RegExp(`^${pattern.replace(/\*/g, '.*')}$`)
  return [...memoryStore.keys()].filter((k) => regex.test(k))
}

export function isRedisReady(): boolean {
  return redisReady
}

export function getRedis(): Redis {
  if (!redis) {
    throw new Error('Redis is not connected')
  }
  return redis
}

/** Connect Redis if possible; fall back to memory store without crashing. */
export async function connectRedis(): Promise<boolean> {
  if (redisReady && redis) return true

  let client: Redis | null = null
  try {
    client = new Redis(env.REDIS_URL, {
      maxRetriesPerRequest: 1,
      enableReadyCheck: true,
      lazyConnect: true,
      connectTimeout: 2000,
      retryStrategy: () => null,
    })

    client.on('error', (err: Error) => {
      if (redisReady) logger.error('Redis error', err)
    })

    await client.connect()
    redis = client
    redisReady = true
    logger.info('Redis connected')
    return true
  } catch (err) {
    client?.disconnect()
    redisReady = false
    redis = null
    logger.warn('Redis unavailable — using in-memory fallback store', {
      error: err instanceof Error ? err.message : String(err),
    })
    return false
  }
}

export async function disconnectRedis(): Promise<void> {
  if (redis) {
    try {
      await redis.quit()
    } catch {
      // ignore
    }
    redis = null
    redisReady = false
    logger.info('Redis disconnected')
  }
}

export async function cacheGet<T>(key: string): Promise<T | null> {
  try {
    if (redisReady && redis) {
      const data = await redis.get(key)
      return data ? (JSON.parse(data) as T) : null
    }
    const data = memoryGet(key)
    return data ? (JSON.parse(data) as T) : null
  } catch {
    return null
  }
}

export async function cacheSet(key: string, value: unknown, ttlSeconds: number): Promise<void> {
  try {
    const payload = JSON.stringify(value)
    if (redisReady && redis) {
      await redis.setex(key, ttlSeconds, payload)
      return
    }
    memorySet(key, payload, ttlSeconds)
  } catch {
    // cache miss is non-fatal
  }
}

export async function cacheDelPattern(pattern: string): Promise<void> {
  try {
    if (redisReady && redis) {
      const keys = await redis.keys(pattern)
      if (keys.length > 0) await redis.del(...keys)
      return
    }
    for (const key of memoryKeys(pattern)) memoryDel(key)
  } catch {
    // non-fatal
  }
}

export async function kvGet(key: string): Promise<string | null> {
  try {
    if (redisReady && redis) return await redis.get(key)
    return memoryGet(key)
  } catch {
    return null
  }
}

export async function kvSetex(key: string, ttlSeconds: number, value: string): Promise<void> {
  try {
    if (redisReady && redis) {
      await redis.setex(key, ttlSeconds, value)
      return
    }
    memorySet(key, value, ttlSeconds)
  } catch {
    memorySet(key, value, ttlSeconds)
  }
}

export async function kvDel(...keys: string[]): Promise<void> {
  try {
    if (keys.length === 0) return
    if (redisReady && redis) {
      await redis.del(...keys)
      return
    }
    for (const key of keys) memoryDel(key)
  } catch {
    for (const key of keys) memoryDel(key)
  }
}

export async function kvKeys(pattern: string): Promise<string[]> {
  try {
    if (redisReady && redis) return await redis.keys(pattern)
    return memoryKeys(pattern)
  } catch {
    return memoryKeys(pattern)
  }
}
