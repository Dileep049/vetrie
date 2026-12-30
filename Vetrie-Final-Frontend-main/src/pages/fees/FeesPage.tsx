import { useState } from 'react'
import { Building2, IndianRupee, Plus, CreditCard, Receipt, ShieldAlert, Search, Hash, User } from 'lucide-react'
import type { FeeStructure, FeePayment } from '@/features/finance/types/fees'
import { financeService } from '@/features/finance/services/financeService'
import type { TableColumn } from '@/types/common'
import { APP_NAME } from '@/constants/app'
import { resolveUploadUrl } from '@/utils/resolveUploadUrl'
import { usePermissions } from '@/features/access-control/hooks/usePermissions'
import { useTenantScope } from '@/features/school/hooks/useTenantScope'
import {
  useFeeStructures, useFeeStructureMutations,
  useFeePayments, useFeePaymentMutations,
} from '@/features/finance/hooks/useFinance'
import { PageHeader } from '@/features/super-admin/components/PageHeader'
import { FeeStructureFormDialog } from '@/features/finance/components/FeeStructureFormDialog'
import { RecordPaymentDialog } from '@/features/finance/components/RecordPaymentDialog'
import { FeeStructureStatusBadge, FeePaymentStatusBadge } from '@/features/finance/components/StatusBadges'
import { formatCurrency, formatDate } from '@/features/super-admin/utils/formatters'
import {
  AdvancedSearch, type AdvancedSearchField,
  Button, Card, CardContent, DataTable, TableRowActions,
  ConfirmDialog, Tabs, TabsList, TabsTrigger, TabsContent,
  Select, SelectTrigger, SelectValue, SelectContent, SelectItem,
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter,
} from '@/components/ui'

const FEE_SEARCH_FIELDS: AdvancedSearchField[] = [
  { value: 'all', label: 'All Fields', placeholder: 'Search by student name or receipt #...', icon: Search, inputType: 'text' },
  { value: 'studentName', label: 'Student Name', placeholder: 'Enter Student Name', icon: User, inputType: 'text' },
  { value: 'receiptNumber', label: 'Receipt Number', placeholder: 'Enter Receipt Number', icon: Hash, inputType: 'text' },
]

