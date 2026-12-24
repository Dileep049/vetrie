import { useMemo, useState } from 'react'
import { Calendar, CalendarDays, CheckCircle, Play, Search, ShieldCheck, Wallet } from 'lucide-react'
import type { PayrollRun, Payslip } from '@/features/operations/types/payroll'
import type { TableColumn } from '@/types/common'
import { usePermissions } from '@/features/access-control/hooks/usePermissions'
import { useTenantScope } from '@/features/school/hooks/useTenantScope'
import { useStaffFilterOptions } from '@/features/school/hooks/useSchool'
import { usePayrollRuns, usePayslips, usePayrollMutations } from '@/features/operations/hooks/useOperations'
import { operationsService } from '@/features/operations/services/operationsService'
import { buildHrSearchFields } from '@/constants/searchFieldConfigs'
import { PageHeader } from '@/features/super-admin/components/PageHeader'
import { PayrollRunStatusBadge, PayslipStatusBadge } from '@/features/operations/components/StatusBadges'
import { formatCurrency, formatDate } from '@/features/super-admin/utils/formatters'
import {
  AdvancedSearch,
  type AdvancedSearchField,
  Button, Card, CardContent, DataTable, exportToCsv, RowActionsMenu, DropdownMenuItem,
  ConfirmDialog, Tabs, TabsList, TabsTrigger, TabsContent,
  Select, SelectTrigger, SelectValue, SelectContent, SelectItem,
} from '@/components/ui'

const PAYROLL_RUN_STATUS_OPTIONS = [
  { value: 'draft', label: 'Draft' },
  { value: 'processed', label: 'Processed' },
  { value: 'paid', label: 'Paid' },
]

const PAYSLIP_STATUS_OPTIONS = [
  { value: 'pending', label: 'Pending' },
  { value: 'generated', label: 'Generated' },
  { value: 'paid', label: 'Paid' },
]

