import { useState, useCallback } from 'react'
import { ScrollText } from 'lucide-react'
import type { AuditLog } from '@/features/access-control/types'
import type { TableColumn } from '@/types/common'
import { useAuth } from '@/features/auth/hooks/useAuth'
import { useAuditLogs } from '@/features/access-control/hooks/useAccessControl'
import { PageHeader } from '@/features/super-admin/components/PageHeader'
import { formatDate } from '@/features/super-admin/utils/formatters'
import { MODULE_LABELS, ACTION_LABELS } from '@/constants/modules'
import {
  Card,
  CardContent,
  DataTable,
  Badge,
} from '@/components/ui'

export default function AuditLogsPage() {
  const { user: currentUser } = useAuth()
  const tenantId = currentUser?.tenantId ?? 'tenant-001'

  const [page, setPage] = useState(1)
  const [search, setSearch] = useState('')
  const [sortBy, setSortBy] = useState('createdAt')
  const [sortOrder, setSortOrder] = useState<'asc' | 'desc'>('desc')

  const { data, isLoading, isError, refetch } = useAuditLogs({
    page,
    limit: 10,
    search,
    sortBy,
    sortOrder,
    tenantId,
  })

  const handleSort = useCallback((col: string) => {
    if (sortBy === col) setSortOrder((o) => (o === 'asc' ? 'desc' : 'asc'))
    else { setSortBy(col); setSortOrder('asc') }
  }, [sortBy])

  const columns: TableColumn<AuditLog>[] = [
    {
      id: 'createdAt',
      header: 'Timestamp',
      sortable: true,
      cell: (row) => (
        <div>
          <p className="text-sm">{formatDate(row.createdAt)}</p>
          <p className="text-xs text-[var(--color-muted)]">
            {new Date(row.createdAt).toLocaleTimeString('en-IN')}
          </p>
        </div>
      ),
    },
    {
      id: 'userName',
      header: 'User',
      accessorKey: 'userName',
      sortable: true,
    },
    {
      id: 'module',
      header: 'Module',
      sortable: true,
      cell: (row) => (
        <Badge variant="outline">{MODULE_LABELS[row.module] ?? row.module}</Badge>
      ),
    },
    {
      id: 'action',
      header: 'Action',
      sortable: true,
      cell: (row) => (
        <Badge variant="secondary" className="capitalize">
          {ACTION_LABELS[row.action] ?? row.action}
        </Badge>
      ),
    },
    {
      id: 'details',
      header: 'Details',
      accessorKey: 'details',
    },
    {
      id: 'ipAddress',
      header: 'IP',
      cell: (row) => row.ipAddress ?? '—',
    },
  ]

  return (
    <div className="space-y-6">
      <PageHeader
        title="Audit Logs"
        description="Track all administrative actions and changes across your school."
      />

      <Card>
        <CardContent className="p-6">
          <DataTable
            data={data?.data ?? []}
            columns={columns}
            isLoading={isLoading}
            isError={isError}
            onRetry={refetch}
            searchPlaceholder="Search audit logs..."
            searchValue={search}
            onSearch={setSearch}
            page={page}
            totalPages={data?.meta.totalPages ?? 1}
            onPageChange={setPage}
            sortBy={sortBy}
            sortOrder={sortOrder}
            onSort={handleSort}
            exportFilename="audit-logs"
            emptyTitle="No audit logs"
            emptyDescription="Actions will be recorded here automatically."
            renderMobileCard={(row) => (
              <div className="space-y-2">
                <div className="flex items-start justify-between">
                  <div className="flex items-center gap-2">
                    <ScrollText className="h-4 w-4 text-[var(--color-muted)]" />
                    <p className="font-medium text-sm">{row.userName}</p>
                  </div>
                  <span className="text-xs text-[var(--color-muted)]">{formatDate(row.createdAt)}</span>
                </div>
                <div className="flex gap-2">
                  <Badge variant="outline" className="text-[10px]">{MODULE_LABELS[row.module] ?? row.module}</Badge>
                  <Badge variant="secondary" className="text-[10px] capitalize">{row.action}</Badge>
                </div>
                <p className="text-sm text-[var(--color-muted)]">{row.details}</p>
              </div>
            )}
          />
        </CardContent>
      </Card>
    </div>
  )
}
