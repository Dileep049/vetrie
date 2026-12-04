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

function unwrap<T>(response: ApiResponse<T>): T {
  if (!response.success) {
    throw new ApiError(response.message ?? 'Request failed')
  }
  return response.data
}

function toApiError(error: unknown): ApiError {
  if (error instanceof ApiError) return error
  if (error && typeof error === 'object' && 'response' in error) {
    const res = (
      error as {
        response?: {
          status?: number
          data?: StructuredApiErrorPayload
        }
      }
    ).response
    if (res?.data?.message) {
      return new ApiError(res.data.message, {
        code: res.data.code,
        field: res.data.field,
        conflictingSlotId: res.data.conflictingSlotId,
        statusCode: res.status,
      })
    }
  }
  if (error instanceof Error) return new ApiError(error.message)
  return new ApiError('An unexpected error occurred')
}

export async function apiGet<T>(url: string, params?: object): Promise<T> {
  try {
    const res = await api.get<ApiResponse<T>>(url, { params })
    return unwrap(res.data)
  } catch (err) {
    throw toApiError(err)
  }
}

export async function apiGetPaginated<T>(url: string, params?: object): Promise<PaginatedResult<T>> {
  return apiGet<PaginatedResult<T>>(url, params)
}

export async function apiPost<T>(url: string, body?: unknown): Promise<T> {
  try {
    const res = await api.post<ApiResponse<T>>(url, body)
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