export default function PayrollPage() {
  const scope = useTenantScope()
  const { can } = usePermissions()

  const [runPage, setRunPage] = useState(1)
  const [runSearchBy, setRunSearchBy] = useState('all')
  const [runSearchInput, setRunSearchInput] = useState('')
  const [runAppliedSearch, setRunAppliedSearch] = useState('')
  const [runFilter, setRunFilter] = useState('all')

  const [slipPage, setSlipPage] = useState(1)
  const [slipSearchBy, setSlipSearchBy] = useState('all')
  const [slipSearchInput, setSlipSearchInput] = useState('')
  const [slipAppliedSearch, setSlipAppliedSearch] = useState('')
  const [selectedRun, setSelectedRun] = useState<string>('all')
  const [slipStatusFilter, setSlipStatusFilter] = useState('all')

  const [processing, setProcessing] = useState<PayrollRun | null>(null)
  const [markingPaid, setMarkingPaid] = useState<PayrollRun | null>(null)

  const { data: hrFilterOptions } = useStaffFilterOptions(scope)

  const runQueryParams = {
    ...scope,
    page: runPage,
    limit: 10,
    search: runAppliedSearch || undefined,
    searchBy: runAppliedSearch ? runSearchBy : undefined,
    status: runFilter !== 'all' ? runFilter : undefined,
  }
  const slipQueryParams = {
    ...scope,
    page: slipPage,
    limit: 10,
    search: slipAppliedSearch || undefined,
    searchBy: slipAppliedSearch ? slipSearchBy : undefined,
    payrollRunId: selectedRun !== 'all' ? selectedRun : undefined,
    status: slipStatusFilter !== 'all' ? slipStatusFilter : undefined,
  }

  const { data: runs, isLoading: runsLoading, isFetching: runsFetching, isError: runsError, refetch: refetchRuns } = usePayrollRuns(runQueryParams)
  const { data: payslips, isLoading: payslipsLoading, isFetching: slipsFetching, isError: payslipsError, refetch: refetchPayslips } = usePayslips(slipQueryParams)
  const { process, markPaid } = usePayrollMutations()

  const runSearchFields = useMemo<AdvancedSearchField[]>(
    () => [
      { value: 'all', label: 'All Fields', placeholder: 'Search payroll runs...', icon: Search, inputType: 'text' },
      { value: 'label', label: 'Payroll Period', placeholder: 'Enter Payroll Period (e.g. April)', icon: Wallet, inputType: 'text' },
      { value: 'month', label: 'Month (YYYY-MM)', placeholder: 'Enter Month (e.g. 2026-04)', icon: CalendarDays, inputType: 'text' },
      { value: 'processedAt', label: 'Processed Date', placeholder: 'Select Processed Date', icon: Calendar, inputType: 'date' },
      { value: 'status', label: 'Run Status', placeholder: 'Select Status', icon: ShieldCheck, inputType: 'select', selectOptions: PAYROLL_RUN_STATUS_OPTIONS },
    ],
    [],
  )

  const slipSearchFields = useMemo<AdvancedSearchField[]>(
    () => [
      ...buildHrSearchFields(hrFilterOptions),
      { value: 'month', label: 'Month (YYYY-MM)', placeholder: 'Enter Month (e.g. 2026-04)', icon: CalendarDays, inputType: 'text' },
    ],
    [hrFilterOptions],
  )

  const runColumns: TableColumn<PayrollRun>[] = [
    {
      id: 'label', header: 'Payroll Period', accessorKey: 'label', sortable: true,
      exportValue: (row) => `${row.label} (${row.employeeCount} employees)`,
      cell: (row) => (
        <div className="flex items-center gap-3">
          <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-[var(--color-primary)]/10">
            <Wallet className="h-4 w-4 text-[var(--color-primary)]" />
          </div>
          <div>
            <p className="font-medium">{row.label}</p>
            <p className="text-xs text-[var(--color-muted)]">{row.employeeCount} employees</p>
          </div>
        </div>
      ),
    },
    { id: 'total', header: 'Total', exportValue: (row) => row.totalAmount, cell: (row) => formatCurrency(row.totalAmount) },
    { id: 'status', header: 'Status', exportValue: (row) => row.status, cell: (row) => <PayrollRunStatusBadge status={row.status} /> },
    { id: 'processed', header: 'Processed', exportValue: (row) => row.processedAt ? formatDate(row.processedAt) : '—', cell: (row) => row.processedAt ? formatDate(row.processedAt) : '—' },
  ]

  const payslipColumns: TableColumn<Payslip>[] = [
    { id: 'employee', header: 'Employee', accessorKey: 'staffName', sortable: true },
    { id: 'employeeId', header: 'Emp. ID', accessorKey: 'employeeId' },
    { id: 'basic', header: 'Basic', exportValue: (row) => row.basicSalary, cell: (row) => formatCurrency(row.basicSalary) },
    { id: 'allowances', header: 'Allowances', exportValue: (row) => row.allowances, cell: (row) => formatCurrency(row.allowances) },
    { id: 'deductions', header: 'Deductions', exportValue: (row) => row.deductions, cell: (row) => formatCurrency(row.deductions) },
    { id: 'net', header: 'Net Salary', exportValue: (row) => row.netSalary, cell: (row) => <span className="font-semibold">{formatCurrency(row.netSalary)}</span> },
    { id: 'status', header: 'Status', exportValue: (row) => row.status, cell: (row) => <PayslipStatusBadge status={row.status} /> },
  ]

  return (
    <div className="space-y-6">
      <PageHeader title="Payroll" description="Salary processing and payslip management." />

      <Tabs defaultValue="runs">
        <TabsList>
          <TabsTrigger value="runs">Payroll Runs</TabsTrigger>
          <TabsTrigger value="payslips">Payslips</TabsTrigger>
        </TabsList>

        <TabsContent value="runs" className="mt-6">
          <Card>
            <CardContent className="p-6">
              <DataTable
                data={runs?.data ?? []}
                columns={runColumns}
                isLoading={runsLoading}
                isError={runsError}
                onRetry={refetchRuns}
                page={runPage}
                totalPages={runs?.meta.totalPages ?? 1}
                onPageChange={setRunPage}
                exportFilename="payroll-runs"
                onExport={async () => {
                  const res = await operationsService.getPayrollRuns({ ...runQueryParams, page: 1, limit: 5000, export: true })
                  exportToCsv(res.data, runColumns, 'payroll-runs')
                }}
                activeFilterCount={(runAppliedSearch ? 1 : 0) + (runFilter !== 'all' ? 1 : 0)}
                advancedSearch={
                  <AdvancedSearch
                    fields={runSearchFields}
                    searchBy={runSearchBy}
                    searchValue={runSearchInput}
                    onSearchByChange={(next) => {
                      setRunSearchBy(next)
                      setRunSearchInput('')
                      setRunAppliedSearch('')
                      setRunPage(1)
                    }}
                    onSearchValueChange={(val) => {
                      setRunSearchInput(val)
                      const activeType = runSearchFields.find((f) => f.value === runSearchBy)?.inputType
                      if (activeType === 'select' || activeType === 'date' || val === '') {
                        setRunAppliedSearch(val)
                        setRunPage(1)
                      }
                    }}
                    onSearch={() => {
                      setRunAppliedSearch(runSearchInput.trim())
                      setRunPage(1)
                    }}
                    onReset={() => {
                      setRunSearchBy('all')
                      setRunSearchInput('')
                      setRunAppliedSearch('')
                      setRunFilter('all')
                      setRunPage(1)
                    }}
                    isFetching={runsFetching}
                  />
                }
                toolbar={
                  <Select value={runFilter} onValueChange={(v) => { setRunFilter(v); setRunPage(1) }}>
                    <SelectTrigger className="w-[140px] h-10 rounded-xl"><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="all">All Status</SelectItem>
                      {PAYROLL_RUN_STATUS_OPTIONS.map((o) => (
                        <SelectItem key={o.value} value={o.value}>{o.label}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                }
                emptyTitle={runAppliedSearch || runFilter !== 'all' ? 'No matching records found' : 'No payroll runs'}
                emptyDescription={runAppliedSearch || runFilter !== 'all' ? 'Try changing your search field or resetting filters.' : 'Payroll runs will appear here.'}
                renderMobileCard={(row) => (
                  <div className="space-y-2">
                    <div className="flex justify-between">
                      <p className="font-semibold">{row.label}</p>
                      <PayrollRunStatusBadge status={row.status} />
                    </div>
                    <p className="text-sm text-[var(--color-muted)]">{formatCurrency(row.totalAmount)} · {row.employeeCount} employees</p>
                    {can('payroll.approve') && row.status === 'draft' && (
                      <Button size="sm" variant="outline" className="w-full" onClick={() => setProcessing(row)}>
                        <Play className="h-3.5 w-3.5 mr-1" /> Process
                      </Button>
                    )}
                  </div>
                )}
                rowActions={(row) => (
                  <RowActionsMenu>
                    {can('payroll.approve') && row.status === 'draft' && (
                      <DropdownMenuItem onClick={() => setProcessing(row)}>
                        <Play className="mr-2 h-4 w-4" /> Process Payroll
                      </DropdownMenuItem>
                    )}
                    {can('payroll.approve') && row.status === 'processed' && (
                      <DropdownMenuItem onClick={() => setMarkingPaid(row)}>
                        <CheckCircle className="mr-2 h-4 w-4" /> Mark as Paid
                      </DropdownMenuItem>
                    )}
                  </RowActionsMenu>
                )}
              />
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="payslips" className="mt-6">
          <Card>
            <CardContent className="p-6">
              <DataTable
                data={payslips?.data ?? []}
                columns={payslipColumns}
                isLoading={payslipsLoading}
                isError={payslipsError}
                onRetry={refetchPayslips}
                page={slipPage}
                totalPages={payslips?.meta.totalPages ?? 1}
                onPageChange={setSlipPage}
                exportFilename="payslips"
                onExport={async () => {
                  const res = await operationsService.getPayslips({ ...slipQueryParams, page: 1, limit: 5000, export: true })
                  exportToCsv(res.data, payslipColumns, 'payslips')
                }}
                activeFilterCount={(slipAppliedSearch ? 1 : 0) + (selectedRun !== 'all' ? 1 : 0) + (slipStatusFilter !== 'all' ? 1 : 0)}
                advancedSearch={
                  <AdvancedSearch
                    fields={slipSearchFields}
                    searchBy={slipSearchBy}
                    searchValue={slipSearchInput}
                    onSearchByChange={(next) => {
                      setSlipSearchBy(next)
                      setSlipSearchInput('')
                      setSlipAppliedSearch('')
                      setSlipPage(1)
                    }}
                    onSearchValueChange={(val) => {
                      setSlipSearchInput(val)
                      const activeType = slipSearchFields.find((f) => f.value === slipSearchBy)?.inputType
                      if (activeType === 'select' || activeType === 'date' || val === '') {
                        setSlipAppliedSearch(val)
                        setSlipPage(1)
                      }
                    }}
                    onSearch={() => {
                      setSlipAppliedSearch(slipSearchInput.trim())
                      setSlipPage(1)
                    }}
                    onReset={() => {
                      setSlipSearchBy('all')
                      setSlipSearchInput('')
                      setSlipAppliedSearch('')
                      setSelectedRun('all')
                      setSlipStatusFilter('all')
                      setSlipPage(1)
                    }}
                    isFetching={slipsFetching}
                  />
                }
                toolbar={
                  <>
                    <Select value={selectedRun} onValueChange={(v) => { setSelectedRun(v); setSlipPage(1) }}>
                      <SelectTrigger className="w-[155px] h-10 rounded-xl"><SelectValue placeholder="Payroll run" /></SelectTrigger>
                      <SelectContent>
                        <SelectItem value="all">All Runs</SelectItem>
                        {(runs?.data ?? []).map((r) => (
                          <SelectItem key={r.id} value={r.id}>{r.label}</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    <Select value={slipStatusFilter} onValueChange={(v) => { setSlipStatusFilter(v); setSlipPage(1) }}>
                      <SelectTrigger className="w-[135px] h-10 rounded-xl"><SelectValue /></SelectTrigger>
                      <SelectContent>
                        <SelectItem value="all">All Status</SelectItem>
                        {PAYSLIP_STATUS_OPTIONS.map((o) => (
                          <SelectItem key={o.value} value={o.value}>{o.label}</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </>
                }
                emptyTitle={slipAppliedSearch || selectedRun !== 'all' || slipStatusFilter !== 'all' ? 'No matching records found' : 'No payslips'}
                emptyDescription={slipAppliedSearch || selectedRun !== 'all' || slipStatusFilter !== 'all' ? 'Try changing your search field or resetting filters.' : 'Process a payroll run to generate payslips.'}
                renderMobileCard={(row) => (
                  <div className="space-y-2">
                    <div className="flex justify-between">
                      <p className="font-semibold">{row.staffName}</p>
                      <PayslipStatusBadge status={row.status} />
                    </div>
                    <p className="text-sm">Net: {formatCurrency(row.netSalary)}</p>
                  </div>
                )}
              />
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>

      <ConfirmDialog open={!!processing} onOpenChange={() => setProcessing(null)}
        title="Process payroll?" description={`Process payroll for ${processing?.label}?`}
        confirmLabel="Process" isLoading={process.isPending}
        onConfirm={() => processing && process.mutate(processing.id, { onSuccess: () => setProcessing(null) })}
      />
      <ConfirmDialog open={!!markingPaid} onOpenChange={() => setMarkingPaid(null)}
        title="Mark as paid?" description={`Mark ${markingPaid?.label} payroll and all payslips as paid?`}
        confirmLabel="Mark Paid" isLoading={markPaid.isPending}
        onConfirm={() => markingPaid && markPaid.mutate(markingPaid.id, { onSuccess: () => setMarkingPaid(null) })}
      />
    </div>
  )
}
