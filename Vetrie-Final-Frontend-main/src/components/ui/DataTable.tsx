import { useState, useMemo, useCallback } from 'react'
import {
  Search,
  Download,
  ChevronUp,
  ChevronDown,
  ChevronsUpDown,
  Columns3,
  Trash2,
  MoreHorizontal,
} from 'lucide-react'
import type { TableColumn } from '@/types/common'
import {
  Button,
  Input,
  Checkbox,
  Pagination,
  EmptyState,
  ErrorState,
  SkeletonTable,
  DropdownMenu,
  DropdownMenuTrigger,
  DropdownMenuContent,
  DropdownMenuCheckboxItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  ConfirmDialog,
  MobileFilters,
} from '@/components/ui'
import { cn } from '@/utils/cn'

interface DataTableProps<T extends { id: string }> {
  data: T[]
  columns: TableColumn<T>[]
  isLoading?: boolean
  isError?: boolean
  onRetry?: () => void
  searchPlaceholder?: string
  onSearch?: (query: string) => void
  searchValue?: string
  page?: number
  totalPages?: number
  onPageChange?: (page: number) => void
  sortBy?: string
  sortOrder?: 'asc' | 'desc'
  onSort?: (column: string) => void
  selectable?: boolean
  onBulkDelete?: (ids: string[]) => void
  renderBulkActions?: (ctx: {
    selectedIds: string[]
    clearSelection: () => void
  }) => React.ReactNode
  exportFilename?: string
  emptyTitle?: string
  emptyDescription?: string
  renderMobileCard?: (row: T) => React.ReactNode
  rowActions?: (row: T) => React.ReactNode
  toolbar?: React.ReactNode
  activeFilterCount?: number
}

