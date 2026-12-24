import { useState, useMemo, useCallback } from 'react'
import {
  Search,
  Download,
  ChevronUp,
  ChevronDown,
  ChevronsUpDown,
  Columns3,
  Eye,
  Pencil,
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
import { exportToCsv } from './uiUtils'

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
  advancedSearch?: React.ReactNode
  onExport?: () => Promise<void> | void
  activeFilterCount?: number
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
  advancedSearch,
  onExport,
  activeFilterCount = 0,
}: DataTableProps<T>) {
  const [selected, setSelected] = useState<Set<string>>(new Set())
  const [hiddenColumns, setHiddenColumns] = useState<Set<string>>(new Set())
  const [deleteOpen, setDeleteOpen] = useState(false)
  const [exporting, setExporting] = useState(false)

  const handleExportClick = async () => {
    if (!onExport) {
      exportToCsv(data, columns, exportFilename, hiddenColumns)
      return
    }
    setExporting(true)
    try {
      await onExport()
    } finally {
      setExporting(false)
    }
  }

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
      <ChevronUp className="h-3.5 w-3.5 text-[var(--color-primary)]" />
    ) : (
      <ChevronDown className="h-3.5 w-3.5 text-[var(--color-primary)]" />
    )
  }

  if (isError) return <ErrorState onRetry={onRetry} />

  return (
    <div className="space-y-4">
      {/* Toolbar */}
      <div className={cn(
        'flex flex-col gap-3',
        advancedSearch ? 'xl:flex-row xl:items-end xl:justify-between' : 'sm:flex-row sm:items-center sm:justify-between',
      )}>
        <div className={cn(
          'flex flex-1 flex-wrap gap-2.5',
          advancedSearch ? 'items-end' : 'items-center',
        )}>
          {advancedSearch}
          {!advancedSearch && onSearch && (
            <div className="relative flex-1 min-w-[200px] max-w-sm">
              <Input
                placeholder={searchPlaceholder}
                value={searchValue}
                onChange={(e) => onSearch(e.target.value)}
                leftIcon={<Search className="h-4 w-4" />}
                className="h-9.5"
              />
            </div>
          )}
          {toolbar && (
            advancedSearch ? (
              <div className="flex flex-wrap items-end gap-2">{toolbar}</div>
            ) : (
              <MobileFilters activeCount={activeFilterCount}>
                {toolbar}
              </MobileFilters>
            )
          )}
        </div>
        <div className={cn('flex flex-wrap items-center gap-2 shrink-0', advancedSearch && 'xl:pb-0')}>
          {(advancedSearch || toolbar) && (
            <span aria-hidden="true" className="hidden xl:block h-6 w-px bg-[var(--color-border)] mx-0.5" />
          )}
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
              <Button variant="outline" size="sm" className={cn('hidden sm:inline-flex', advancedSearch && 'h-10 rounded-xl px-3.5')}>
                <Columns3 className="h-4 w-4 mr-1.5" />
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
            className={cn(advancedSearch && 'h-10 rounded-xl px-3.5')}
            onClick={() => void handleExportClick()}
            disabled={data.length === 0 || exporting}
          >
            <Download className="h-4 w-4 mr-1.5" />
            {exporting ? 'Exporting…' : 'Export'}
          </Button>
        </div>
      </div>

      {/* Desktop Table */}
      <div className="hidden md:block rounded-2xl border border-[var(--color-border)] bg-[var(--color-card)] shadow-[var(--shadow-sm)] overflow-hidden transition-colors">
        {isLoading ? (
          <div className="p-5"><SkeletonTable rows={5} /></div>
        ) : data.length === 0 ? (
          <EmptyState title={emptyTitle} description={emptyDescription} />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="sticky top-0 z-10 border-b border-[var(--color-border)] bg-[var(--color-surface-subtle)]">
                <tr>
                  {selectable && (
                    <th className="w-11 px-4 py-3.5">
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
                        'px-4 py-3.5 text-left text-[11px] font-bold uppercase tracking-[0.08em] text-[var(--color-secondary)]',
                        col.sortable && 'cursor-pointer select-none hover:text-[var(--color-primary)]',
                        col.className,
                      )}
                      onClick={() => col.sortable && onSort?.(col.id)}
                    >
                      <div className="flex items-center gap-1.5">
                        {col.header}
                        {col.sortable && <SortIcon columnId={col.id} />}
                      </div>
                    </th>
                  ))}
                  {rowActions && <th className="w-14 px-4 py-3.5 text-right text-[11px] font-bold uppercase tracking-[0.08em] text-[var(--color-muted)]">Actions</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--color-border)]">
                {data.map((row) => (
                  <tr
                    key={row.id}
                    className="odd:bg-[var(--color-card)] even:bg-[var(--color-surface-subtle)]/55 hover:bg-[var(--color-primary-soft)] transition-colors"
                  >
                    {selectable && (
                      <td className="px-4 py-3.5">
                        <Checkbox
                          checked={selected.has(row.id)}
                          onCheckedChange={() => toggleRow(row.id)}
                          aria-label="Select row"
                        />
                      </td>
                    )}
                    {visibleColumns.map((col) => (
                      <td key={col.id} className={cn('px-4 py-3.5 text-[var(--color-foreground)]', col.className)}>
                        {col.cell
                          ? col.cell(row)
                          : col.accessorKey
                            ? String(row[col.accessorKey] ?? '—')
                            : '—'}
                      </td>
                    ))}
                    {rowActions && (
                      <td className="px-4 py-3.5 text-right">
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
              className="rounded-2xl border border-[var(--color-border)] bg-[var(--color-card)] p-4 shadow-[var(--shadow-sm)]"
            >
              {renderMobileCard ? (
                renderMobileCard(row)
              ) : (
                <div className="space-y-1.5">
                  {visibleColumns.slice(0, 4).map((col) => (
                    <div key={col.id} className="flex items-center justify-between gap-2 text-sm">
                      <span className="text-xs font-medium text-[var(--color-muted)]">{col.header}</span>
                      <span className="font-medium text-[var(--color-foreground)] text-right">
                        {col.cell
                          ? col.cell(row)
                          : col.accessorKey
                            ? String(row[col.accessorKey] ?? '—')
                            : '—'}
                      </span>
                    </div>
                  ))}
                  {rowActions && (
                    <div className="flex justify-end pt-2 border-t border-[#E8F1F8]">
                      {rowActions(row)}
                    </div>
                  )}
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
        <Button
          variant="ghost"
          size="icon-sm"
          aria-label="Row actions"
          className="text-[#4B6580] hover:bg-[#E2F3FB] hover:text-[#07547B]"
        >
          <MoreHorizontal className="h-4 w-4" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">{children}</DropdownMenuContent>
    </DropdownMenu>
  )
}

export function TableRowActions({
  onView,
  onEdit,
  onDelete,
  viewLabel = 'View details',
  editLabel = 'Edit',
  deleteLabel = 'Delete',
  extra,
}: {
  onView?: () => void
  onEdit?: () => void
  onDelete?: () => void
  viewLabel?: string
  editLabel?: string
  deleteLabel?: string
  extra?: React.ReactNode
}) {
  return (
    <div className="inline-flex items-center justify-end gap-1 whitespace-nowrap">
      {onView && (
        <Button
          type="button"
          variant="ghost"
          size="icon-sm"
          title={viewLabel}
          aria-label={viewLabel}
          onClick={onView}
          className="h-8 w-8 rounded-lg text-[#0284C7] hover:bg-[#E6F4FC] hover:text-[#082B4C]"
        >
          <Eye className="h-4 w-4" />
        </Button>
      )}
      {onEdit && (
        <Button
          type="button"
          variant="ghost"
          size="icon-sm"
          title={editLabel}
          aria-label={editLabel}
          onClick={onEdit}
          className="h-8 w-8 rounded-lg text-[var(--color-primary)] hover:bg-[var(--color-primary-soft)] hover:text-[var(--color-secondary)]"
        >
          <Pencil className="h-4 w-4" />
        </Button>
      )}
      {onDelete && (
        <Button
          type="button"
          variant="ghost"
          size="icon-sm"
          title={deleteLabel}
          aria-label={deleteLabel}
          onClick={onDelete}
          className="h-8 w-8 rounded-lg text-[#EF4444] hover:bg-rose-50 hover:text-rose-700"
        >
          <Trash2 className="h-4 w-4" />
        </Button>
      )}
      {extra}
    </div>
  )
}
