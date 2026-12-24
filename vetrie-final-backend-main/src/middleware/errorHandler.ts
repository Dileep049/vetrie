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

  const httpLike = err as Error & { type?: string; status?: number; statusCode?: number }
  if (httpLike.type === 'entity.too.large' || httpLike.status === 413 || httpLike.statusCode === 413) {
    res.status(413).json({
      success: false,
      data: null,
      message: 'Image size should be 5 MB or less.',
      code: 'FILE_TOO_LARGE',
    })
    return
  }

  if (err.name === 'ValidationError' || err.name === 'CastError') {
    res.status(400).json({
      success: false,
      data: null,
      message: err.message || 'Validation failed',
      code: 'VALIDATION_ERROR',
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