function exportToCsv<T>(
  data: T[],
  columns: TableColumn<T>[],
  filename: string,
) {
  const visibleCols = columns.filter((c) => !c.hidden)
  const headers = visibleCols.map((c) => c.header).join(',')
  const rows = data.map((row) =>
    visibleCols
      .map((col) => {
        const val = col.accessorKey ? (row as Record<string, unknown>)[col.accessorKey as string] : ''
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

export function DataTable<T extends { id: string }>({
  data,
  columns,
  isLoading,
  isError,
  onRetry,
  searchPlaceholder = 'Search...',
  onSearch,
  searchValue = '',
  page = 1,
  totalPages = 1,
  onPageChange,
  sortBy,
  sortOrder,
  onSort,
  selectable,
  onBulkDelete,
  renderBulkActions,
  exportFilename = 'export',
  emptyTitle = 'No data found',
  emptyDescription = 'Try adjusting your search or filters.',
  renderMobileCard,
  rowActions,
  toolbar,
  activeFilterCount = 0,
}: DataTableProps<T>) {
  const [selected, setSelected] = useState<Set<string>>(new Set())
  const [hiddenColumns, setHiddenColumns] = useState<Set<string>>(new Set())
  const [deleteOpen, setDeleteOpen] = useState(false)

  const visibleColumns = useMemo(
    () => columns.filter((c) => !hiddenColumns.has(c.id)),
    [columns, hiddenColumns],
  )

  const allSelected = data.length > 0 && selected.size === data.length
  const someSelected = selected.size > 0 && selected.size < data.length

  const toggleAll = useCallback(() => {
    if (allSelected) setSelected(new Set())
    else setSelected(new Set(data.map((r) => r.id)))
  }, [allSelected, data])

  const toggleRow = useCallback((id: string) => {
    setSelected((prev) => {
      const next = new Set(prev)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  }, [])

  const handleBulkDelete = () => {
    onBulkDelete?.(Array.from(selected))
    setSelected(new Set())
    setDeleteOpen(false)
  }

  const SortIcon = ({ columnId }: { columnId: string }) => {
    if (sortBy !== columnId) return <ChevronsUpDown className="h-3.5 w-3.5 opacity-40" />
    return sortOrder === 'asc' ? (
      <ChevronUp className="h-3.5 w-3.5" />
    ) : (
      <ChevronDown className="h-3.5 w-3.5" />
    )
  }

  if (isError) return <ErrorState onRetry={onRetry} />

  return (
    <div className="space-y-4">
      {/* Toolbar */}
      <div className="flex flex-col sm:flex-row gap-3 sm:items-center sm:justify-between">
        <div className="flex flex-1 gap-2">
          {onSearch && (
            <div className="relative flex-1 max-w-sm">
              <Input
                placeholder={searchPlaceholder}
                value={searchValue}
                onChange={(e) => onSearch(e.target.value)}
                leftIcon={<Search className="h-4 w-4" />}
                className="h-9"
              />
            </div>
          )}
          {toolbar && (
            <MobileFilters activeCount={activeFilterCount}>
              {toolbar}
            </MobileFilters>
          )}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {selectable && selected.size > 0 && renderBulkActions?.({
            selectedIds: Array.from(selected),
            clearSelection: () => setSelected(new Set()),
          })}
          {selectable && selected.size > 0 && onBulkDelete && (
            <Button variant="destructive" size="sm" onClick={() => setDeleteOpen(true)}>
              <Trash2 className="h-4 w-4 mr-1" />
              <span className="hidden xs:inline">Delete</span> ({selected.size})
            </Button>
          )}
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="outline" size="sm" className="hidden sm:inline-flex">
                <Columns3 className="h-4 w-4 mr-1" />
                Columns
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuLabel>Toggle columns</DropdownMenuLabel>
              <DropdownMenuSeparator />
              {columns.map((col) => (
                <DropdownMenuCheckboxItem
                  key={col.id}
                  checked={!hiddenColumns.has(col.id)}
                  onCheckedChange={(checked) => {
                    setHiddenColumns((prev) => {
                      const next = new Set(prev)
                      if (checked) next.delete(col.id)
                      else next.add(col.id)
                      return next
                    })
                  }}
                >
                  {col.header}
                </DropdownMenuCheckboxItem>
              ))}
            </DropdownMenuContent>
          </DropdownMenu>
          <Button
            variant="outline"
            size="sm"
            onClick={() => exportToCsv(data, columns, exportFilename)}
            disabled={data.length === 0}
          >
            <Download className="h-4 w-4 mr-1" />
            Export
          </Button>
        </div>
      </div>

      {/* Desktop Table */}
      <div className="hidden md:block rounded-2xl border border-[var(--color-border)] bg-[var(--color-card)] overflow-hidden">
        {isLoading ? (
          <div className="p-4"><SkeletonTable rows={5} /></div>
        ) : data.length === 0 ? (
          <EmptyState title={emptyTitle} description={emptyDescription} />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="sticky top-0 z-10 bg-[var(--color-card)] border-b border-[var(--color-border)]">
                <tr>
                  {selectable && (
                    <th className="w-10 px-4 py-3">
                      <Checkbox
                        checked={allSelected ? true : someSelected ? 'indeterminate' : false}
                        onCheckedChange={toggleAll}
                        aria-label="Select all"
                      />
                    </th>
                  )}
                  {visibleColumns.map((col) => (
                    <th
                      key={col.id}
                      className={cn(
                        'px-4 py-3 text-left text-xs font-semibold uppercase tracking-wider text-[var(--color-muted)]',
                        col.sortable && 'cursor-pointer select-none hover:text-[var(--color-foreground)]',
                        col.className,
                      )}
                      onClick={() => col.sortable && onSort?.(col.id)}
                    >
                      <div className="flex items-center gap-1">
                        {col.header}
                        {col.sortable && <SortIcon columnId={col.id} />}
                      </div>
                    </th>
                  ))}
                  {rowActions && <th className="w-12 px-4 py-3" />}
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--color-border)]">
                {data.map((row) => (
                  <tr
                    key={row.id}
                    className="hover:bg-[var(--color-border)]/20 transition-colors"
                  >
                    {selectable && (
                      <td className="px-4 py-3">
                        <Checkbox
                          checked={selected.has(row.id)}
                          onCheckedChange={() => toggleRow(row.id)}
                          aria-label="Select row"
                        />
                      </td>
                    )}
                    {visibleColumns.map((col) => (
                      <td key={col.id} className={cn('px-4 py-3', col.className)}>
                        {col.cell
                          ? col.cell(row)
                          : col.accessorKey
                            ? String(row[col.accessorKey] ?? '—')
                            : '—'}
                      </td>
                    ))}
                    {rowActions && (
                      <td className="px-4 py-3">
                        {rowActions(row)}
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Mobile Cards */}
      <div className="md:hidden space-y-3">
        {isLoading ? (
          <SkeletonTable rows={3} />
        ) : data.length === 0 ? (
          <EmptyState title={emptyTitle} description={emptyDescription} />
        ) : (
          data.map((row) => (
            <div
              key={row.id}
              className="rounded-2xl border border-[var(--color-border)] bg-[var(--color-card)] p-4 shadow-sm"
            >
              {renderMobileCard ? (
                renderMobileCard(row)
              ) : (
                <div className="space-y-1">
                  {visibleColumns.slice(0, 3).map((col) => (
                    <div key={col.id} className="text-sm">
                      <span className="text-xs text-[var(--color-muted)]">{col.header}: </span>
                      {col.cell
                        ? col.cell(row)
                        : col.accessorKey
                          ? String(row[col.accessorKey] ?? '—')
                          : '—'}
                    </div>
                  ))}
                </div>
              )}
            </div>
          ))
        )}
      </div>

      {/* Pagination */}
      {onPageChange && totalPages > 1 && (
        <Pagination page={page} totalPages={totalPages} onPageChange={onPageChange} />
      )}

      <ConfirmDialog
        open={deleteOpen}
        onOpenChange={setDeleteOpen}
        title="Delete selected items?"
        description={`This will permanently delete ${selected.size} item(s). This action cannot be undone.`}
        confirmLabel="Delete"
        variant="destructive"
        onConfirm={handleBulkDelete}
      />
    </div>
  )
}

export function RowActionsMenu({ children }: { children: React.ReactNode }) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="ghost" size="icon-sm" aria-label="Row actions">
          <MoreHorizontal className="h-4 w-4" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">{children}</DropdownMenuContent>
    </DropdownMenu>
  )
}
