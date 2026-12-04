import type { Request, Response, NextFunction } from 'express'
import mongoSanitize from 'express-mongo-sanitize'

/**
 * Express 5 makes `req.query` a getter-only property, so the stock
 * express-mongo-sanitize middleware crashes when it tries to reassign it.
 * Sanitize in place instead (the library mutates the object already).
 */
export function sanitizeRequest(req: Request, _res: Response, next: NextFunction): void {
  if (req.body && typeof req.body === 'object') {
    mongoSanitize.sanitize(req.body)
  }
  if (req.params && typeof req.params === 'object') {
    mongoSanitize.sanitize(req.params)
  }
  if (req.query && typeof req.query === 'object') {
    mongoSanitize.sanitize(req.query as Record<string, unknown>)
  }
  next()
}
