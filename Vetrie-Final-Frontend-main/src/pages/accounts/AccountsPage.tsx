import { useState, useCallback } from 'react'
import { Calculator, Plus, ArrowDownLeft, ArrowUpRight } from 'lucide-react'
import type { AccountTransaction } from '@/features/finance/types/accounts'
import type { TableColumn } from '@/types/common'
import { usePermissions } from '@/features/access-control/hooks/usePermissions'
import { useAuth } from '@/features/auth/hooks/useAuth'
import { useTenantScope } from '@/features/school/hooks/useTenantScope'
import { useTransactions, useTransactionMutations } from '@/features/finance/hooks/useFinance'
import { PageHeader } from '@/features/super-admin/components/PageHeader'
import { TransactionFormDialog } from '@/features/finance/components/TransactionFormDialog'
import { TransactionTypeBadge, TransactionStatusBadge } from '@/features/finance/components/StatusBadges'
import { formatCurrency, formatDate } from '@/features/super-admin/utils/formatters'
import {
  Button, Card, CardContent, DataTable, TableRowActions,
  ConfirmDialog,
  Select, SelectTrigger, SelectValue, SelectContent, SelectItem,
} from '@/components/ui'

export default function AccountsPage() {
  const scope = useTenantScope()
  const { user } = useAuth()
  const { canEditFees } = usePermissions()
  const [page, setPage] = useState(1)
  const [search, setSearch] = useState('')
  const [typeFilter, setTypeFilter] = useState('all')
  const [statusFilter, setStatusFilter] = useState('all')
  const [sortBy, setSortBy] = useState('date')
  const [sortOrder, setSortOrder] = useState<'asc' | 'desc'>('desc')
  const [formOpen, setFormOpen] = useState(false)
  const [editing, setEditing] = useState<AccountTransaction | null>(null)
  const [deleting, setDeleting] = useState<AccountTransaction | null>(null)

  const { data, isLoading, isError, refetch } = useTransactions({
    ...scope, page, limit: 10, search, sortBy, sortOrder,
    type: typeFilter !== 'all' ? typeFilter : undefined,
    status: statusFilter !== 'all' ? statusFilter : undefined,
  })
  const { create, update, remove } = useTransactionMutations()

  const handleSort = useCallback((col: string) => {
    if (sortBy === col) setSortOrder((o) => (o === 'asc' ? 'desc' : 'asc'))
    else { setSortBy(col); setSortOrder('asc') }
  }, [sortBy])

  const income = (data?.data ?? []).filter((t) => t.type === 'income' && t.status === 'completed').reduce((s, t) => s + t.amount, 0)
  const expense = (data?.data ?? []).filter((t) => t.type === 'expense' && t.status === 'completed').reduce((s, t) => s + t.amount, 0)

  const columns: TableColumn<AccountTransaction>[] = [
    {
      id: 'description', header: 'Transaction', sortable: true,
      cell: (row) => (
        <div className="flex items-center gap-3">
          <div className={`flex h-9 w-9 items-center justify-center rounded-lg ${row.type === 'income' ? 'bg-green-500/10' : 'bg-red-500/10'}`}>
            {row.type === 'income'
              ? <ArrowDownLeft className="h-4 w-4 text-green-600" />
              : <ArrowUpRight className="h-4 w-4 text-red-600" />}
          </div>
          <div>
            <p className="font-medium">{row.description}</p>
            <p className="text-xs text-[var(--color-muted)]">{row.category}</p>
          </div>
        </div>
      ),
    },
    { id: 'type', header: 'Type', cell: (row) => <TransactionTypeBadge type={row.type} /> },
    { id: 'amount', header: 'Amount', sortable: true, cell: (row) => (
      <span className={row.type === 'income' ? 'text-green-600 font-medium' : 'text-red-600 font-medium'}>
        {row.type === 'income' ? '+' : '-'}{formatCurrency(row.amount)}
      </span>
    )},
    { id: 'date', header: 'Date', sortable: true, cell: (row) => formatDate(row.date) },
    { id: 'status', header: 'Status', cell: (row) => <TransactionStatusBadge status={row.status} /> },
  ]

  return (
    <div className="space-y-6">
      <PageHeader
        title="Accounts"
        description={
          canEditFees
            ? 'Income, expenses, and financial ledger.'
            : 'Income, expenses, and financial ledger (View-only access · Managed by Accounts Team).'
        }
        actions={
          canEditFees ? (
            <Button onClick={() => { setEditing(null); setFormOpen(true) }}>
              <Plus className="h-4 w-4 mr-2" /> New Transaction
            </Button>
          ) : (
            <span className="inline-flex items-center rounded-full border border-[var(--color-border)] bg-[var(--color-card)] px-3 py-1.5 text-xs font-semibold text-[var(--color-muted)]">
              View-Only Access
            </span>
          )
        }
      />

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <Card className="border-[var(--color-primary-border)] bg-[var(--color-card)]">
          <CardContent className="p-4 flex items-center gap-3.5">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[var(--color-primary-soft)] border border-[var(--color-primary-border)] text-[var(--color-primary)]">
              <Calculator className="h-5 w-5" />
            </div>
            <div>
              <p className="text-xs font-semibold text-[var(--color-muted)]">Net Balance (page)</p>
              <p className="text-xl font-extrabold text-[var(--color-foreground)]">{formatCurrency(income - expense)}</p>
            </div>
          </CardContent>
        </Card>
        <Card className="border-emerald-500/25 bg-[var(--color-card)]">
          <CardContent className="p-4 flex items-center gap-3.5">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-emerald-500/12 border border-emerald-500/25 text-emerald-600 dark:text-emerald-400">
              <ArrowDownLeft className="h-5 w-5" />
            </div>
            <div>
              <p className="text-xs font-semibold text-[var(--color-muted)]">Income</p>
              <p className="text-xl font-extrabold text-emerald-600 dark:text-emerald-400">{formatCurrency(income)}</p>
            </div>
          </CardContent>
        </Card>
        <Card className="border-rose-500/25 bg-[var(--color-card)]">
          <CardContent className="p-4 flex items-center gap-3.5">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-rose-500/12 border border-rose-500/25 text-rose-600 dark:text-rose-400">
              <ArrowUpRight className="h-5 w-5" />
            </div>
            <div>
              <p className="text-xs font-semibold text-[#52677D]">Expenses</p>
              <p className="text-xl font-extrabold text-rose-600">{formatCurrency(expense)}</p>
            </div>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardContent className="p-6">
          <DataTable
            data={data?.data ?? []}
            columns={columns}
            isLoading={isLoading}
            isError={isError}
            onRetry={refetch}
            searchPlaceholder="Search transactions..."
            searchValue={search}
            onSearch={setSearch}
            page={page}
            totalPages={data?.meta.totalPages ?? 1}
            onPageChange={setPage}
            sortBy={sortBy}
            sortOrder={sortOrder}
            onSort={handleSort}
            exportFilename="transactions"
            toolbar={
              <div className="flex gap-2">
                <Select value={typeFilter} onValueChange={setTypeFilter}>
                  <SelectTrigger className="w-28 h-9"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">All Types</SelectItem>
                    <SelectItem value="income">Income</SelectItem>
                    <SelectItem value="expense">Expense</SelectItem>
                  </SelectContent>
                </Select>
                <Select value={statusFilter} onValueChange={setStatusFilter}>
                  <SelectTrigger className="w-32 h-9"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">All Status</SelectItem>
                    <SelectItem value="completed">Completed</SelectItem>
                    <SelectItem value="pending">Pending</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            }
            emptyTitle="No transactions"
            emptyDescription="Record income and expenses to build your ledger."
            renderMobileCard={(row) => (
              <div className="space-y-2">
                <div className="flex justify-between">
                  <p className="font-semibold">{row.description}</p>
                  <TransactionTypeBadge type={row.type} />
                </div>
                <p className={`text-lg font-bold ${row.type === 'income' ? 'text-green-600' : 'text-red-600'}`}>
                  {formatCurrency(row.amount)}
                </p>
                <p className="text-sm text-[var(--color-muted)]">{formatDate(row.date)} · {row.category}</p>
              </div>
            )}
            rowActions={(row) => (
              <TableRowActions
                editLabel="Edit transaction"
                deleteLabel="Delete transaction"
                onEdit={canEditFees ? () => { setEditing(row); setFormOpen(true) } : undefined}
                onDelete={canEditFees ? () => setDeleting(row) : undefined}
              />
            )}
          />
        </CardContent>
      </Card>

      <TransactionFormDialog
        open={formOpen}
        onOpenChange={setFormOpen}
        transaction={editing}
        isLoading={create.isPending || update.isPending}
        onSubmit={(formData) => {
          const payload = {
            ...formData, ...scope,
            reference: formData.reference || undefined,
            paymentMethod: formData.paymentMethod,
            createdBy: user ? `${user.firstName} ${user.lastName}` : undefined,
          }
          if (editing) {
            update.mutate({ id: editing.id, data: payload }, { onSuccess: () => setFormOpen(false) })
          } else {
            create.mutate(payload, { onSuccess: () => setFormOpen(false) })
          }
        }}
      />

      <ConfirmDialog open={!!deleting} onOpenChange={() => setDeleting(null)}
        title="Delete transaction?" description={`Remove "${deleting?.description}"?`}
        confirmLabel="Delete" variant="destructive" isLoading={remove.isPending}
        onConfirm={() => deleting && remove.mutate(deleting.id, { onSuccess: () => setDeleting(null) })}
      />
    </div>
  )
}
