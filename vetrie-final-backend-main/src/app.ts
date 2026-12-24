import path from 'path'
import { fileURLToPath } from 'url'
import express from 'express'
import helmet from 'helmet';
import cors from 'cors'
import compression from 'compression'
import cookieParser from 'cookie-parser'
import hpp from 'hpp'
import morgan from 'morgan'
import { env } from './config/env.js'
import { sanitizeRequest } from './middleware/sanitize.js'
import { globalLimiter, apiLimiter } from './middleware/rateLimiter.js'
import { authenticate } from './middleware/auth.js'
import { tenantScope } from './middleware/tenantScope.js'
import { cacheResponse } from './middleware/cache.js'
import { notFound, errorHandler } from './middleware/errorHandler.js'
import authRoutes from './routes/auth.routes.js'
import publicEnquiryRoutes from './routes/public/enquiry.routes.js'
import publicApplicationRoutes from './routes/public/application.routes.js'
import publicOfferResponseRoutes from './routes/public/offerResponse.routes.js'
import publicCareersRoutes from './routes/public/careers.routes.js'
import apiRoutes from './routes/index.js'
import { sendSuccess } from './utils/response.js'
import { UPLOADS_ROOT } from './services/upload.service.js'
import { SchoolModel } from './models/School.js'

const __dirname = path.dirname(fileURLToPath(import.meta.url))

function normalizeOrigin(origin: string): string {
  try {
    const url = new URL(origin)
    return `${url.protocol}//${url.host}`.toLowerCase()
  } catch {
    return origin.trim().toLowerCase().replace(/\/$/, '')
  }
}

export function createApp() {
  const app = express()

  app.set('trust proxy', 1)
  app.set('etag', false)

  app.use(helmet({
    contentSecurityPolicy: env.NODE_ENV === 'production',
    crossOriginEmbedderPolicy: false,
    crossOriginResourcePolicy: { policy: 'cross-origin' },
  }))

  const allowedOrigins = [
    ...new Set([
      ...env.CORS_ORIGIN.split(',').map((o) => normalizeOrigin(o.trim())),
      normalizeOrigin(env.FRONTEND_URL),
    ].filter(Boolean)),
  ]

  // App CORS (credentials) for Vetriea Eduverse frontend
  app.use((req, res, next) => {
    if (req.path.startsWith(`${env.API_PREFIX}/public`)) {
      next()
      return
    }
    cors({
      origin(origin, callback) {
        if (!origin) {
          callback(null, true)
          return
        }
        const normalized = normalizeOrigin(origin)
        if (allowedOrigins.includes(normalized)) {
          callback(null, true)
          return
        }
        if (
          env.NODE_ENV === 'development'
          && /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin)
        ) {
          callback(null, true)
          return
        }
        callback(null, false)
      },
      credentials: true,
      methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
      allowedHeaders: ['Content-Type', 'Authorization', 'X-Tenant-Id'],
    })(req, res, next)
  })

  // Public embed CORS — reflect origin when allowlisted (or VETRIE/app origin); no credentials
  app.use(`${env.API_PREFIX}/public`, cors({
    origin: async (origin, callback) => {
      try {
        if (!origin) {
          callback(null, true)
          return
        }
        const normalized = normalizeOrigin(origin)
        if (allowedOrigins.map(normalizeOrigin).includes(normalized)) {
          callback(null, true)
          return
        }
        if (
          env.NODE_ENV === 'development'
          && /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin)
        ) {
          callback(null, true)
          return
        }
        const school = await SchoolModel.findOne({
          embedEnabled: true,
          embedAllowedOrigins: normalized,
        }).select('_id').lean()
        callback(null, Boolean(school))
      } catch {
        callback(null, false)
      }
    },
    credentials: false,
    methods: ['GET', 'POST', 'PATCH', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'X-Embed-Key'],
  }))

  app.use(compression())
  app.use(express.json({ limit: '8mb' }))
  app.use(express.urlencoded({ extended: true, limit: '8mb' }))
  app.use(cookieParser())
  app.use(sanitizeRequest)
  app.use(hpp())
  app.use(morgan(env.NODE_ENV === 'production' ? 'combined' : 'dev'))
  app.use(globalLimiter)

  app.get(`${env.API_PREFIX}/health`, (_req, res) => {
    sendSuccess(res, { status: 'ok', timestamp: new Date().toISOString() })
  })

  const uploadsStatic = express.static(path.join(UPLOADS_ROOT), {
    setHeaders: (res) => {
      res.setHeader('Cross-Origin-Resource-Policy', 'cross-origin')
    },
  })
  const guardPrivateUploads: express.RequestHandler = (req, res, next) => {
    const cleanPath = req.path.replace(/^\/+/, '')
    if (
      cleanPath.startsWith('student-documents/') ||
      cleanPath.startsWith('health-attachments/') ||
      cleanPath.startsWith('admission-documents/')
    ) {
      res.status(403).json({
        success: false,
        message: 'Direct unauthenticated access to protected student documents or health files is prohibited. Use the authorized download endpoint.',
        code: 'PROTECTED_RESOURCE',
      })
      return
    }
    next()
  }
  app.use(`${env.API_PREFIX}/uploads`, guardPrivateUploads, uploadsStatic)
  app.use('/uploads', guardPrivateUploads, uploadsStatic)

  app.use(env.API_PREFIX, (req, res, next) => {
    if (!req.path.startsWith('/uploads')) {
      res.setHeader('Cache-Control', 'no-store')
    }
    next()
  })

  app.use(`${env.API_PREFIX}/auth`, authRoutes)
  app.use(`${env.API_PREFIX}/public`, publicEnquiryRoutes)
  app.use(`${env.API_PREFIX}/public`, publicApplicationRoutes)
  app.use(`${env.API_PREFIX}/public`, publicOfferResponseRoutes)
  app.use(`${env.API_PREFIX}/public`, publicCareersRoutes)

  app.use(`${env.API_PREFIX}`, authenticate, tenantScope, apiLimiter, cacheResponse(), apiRoutes)

  app.use(notFound)
  app.use(errorHandler)

  return app
}
