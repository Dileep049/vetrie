import type { Response } from 'express'

export interface ApiResponse<T> {
  success: boolean
  data: T
  message?: string
}

export interface PaginationMeta {
  page: number
  limit: number
  total: number
  totalPages: number
}

export interface PaginatedResult<T> {
  data: T[]
  meta: PaginationMeta
}

export function sendSuccess<T>(res: Response, data: T, message?: string, status = 200): void {
  const body: ApiResponse<T> = { success: true, data }
  if (message) body.message = message
  res.status(status).json(body)
}

export interface AppErrorDetails {
  field?: string
  conflictingSlotId?: string
  [key: string]: unknown
}

export class AppError extends Error {
  constructor(
    public statusCode: number,
    message: string,
    public code?: string,
    public details?: AppErrorDetails,
  ) {
    super(message)
    this.name = 'AppError'
  }
}

export function parseListQuery(query: Record<string, unknown>) {
  const isExport = query.export === 'true' || query.export === '1'
  const page = Math.max(1, Number(query.page) || 1)
  const maxLimit = isExport ? 5000 : 100
  const limit = Math.min(maxLimit, Math.max(1, Number(query.limit) || 10))
  const search = typeof query.search === 'string' ? query.search.trim() : undefined
  const searchBy = typeof query.searchBy === 'string' && query.searchBy.trim() ? query.searchBy.trim() : undefined
  const sortBy = typeof query.sortBy === 'string' ? query.sortBy : 'createdAt'
  const sortOrder: 'asc' | 'desc' = query.sortOrder === 'asc' ? 'asc' : 'desc'
  const status = typeof query.status === 'string' && query.status !== 'all' ? query.status : undefined

  const extra: Record<string, string> = {}
  for (const [key, val] of Object.entries(query)) {
    if (
      !['page', 'limit', 'search', 'searchBy', 'export', 'sortBy', 'sortOrder', 'status'].includes(key) &&
      typeof val === 'string' &&
      val !== 'all'
    ) {
      extra[key] = val
    }
  }

  return { page, limit, search, searchBy, sortBy, sortOrder, status, extra }
}

export function paginate<T>(items: T[], page: number, limit: number): PaginatedResult<T> {
  const total = items.length
  const totalPages = Math.max(1, Math.ceil(total / limit))
  const start = (page - 1) * limit
  return {
    data: items.slice(start, start + limit),
    meta: { page, limit, total, totalPages },
  }
}

export function searchFilter<T extends Record<string, unknown>>(
  items: T[],
  search: string | undefined,
  keys: string[],
): T[] {
  if (!search) return items
  const q = search.toLowerCase()
  return items.filter((item) =>
    keys.some((key) => {
      const val = item[key]
      return val != null && String(val).toLowerCase().includes(q)
    }),
  )
}

export function sortItems<T extends Record<string, unknown>>(
  items: T[],
  sortBy: string,
  sortOrder: 'asc' | 'desc',
): T[] {
  return [...items].sort((a, b) => {
    const aVal = a[sortBy]
    const bVal = b[sortBy]
    if (aVal == null) return 1
    if (bVal == null) return -1
    const cmp = String(aVal).localeCompare(String(bVal), undefined, { numeric: true })
    return sortOrder === 'asc' ? cmp : -cmp
  })
}