export default function FeesPage() {
  const scope = useTenantScope()
  const { canEditFees } = usePermissions()
  const [statusFilter, setStatusFilter] = useState('all')
  const [structureFormOpen, setStructureFormOpen] = useState(false)
  const [editingStructure, setEditingStructure] = useState<FeeStructure | null>(null)
  const [deletingStructure, setDeletingStructure] = useState<FeeStructure | null>(null)
  const [recording, setRecording] = useState<FeePayment | null>(null)
  const [receiptData, setReceiptData] = useState<Awaited<ReturnType<typeof financeService.getFeeReceipt>> | null>(null)
  const [page, setPage] = useState(1)
  const [searchBy, setSearchBy] = useState('all')
  const [draftSearch, setDraftSearch] = useState('')
  const [search, setSearch] = useState('')

  const { data: structures, isLoading: structuresLoading, refetch: refetchStructures } = useFeeStructures({ ...scope, limit: 20 })
  const { data: payments, isLoading: paymentsLoading, isError, refetch: refetchPayments } = useFeePayments({
    ...scope, page, limit: 10, search,
    status: statusFilter !== 'all' ? statusFilter : undefined,
  })
  const { create: createStructure, update: updateStructure, remove: removeStructure } = useFeeStructureMutations()
  const { recordPayment } = useFeePaymentMutations()

  const totalCollected = (payments?.data ?? []).reduce((s, p) => s + p.paidAmount, 0)
  const totalOutstanding = (payments?.data ?? []).reduce((s, p) => s + p.dueAmount, 0)

  const structureColumns: TableColumn<FeeStructure>[] = [
    { id: 'name', header: 'Fee Name', accessorKey: 'name', sortable: true },
    { id: 'class', header: 'Class', accessorKey: 'class' },
    { id: 'amount', header: 'Amount', cell: (row) => formatCurrency(row.amount) },
    { id: 'academicYear', header: 'Year', accessorKey: 'academicYear' },
    { id: 'dueDate', header: 'Due Date', cell: (row) => formatDate(row.dueDate) },
    { id: 'status', header: 'Status', cell: (row) => <FeeStructureStatusBadge status={row.status} /> },
  ]

  const paymentColumns: TableColumn<FeePayment>[] = [
    {
      id: 'student', header: 'Student', sortable: true,
      cell: (row) => (
        <div>
          <p className="font-medium">{row.studentName}</p>
          <p className="text-xs text-[var(--color-muted)]">Class {row.class}-{row.section}</p>
        </div>
      ),
    },
    { id: 'feeName', header: 'Fee', accessorKey: 'feeName' },
    { id: 'total', header: 'Total', cell: (row) => formatCurrency(row.totalAmount) },
    { id: 'paid', header: 'Paid', cell: (row) => formatCurrency(row.paidAmount) },
    { id: 'due', header: 'Due', cell: (row) => (
      <span className={row.dueAmount > 0 ? 'text-[var(--color-danger)] font-medium' : ''}>
        {formatCurrency(row.dueAmount)}
      </span>
    )},
    { id: 'status', header: 'Status', cell: (row) => <FeePaymentStatusBadge status={row.status} /> },
    { id: 'dueDate', header: 'Due', cell: (row) => formatDate(row.dueDate) },
  ]

  return (
    <div className="space-y-6">
      <PageHeader
        title="Fee Management"
        description={
          canEditFees
            ? 'Fee structures, student payments, and official receipts.'
            : 'Fee structures, student payments, and official receipts (View-only access · Managed by Accounts Team).'
        }
        actions={
          !canEditFees ? (
            <span className="inline-flex items-center gap-1.5 rounded-full border border-sky-200 bg-sky-50 px-3 py-1.5 text-xs font-semibold text-[#082B4C]">
              <ShieldAlert className="h-3.5 w-3.5 text-[#008C95]" />
              View-Only Access
            </span>
          ) : undefined
        }
      />

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <Card>
          <CardContent className="p-4 flex items-center gap-3">
            <IndianRupee className="h-8 w-8 text-green-600" />
            <div>
              <p className="text-xs text-[var(--color-muted)]">Collected (current page)</p>
              <p className="text-xl font-bold text-green-600">{formatCurrency(totalCollected)}</p>
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4 flex items-center gap-3">
            <CreditCard className="h-8 w-8 text-[var(--color-warning)]" />
            <div>
              <p className="text-xs text-[var(--color-muted)]">Outstanding (current page)</p>
              <p className="text-xl font-bold text-[var(--color-warning)]">{formatCurrency(totalOutstanding)}</p>
            </div>
          </CardContent>
        </Card>
      </div>

      <Tabs defaultValue="payments">
        <TabsList>
          <TabsTrigger value="payments">Student Payments</TabsTrigger>
          <TabsTrigger value="structures">Fee Structures</TabsTrigger>
        </TabsList>

        <TabsContent value="payments" className="mt-6">
          <Card>
            <CardContent className="p-6">
              <DataTable
                data={payments?.data ?? []}
                columns={paymentColumns}
                isLoading={paymentsLoading}
                isError={isError}
                onRetry={refetchPayments}
                page={page}
                totalPages={payments?.meta.totalPages ?? 1}
                onPageChange={setPage}
                exportFilename="fee-payments"
                activeFilterCount={(search ? 1 : 0) + (statusFilter !== 'all' ? 1 : 0)}
                advancedSearch={
                  <AdvancedSearch
                    fields={FEE_SEARCH_FIELDS}
                    searchBy={searchBy}
                    searchValue={draftSearch}
                    onSearchByChange={(next) => { setSearchBy(next); setDraftSearch(''); setSearch(''); setPage(1) }}
                    onSearchValueChange={setDraftSearch}
                    onSearch={() => { setSearch(draftSearch.trim()); setPage(1) }}
                    onReset={() => { setSearchBy('all'); setDraftSearch(''); setSearch(''); setStatusFilter('all'); setPage(1) }}
                  />
                }
                toolbar={
                  <Select value={statusFilter} onValueChange={(v) => { setStatusFilter(v); setPage(1) }}>
                    <SelectTrigger className="w-32 h-9"><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="all">All Status</SelectItem>
                      <SelectItem value="paid">Paid</SelectItem>
                      <SelectItem value="partial">Partial</SelectItem>
                      <SelectItem value="pending">Pending</SelectItem>
                      <SelectItem value="overdue">Overdue</SelectItem>
                    </SelectContent>
                  </Select>
                }
                emptyTitle="No fee payments"
                emptyDescription="Student fee records will appear here."
                renderMobileCard={(row) => (
                  <div className="space-y-2">
                    <div className="flex justify-between">
                      <p className="font-semibold">{row.studentName}</p>
                      <FeePaymentStatusBadge status={row.status} />
                    </div>
                    <p className="text-sm">{row.feeName}</p>
                    <p className="text-sm">Due: <span className="font-medium">{formatCurrency(row.dueAmount)}</span></p>
                    {canEditFees && row.dueAmount > 0 && (
                      <Button size="sm" className="w-full" onClick={() => setRecording(row)}>
                        Record Payment
                      </Button>
                    )}
                    {row.paidAmount > 0 && (
                      <Button
                        size="sm"
                        variant="outline"
                        className="w-full gap-1.5"
                        onClick={() => financeService.getFeeReceipt(row.id).then(setReceiptData)}
                      >
                        <Receipt className="h-3.5 w-3.5" /> View Receipt
                      </Button>
                    )}
                  </div>
                )}
                rowActions={(row) => (
                  <div className="flex items-center gap-1.5">
                    {row.paidAmount > 0 && (
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => financeService.getFeeReceipt(row.id).then(setReceiptData)}
                        className="gap-1.5"
                      >
                        <Receipt className="h-3.5 w-3.5 text-[#008C95]" /> Receipt
                      </Button>
                    )}
                    {canEditFees && row.dueAmount > 0 && (
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => setRecording(row)}
                        className="gap-1.5"
                      >
                        <CreditCard className="h-3.5 w-3.5 text-[var(--color-primary)]" /> Record
                      </Button>
                    )}
                  </div>
                )}
              />
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="structures" className="mt-6 space-y-4">
          {canEditFees && (
            <div className="flex justify-end">
              <Button onClick={() => { setEditingStructure(null); setStructureFormOpen(true) }}>
                <Plus className="h-4 w-4 mr-2" /> Add Fee Structure
              </Button>
            </div>
          )}
          <Card>
            <CardContent className="p-6">
              <DataTable
                data={structures?.data ?? []}
                columns={structureColumns}
                isLoading={structuresLoading}
                onRetry={refetchStructures}
                exportFilename="fee-structures"
                emptyTitle="No fee structures"
                emptyDescription="Define fee plans per class."
                renderMobileCard={(row) => (
                  <div className="space-y-1">
                    <p className="font-semibold">{row.name}</p>
                    <p className="text-sm text-[var(--color-muted)]">Class {row.class} · {formatCurrency(row.amount)}</p>
                  </div>
                )}
                rowActions={(row) => (
                  <TableRowActions
                    editLabel="Edit fee structure"
                    deleteLabel="Delete fee structure"
                    onEdit={canEditFees ? () => { setEditingStructure(row); setStructureFormOpen(true) } : undefined}
                    onDelete={canEditFees ? () => setDeletingStructure(row) : undefined}
                  />
                )}
              />
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>

      <FeeStructureFormDialog
        open={structureFormOpen}
        onOpenChange={setStructureFormOpen}
        feeStructure={editingStructure}
        isLoading={createStructure.isPending || updateStructure.isPending}
        onSubmit={(formData) => {
          const payload = { ...formData, ...scope }
          if (editingStructure) {
            updateStructure.mutate({ id: editingStructure.id, data: payload }, { onSuccess: () => setStructureFormOpen(false) })
          } else {
            createStructure.mutate(payload, { onSuccess: () => setStructureFormOpen(false) })
          }
        }}
      />

      <RecordPaymentDialog
        open={!!recording}
        onOpenChange={() => setRecording(null)}
        payment={recording}
        isLoading={recordPayment.isPending}
        onSubmit={(formData) => {
          if (!recording) return
          recordPayment.mutate(
            { id: recording.id, amount: formData.amount, paymentMethod: formData.paymentMethod },
            { onSuccess: () => setRecording(null) },
          )
        }}
      />

      <ConfirmDialog open={!!deletingStructure} onOpenChange={() => setDeletingStructure(null)}
        title="Delete fee structure?" description={`Remove "${deletingStructure?.name}"?`}
        confirmLabel="Delete" variant="destructive" isLoading={removeStructure.isPending}
        onConfirm={() => deletingStructure && removeStructure.mutate(deletingStructure.id, { onSuccess: () => setDeletingStructure(null) })}
      />

      <Dialog open={!!receiptData} onOpenChange={(o) => !o && setReceiptData(null)}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>Fee Payment Receipt</DialogTitle>
          </DialogHeader>
          {receiptData && (
            <div className="space-y-3 text-sm">
              <div className="rounded-xl bg-[#EDF6FA] p-4 border border-sky-200 flex justify-between items-start gap-3">
                <div className="flex items-start gap-3 min-w-0">
                  {resolveUploadUrl(receiptData.school?.logoUrl) ? (
                    <img
                      src={resolveUploadUrl(receiptData.school?.logoUrl)}
                      alt={receiptData.school?.name || APP_NAME}
                      className="h-10 w-10 shrink-0 rounded-lg border border-sky-200 bg-white object-contain p-0.5"
                    />
                  ) : (
                    <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-sky-200 bg-white text-[#008C95]">
                      <Building2 className="h-5 w-5" />
                    </span>
                  )}
                  <div className="min-w-0">
                    <p className="font-bold text-[#082B4C]">{receiptData.school?.name || APP_NAME}</p>
                    {receiptData.school?.address && <p className="text-xs text-[#52677D]">{receiptData.school.address}</p>}
                    {(receiptData.school?.phone || receiptData.school?.email) && (
                      <p className="text-[11px] text-[#52677D] mt-0.5">
                        {[receiptData.school.phone, receiptData.school.email].filter(Boolean).join(' • ')}
                      </p>
                    )}
                  </div>
                </div>
                <span className="rounded-full bg-[#008C95] px-2.5 py-1 text-xs font-semibold text-white shrink-0">
                  {receiptData.receiptNumber}
                </span>
              </div>
              <div className="grid grid-cols-2 gap-3 rounded-xl border p-3">
                <div>
                  <p className="text-xs text-[#52677D]">Student</p>
                  <p className="font-semibold text-[#0B1F3A]">{receiptData.studentName}</p>
                </div>
                <div>
                  <p className="text-xs text-[#52677D]">Class / Section</p>
                  <p className="font-semibold text-[#0B1F3A]">{receiptData.class || '—'}{receiptData.section ? `-${receiptData.section}` : ''}</p>
                </div>
                <div>
                  <p className="text-xs text-[#52677D]">Fee Category</p>
                  <p className="font-semibold text-[#0B1F3A]">{receiptData.feeType || 'Fee'}</p>
                </div>
                <div>
                  <p className="text-xs text-[#52677D]">Payment Date</p>
                  <p className="font-semibold text-[#0B1F3A]">{receiptData.paidAt ? formatDate(receiptData.paidAt) : '—'}</p>
                </div>
                <div>
                  <p className="text-xs text-[#52677D]">Paid Amount</p>
                  <p className="font-bold text-emerald-600">{formatCurrency(receiptData.paidAmount)}</p>
                </div>
                <div>
                  <p className="text-xs text-[#52677D]">Balance Due</p>
                  <p className="font-semibold text-[#0B1F3A]">{formatCurrency(receiptData.dueAmount)}</p>
                </div>
              </div>
            </div>
          )}
          <DialogFooter>
            <Button variant="outline" onClick={() => setReceiptData(null)}>Close</Button>
            <Button onClick={() => window.print()}>Print Receipt</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
