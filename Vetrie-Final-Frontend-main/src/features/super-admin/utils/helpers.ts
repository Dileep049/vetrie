import type { ListParams, PaginatedResult } from '../types'

export function generateId(prefix: string): string {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`
}

export function slugify(text: string): string {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)/g, '')
}

export function paginate<T>(
  items: T[],
  params: ListParams = {},
): PaginatedResult<T> {
  const page = params.page ?? 1
  const limit = params.limit ?? 10
  const start = (page - 1) * limit
  const data = items.slice(start, start + limit)

  return {
    data,
    meta: {
      page,
      limit,
      total: items.length,
      totalPages: Math.max(1, Math.ceil(items.length / limit)),
    },
  }
}

export function searchFilter<T>(
  items: T[],
  search: string | undefined,
  keys: (keyof T)[],
): T[] {
  if (!search?.trim()) return items
  const q = search.toLowerCase()
  return items.filter((item) =>
    keys.some((key) => {
      const val = item[key]
      return val != null && String(val).toLowerCase().includes(q)
    }),
  )
}

export function sortItems<T>(
  items: T[],
  sortBy?: string,
  sortOrder: 'asc' | 'desc' = 'asc',
): T[] {
  if (!sortBy) return items
  return [...items].sort((a, b) => {
    const aVal = (a as Record<string, unknown>)[sortBy]
    const bVal = (b as Record<string, unknown>)[sortBy]
    if (aVal == null) return 1
    if (bVal == null) return -1
    const cmp = String(aVal).localeCompare(String(bVal), undefined, { numeric: true })
    return sortOrder === 'desc' ? -cmp : cmp
  })
}

export function delay(ms = 400): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms))
}
