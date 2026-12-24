import { z } from 'zod'
import dotenv from 'dotenv'

dotenv.config()

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'production', 'test']).default('development'),
  PORT: z.coerce.number().default(5000),
  API_PREFIX: z.string().default('/api'),
  MONGODB_URI: z.string().min(1),
  REDIS_URL: z.string().min(1),
  JWT_ACCESS_SECRET: z.string().min(32),
  JWT_REFRESH_SECRET: z.string().min(32),
  JWT_ACCESS_EXPIRES_IN: z.string().default('15m'),
  JWT_REFRESH_EXPIRES_IN: z.string().default('7d'),
  CORS_ORIGIN: z.string().default('http://localhost:5173,http://localhost:5174'),
  /** Public frontend origin used in emailed application links */
  FRONTEND_URL: z.string().default('http://localhost:5173'),
  /** Optional persistent disk path for uploaded files (defaults to ./uploads) */
  UPLOADS_DIR: z.string().optional(),
  /** Optional external object storage webhook & public CDN base URL */
  OBJECT_STORAGE_UPLOAD_WEBHOOK: z.string().optional(),
  OBJECT_STORAGE_PUBLIC_URL: z.string().optional(),
  /** Controls heavy startup reconciliations in serverless cold starts */
  RUN_STARTUP_RECONCILIATIONS: z.enum(['true', 'false']).default('false'),
  BCRYPT_ROUNDS: z.coerce.number().min(10).max(15).default(12),
  RATE_LIMIT_WINDOW_MS: z.coerce.number().default(900_000),
  RATE_LIMIT_MAX: z.coerce.number().default(1000),
  AUTH_RATE_LIMIT_MAX: z.coerce.number().default(20),
  CLUSTER_MODE: z.enum(['true', 'false']).default('false'),
  WORKERS: z.coerce.number().default(4),
  CACHE_TTL_LIST: z.coerce.number().default(60),
  CACHE_TTL_STATS: z.coerce.number().default(120),
})

export const env = envSchema.parse(process.env)
