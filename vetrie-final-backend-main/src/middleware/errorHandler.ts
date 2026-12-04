import type { Request, Response, NextFunction } from 'express'
import { AppError } from '../utils/response.js'
import { logger } from '../config/logger.js'

export function notFound(_req: Request, _res: Response, next: NextFunction): void {
  next(new AppError(404, 'Resource not found', 'NOT_FOUND'))
}

export function errorHandler(
  err: Error,
  _req: Request,
  res: Response,
  _next: NextFunction,
): void {
  if (err instanceof AppError) {
    res.status(err.statusCode).json({
      success: false,
      data: null,
      message: err.message,
      code: err.code,
      ...(err.details ?? {}),
    })
    return
  }

  logger.error('Unhandled error', err)
  res.status(500).json({
    success: false,
    data: null,
    message: process.env.NODE_ENV === 'production' ? 'Internal server error' : err.message,
    code: 'INTERNAL_ERROR',
  })
}
