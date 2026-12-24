import { api } from '@/services/api'
import type { ApiResponse } from '@/types/common'
import type { PaginatedResult } from '@/features/super-admin/types'

export interface StructuredApiErrorPayload {
  message?: string
  code?: string
  field?: string
  conflictingSlotId?: string
}

export class ApiError extends Error {
  code?: string
  field?: string
  conflictingSlotId?: string
  statusCode?: number

  constructor(message: string, details: Omit<StructuredApiErrorPayload, 'message'> & { statusCode?: number } = {}) {
    super(message)
    this.name = 'ApiError'
    this.code = details.code
    this.field = details.field
    this.conflictingSlotId = details.conflictingSlotId
    this.statusCode = details.statusCode
  }
}

function defaultStatusMessage(status?: number): string {
  switch (status) {
    case 400:
      return 'Invalid request details. Please check your input.'
    case 401:
      return 'Authentication failed or your session expired. Please sign in again.'
    case 403:
      return 'Access denied. You do not have permission for this action.'
    case 404:
      return 'Requested resource was not found.'
    case 429:
      return 'Too many attempts. Please wait a few minutes and try again.'
    case 502:
    case 503:
    case 504:
      return 'Server is starting up or temporarily unavailable. Please try again shortly.'
    default:
      return 'Request failed. Please try again.'
  }
}

function unwrap<T>(response: ApiResponse<T>): T {
  if (!response.success) {
    throw new ApiError(response.message ?? 'Request failed')
  }
  return response.data
}

function toApiError(error: unknown): ApiError {
  if (error instanceof ApiError) return error
  if (error && typeof error === 'object' && 'response' in error) {
    const axiosErr = error as {
      code?: string
      message?: string
      response?: {
        status?: number
        data?: StructuredApiErrorPayload | string
      }
    }
    const res = axiosErr.response
    if (res) {
      const payload = typeof res.data === 'object' && res.data !== null ? res.data : undefined
      const message = payload?.message || defaultStatusMessage(res.status)
      return new ApiError(message, {
        code: payload?.code,
        field: payload?.field,
        conflictingSlotId: payload?.conflictingSlotId,
        statusCode: res.status,
      })
    }
    if (axiosErr.code === 'ECONNABORTED' || axiosErr.code === 'ETIMEDOUT' || /timeout/i.test(axiosErr.message || '')) {
      return new ApiError('Server request timed out. Please check the backend server and retry.', {
        code: 'TIMEOUT',
      })
    }
    if (axiosErr.code === 'ERR_CANCELED') {
      return new ApiError('Request was cancelled.', { code: 'CANCELED' })
    }
    return new ApiError('Unable to reach the server. Check your internet connection and try again.', {
      code: 'NETWORK_ERROR',
    })
  }
  if (error instanceof Error) return new ApiError(error.message)
  return new ApiError('An unexpected error occurred')
}

export interface RequestOptions {
  timeoutMs?: number
  signal?: AbortSignal
}

export async function apiGet<T>(url: string, params?: object, options?: RequestOptions): Promise<T> {
  try {
    const res = await api.get<ApiResponse<T>>(url, {
      params,
      ...(options?.timeoutMs ? { timeout: options.timeoutMs } : {}),
      ...(options?.signal ? { signal: options.signal } : {}),
    })
    return unwrap(res.data)
  } catch (err) {
    throw toApiError(err)
  }
}

export async function apiGetPaginated<T>(url: string, params?: object, options?: RequestOptions): Promise<PaginatedResult<T>> {
  return apiGet<PaginatedResult<T>>(url, params, options)
}

export interface UploadRequestOptions extends RequestOptions {
  onUploadProgress?: (percent: number) => void
}

export async function apiPost<T>(url: string, body?: unknown, options?: UploadRequestOptions): Promise<T> {
  try {
    const res = await api.post<ApiResponse<T>>(url, body, {
      ...(options?.timeoutMs ? { timeout: options.timeoutMs } : {}),
      ...(options?.onUploadProgress
        ? {
            onUploadProgress: (evt) => {
              if (!evt.total || evt.total <= 0) return
              const pct = Math.min(100, Math.max(0, Math.round((evt.loaded / evt.total) * 100)))
              options.onUploadProgress?.(pct)
            },
          }
        : {}),
    })
    return unwrap(res.data)
  } catch (err) {
    throw toApiError(err)
  }
}

export async function apiPut<T>(url: string, body?: unknown): Promise<T> {
  try {
    const res = await api.put<ApiResponse<T>>(url, body)
    return unwrap(res.data)
  } catch (err) {
    throw toApiError(err)
  }
}

export async function apiPatch<T>(url: string, body?: unknown): Promise<T> {
  try {
    const res = await api.patch<ApiResponse<T>>(url, body)
    return unwrap(res.data)
  } catch (err) {
    throw toApiError(err)
  }
}

export async function apiDelete<T = null>(url: string): Promise<T> {
  try {
    const res = await api.delete<ApiResponse<T>>(url)
    return unwrap(res.data)
  } catch (err) {
    throw toApiError(err)
  }
}
