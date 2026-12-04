import type { Request, Response, NextFunction } from 'express'
import { ZodSchema } from 'zod'
import { AppError } from '../utils/response.js'

export function validateBody<T>(schema: ZodSchema<T>) {
  return (req: Request, _res: Response, next: NextFunction): void => {
    const result = schema.safeParse(req.body)
    if (!result.success) {
      const message = result.error.errors.map((e) => `${e.path.join('.')}: ${e.message}`).join(', ')
      next(new AppError(400, message, 'VALIDATION_ERROR'))
      return
    }
    req.body = result.data
    next()
  }
}

export function validateQuery<T>(schema: ZodSchema<T>) {
  return (req: Request, _res: Response, next: NextFunction): void => {
    const result = schema.safeParse(req.query)
    if (!result.success) {
      const message = result.error.errors.map((e) => `${e.path.join('.')}: ${e.message}`).join(', ')
      next(new AppError(400, message, 'VALIDATION_ERROR'))
      return
    }
    // Express 5: req.query is getter-only — mutate in place instead of reassigning
    const query = req.query as Record<string, unknown>
    for (const key of Object.keys(query)) delete query[key]
    Object.assign(query, result.data as object)
    next()
  }
}
