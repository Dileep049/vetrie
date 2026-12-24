import type { TableColumn } from '@/types/common'

export function getAvatarInitials(
  firstName?: string | null,
  lastName?: string | null,
  name?: string | null,
): string {
  const first = (firstName || '').trim()
  const last = (lastName || '').trim()
  if (first || last) {
    return `${first.charAt(0)}${last.charAt(0)}`.toUpperCase() || '?'
  }
  const parts = (name || '')
    .trim()
    .split(/\s+/)
    .filter(Boolean)
  if (parts.length === 0) return '?'
  if (parts.length === 1) return parts[0].charAt(0).toUpperCase()
  return `${parts[0].charAt(0)}${parts[parts.length - 1].charAt(0)}`.toUpperCase()
}

export function exportToCsv<T>(
  data: T[],
  columns: TableColumn<T>[],
  filename: string,
  hiddenColumnIds?: Set<string>,
) {
  const visibleCols = columns.filter((c) => !c.hidden && !hiddenColumnIds?.has(c.id))
  const headers = visibleCols.map((c) => `"${String(c.header).replace(/"/g, '""')}"`).join(',')
  const rows = data.map((row) =>
    visibleCols
      .map((col) => {
        const val = col.exportValue
          ? col.exportValue(row)
          : col.accessorKey
            ? (row as Record<string, unknown>)[col.accessorKey as string]
            : ''
        const str = String(val ?? '').replace(/"/g, '""')
        return `"${str}"`
      })
      .join(','),
  )
  const csv = [headers, ...rows].join('\n')
  const blob = new Blob([csv], { type: 'text/csv' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = `${filename}.csv`
  a.click()
  URL.revokeObjectURL(url)
}
