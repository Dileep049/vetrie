import { useState } from 'react'
import { Wallet, Play, CheckCircle } from 'lucide-react'
import type { PayrollRun, Payslip } from '@/features/operations/types/payroll'
import type { TableColumn } from '@/types/common'
import { usePermissions } from '@/features/access-control/hooks/usePermissions'
import { useTenantScope } from '@/features/school/hooks/useTenantScope'
import { usePayrollRuns, usePayslips, usePayrollMutations } from '@/features/operations/hooks/useOperations'
import { PageHeader } from '@/features/super-admin/components/PageHeader'
import { PayrollRunStatusBadge, PayslipStatusBadge } from '@/features/operations/components/StatusBadges'
import { formatCurrency, formatDate } from '@/features/super-admin/utils/formatters'
import {
  Button, Card, CardContent, DataTable, RowActionsMenu, DropdownMenuItem,
  ConfirmDialog, Tabs, TabsList, TabsTrigger, TabsContent,
  Select, SelectTrigger, SelectValue, SelectContent, SelectItem,
} from '@/components/ui'

export default function PayrollPage() {
  const scope = useTenantScope()
  const { can } = usePermissions()
  const [runFilter, setRunFilter] = useState('all')
  const [selectedRun, setSelectedRun] = useState<string>('all')
  const [processing, setProcessing] = useState<PayrollRun | null>(null)
  const [markingPaid, setMarkingPaid] = useState<PayrollRun | null>(null)

  const { data: runs, isLoading: runsLoading, isError: runsError, refetch: refetchRuns } = usePayrollRuns({
    ...scope, limit: 20, status: runFilter !== 'all' ? runFilter : undefined,
  })
  const { data: payslips, isLoading: payslipsLoading, isError: payslipsError, refetch: refetchPayslips } = usePayslips({
    ...scope, limit: 50,
    payrollRunId: selectedRun !== 'all' ? selectedRun : undefined,
  })
  const { process, markPaid } = usePayrollMutations()

  const runColumns: TableColumn<PayrollRun>[] = [
    {
      id: 'label', header: 'Payroll Period', accessorKey: 'label', sortable: true,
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
    { id: 'total', header: 'Total', cell: (row) => formatCurrency(row.totalAmount) },
    { id: 'status', header: 'Status', cell: (row) => <PayrollRunStatusBadge status={row.status} /> },
    { id: 'processed', header: 'Processed', cell: (row) => row.processedAt ? formatDate(row.processedAt) : '—' },
  ]

  const payslipColumns: TableColumn<Payslip>[] = [
    { id: 'employee', header: 'Employee', accessorKey: 'staffName', sortable: true },
    { id: 'employeeId', header: 'Emp. ID', accessorKey: 'employeeId' },
    { id: 'basic', header: 'Basic', cell: (row) => formatCurrency(row.basicSalary) },
    { id: 'allowances', header: 'Allowances', cell: (row) => formatCurrency(row.allowances) },
    { id: 'deductions', header: 'Deductions', cell: (row) => formatCurrency(row.deductions) },
    { id: 'net', header: 'Net Salary', cell: (row) => <span className="font-semibold">{formatCurrency(row.netSalary)}</span> },
    { id: 'status', header: 'Status', cell: (row) => <PayslipStatusBadge status={row.status} /> },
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
                exportFilename="payroll-runs"
                toolbar={
                  <Select value={runFilter} onValueChange={setRunFilter}>
                    <SelectTrigger className="w-36 h-9"><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="all">All Status</SelectItem>
                      <SelectItem value="draft">Draft</SelectItem>
                      <SelectItem value="processed">Processed</SelectItem>
                      <SelectItem value="paid">Paid</SelectItem>
                    </SelectContent>
                  </Select>
                }
                emptyTitle="No payroll runs"
                emptyDescription="Payroll runs will appear here."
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
                exportFilename="payslips"
                toolbar={
                  <Select value={selectedRun} onValueChange={setSelectedRun}>
                    <SelectTrigger className="w-44 h-9"><SelectValue placeholder="Payroll run" /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="all">All Runs</SelectItem>
                      {(runs?.data ?? []).map((r) => (
                        <SelectItem key={r.id} value={r.id}>{r.label}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                }
                emptyTitle="No payslips"
                emptyDescription="Process a payroll run to generate payslips."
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
